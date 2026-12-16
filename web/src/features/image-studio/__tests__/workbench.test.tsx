import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
  within,
} from '@testing-library/react'
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import i18next from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import type { PricingData } from '@/features/pricing/types'
import { api } from '@/lib/api'
import { createAppQueryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth-store'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import * as imageAPI from '../api'
import type { ImageJob, ImageOptions } from '../api'
import { ImageForm } from '../components/image-form'
import { ImageGallery } from '../components/image-gallery'
import { ImageReferencePreview } from '../components/image-references'
import { ImageResult } from '../components/image-result'
import { ImageStudio } from '../index'

const options: ImageOptions = {
  available: true,
  models: [
    {
      model: 'gpt-image-1',
      sizes: ['', '1024x1024'],
      qualities: ['', 'high'],
      max_count: 4,
      editing: true,
    },
  ],
}
const job: ImageJob = {
  id: 'task-one',
  status: 'success',
  created_at: 1,
  expires_at: 86401,
  input: {
    model: 'gpt-image-1',
    prompt: 'A small house',
    size: '',
    quality: '',
    n: 1,
  },
  assets: [
    {
      id: 'task-one-0-original',
      kind: 'original',
      url: 'https://example.com/image.png',
    },
    {
      id: 'task-one-0-thumbnail',
      kind: 'thumbnail',
      url: 'https://example.com/thumb.jpg',
    },
  ],
}

const batchJob: ImageJob = {
  ...job,
  input: { ...job.input, n: 2 },
  assets: [
    ...job.assets,
    {
      id: 'task-one-1-original',
      kind: 'original',
      url: 'blob:second-original',
    },
    {
      id: 'task-one-1-thumbnail',
      kind: 'thumbnail',
      url: 'blob:second-thumbnail',
    },
  ],
}

const costOptions: ImageOptions = {
  available: true,
  models: [
    {
      model: 'gpt-image-2',
      sizes: ['', '1024x1024', '1536x864', '864x1536'],
      qualities: ['', 'low', 'medium', 'high'],
      max_count: 4,
      editing: true,
      custom_size: true,
    },
  ],
}
const pricing: PricingData = {
  success: true,
  data: [
    {
      id: 1,
      model_name: 'gpt-image-2',
      quota_type: 0,
      model_ratio: 0,
      completion_ratio: 0,
      enable_groups: ['default'],
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("image", fixed(0.02)) * image_count',
    },
  ],
  group_ratio: { default: 2 },
  vendors: [],
  usable_group: {},
  supported_endpoint: {},
  auto_groups: [],
}
let previousCurrency = useSystemConfigStore.getState().config.currency

function wrapper(props: { children: React.ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider>{props.children}</TooltipProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  previousCurrency = useSystemConfigStore.getState().config.currency
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG } })
  useAuthStore
    .getState()
    .auth.setUser({ id: 1, username: 'image-test', role: 1 })
  vi.spyOn(imageAPI, 'getImageJobs').mockResolvedValue([])
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/pricing') return { data: pricing }
    if (url === '/api/image-studio/options') {
      return { data: { success: true, data: options } }
    }
    return { data: { success: true, data: [] } }
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  useSystemConfigStore.getState().setConfig({ currency: previousCurrency })
  useAuthStore.getState().auth.setUser(null)
  vi.restoreAllMocks()
})

describe('Image workbench', () => {
  it.each([
    {
      name: 'prefers standard 2.6 even when variants and 2.5 appear first',
      models: ['gpt-image-2.6-sunburst', 'gpt-image-2.5', 'gpt-image-2.6'],
      expected: 'gpt-image-2.6',
    },
    {
      name: 'falls back to the first permitted model when standard 2.6 is unavailable',
      models: ['gpt-image-2.5-flare', 'gpt-image-2.5'],
      expected: 'gpt-image-2.5-flare',
    },
  ])('selects the image default: $name', async (test) => {
    render(
      <ImageForm
        options={{
          available: true,
          models: test.models.map((model) => ({ ...options.models[0], model })),
        }}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    await waitFor(() => {
      expect(
        screen.getByRole('combobox', { name: test.expected })
      ).toBeInTheDocument()
    })
  })

  it('keeps the reused model when the 2.6 default becomes available', async () => {
    const reused = {
      input: { ...job.input, model: 'gpt-image-2.5' },
      version: 1,
    }
    const props = {
      reuse: reused,
      reference: null,
      onCreated: vi.fn(),
    }
    const view = render(
      <ImageForm
        {...props}
        options={{
          available: true,
          models: [{ ...options.models[0], model: 'gpt-image-2.5' }],
        }}
      />,
      { wrapper }
    )
    await waitFor(() => {
      expect(
        screen.getByRole('combobox', { name: 'gpt-image-2.5' })
      ).toBeInTheDocument()
    })
    view.rerender(
      <ImageForm
        {...props}
        options={{
          available: true,
          models: ['gpt-image-2.6', 'gpt-image-2.5'].map((model) => ({
            ...options.models[0],
            model,
          })),
        }}
      />
    )
    expect(
      screen.getByRole('combobox', { name: 'gpt-image-2.5' })
    ).toBeInTheDocument()
  })

  it('translates the resolution control and updates its label when the language changes', async () => {
    const translations = i18next.createInstance()
    await translations.init({
      lng: 'zhCN',
      fallbackLng: 'en',
      resources: {
        zhCN: (await import('@/i18n/locales/zh.json')).default,
        en: (await import('@/i18n/locales/en.json')).default,
      },
    })
    render(
      <I18nextProvider i18n={translations}>
        <ImageForm
          options={{
            available: true,
            models: [
              {
                ...options.models[0],
                model: 'gemini-3.1-flash-image',
                sizes: [''],
                qualities: [''],
                resolutions: ['512', '1K', '2K', '4K'],
              },
            ],
          }}
          reuse={null}
          reference={null}
          onCreated={vi.fn()}
        />
      </I18nextProvider>,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: '选择图片分辨率' }))
    expect(await screen.findByRole('group', { name: '分辨率' })).toBeVisible()
    await act(() => translations.changeLanguage('en'))
    expect(screen.getByRole('group', { name: 'Resolution' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Choose image resolution' })
    ).toBeVisible()
  })

  it('restores native image parameters and clears them when switching to a GPT model', async () => {
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockResolvedValue({ id: 'reused' })
    const input = {
      ...job.input,
      model: 'gemini-3.1-flash-image',
      aspect_ratio: '9:16',
      resolution: '2K',
    }
    render(
      <ImageForm
        options={{
          available: true,
          models: [
            {
              ...options.models[0],
              model: input.model,
              sizes: [''],
              qualities: [''],
              aspect_ratios: ['', '1:1', '9:16'],
              resolutions: ['512', '1K', '2K', '4K'],
            },
            ...options.models,
          ],
        }}
        reuse={{ input, version: 1 }}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    expect(
      screen.getByRole('button', { name: 'Aspect ratio' })
    ).toHaveTextContent('9:16')
    expect(
      screen.getByRole('button', { name: 'Choose image resolution' })
    ).toHaveTextContent('2K')
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(input, expect.any(String), false, 1)
    )
    fireEvent.click(screen.getByRole('combobox', { name: /Nano Banana 2/ }))
    fireEvent.click(await screen.findByRole('option', { name: /gpt-image-1/ }))
    expect(
      screen.queryByRole('button', { name: 'Choose image resolution' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Choose image quality' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          model: 'gpt-image-1',
          aspect_ratio: undefined,
          resolution: undefined,
          quality: '',
          size: '',
        }),
        expect.any(String),
        false,
        1
      )
    )
  })

  it('shows native ratio and resolution in Gemini image details instead of quality', () => {
    render(
      <ImageResult
        job={{
          ...job,
          input: {
            ...job.input,
            model: 'gemini-3.1-flash-image',
            aspect_ratio: '16:9',
            resolution: '4K',
          },
        }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const details = within(screen.getByRole('dialog'))
    expect(details.getByText('Aspect ratio')).toBeVisible()
    expect(details.getByText('16:9')).toBeVisible()
    expect(details.getByText('Resolution')).toBeVisible()
    expect(details.getByText('4K')).toBeVisible()
    expect(details.queryByText('Quality')).not.toBeInTheDocument()
  })

  it('shows the Gemini request price and submits four references in a batch without GPT parameters', async () => {
    const gemini = {
      model: 'gemini-3.1-flash-image',
      group: 'antigravity',
      sizes: [''],
      qualities: [''],
      aspect_ratios: [
        '',
        '1:1',
        '2:3',
        '3:2',
        '3:4',
        '4:3',
        '4:5',
        '5:4',
        '9:16',
        '16:9',
        '21:9',
        '1:4',
        '4:1',
        '1:8',
        '8:1',
      ],
      resolutions: ['512', '1K', '2K', '4K'],
      max_count: 4,
      editing: true,
      max_references: 4,
    }
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...pricing,
        data: [
          {
            ...pricing.data[0],
            model_name: gemini.model,
            enable_groups: ['antigravity'],
            quota_type: 1,
            model_price: 0.2,
            billing_mode: 'ratio',
            billing_expr: undefined,
          },
        ],
        group_ratio: { default: 9, antigravity: 1 },
      },
    })
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockResolvedValue({ id: 'gemini-job' })
    const upload = vi
      .spyOn(imageAPI, 'uploadReference')
      .mockImplementation(async (file) => file.name.replace('.png', ''))
    const onCreated = vi.fn()
    const referenceState = vi.fn()
    render(
      <ImageForm
        options={{ available: true, models: [gemini] }}
        reuse={null}
        reference={{
          localId: 'gemini-reference',
          name: 'cat.png',
          blob: new File(['cat'], 'cat.png', { type: 'image/png' }),
        }}
        onReferenceStateChange={referenceState}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    await waitFor(() =>
      expect(
        screen.getByRole('status', { name: 'Estimated image cost' })
      ).toHaveTextContent('$0.2')
    )
    expect(
      screen.getByRole('combobox', { name: /Nano Banana 2/ })
    ).toBeInTheDocument()
    expect(screen.queryByText(gemini.model)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Choose image size' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Choose image quality' })
    ).not.toBeInTheDocument()
    const resolutionTrigger = screen.getByRole('button', {
      name: 'Choose image resolution',
    })
    expect(resolutionTrigger).toHaveTextContent('1K')
    fireEvent.click(resolutionTrigger)
    const resolutions = within(
      await screen.findByRole('group', { name: 'Resolution' })
    )
    expect(resolutions.getByRole('button', { name: '1K' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    fireEvent.click(resolutions.getByRole('button', { name: '4K' }))
    expect(resolutionTrigger).toHaveTextContent('4K')
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Make the rocket green' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Aspect ratio' }))
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    expect(ratios.getAllByRole('button')).toHaveLength(6)
    expect(
      ratios.getAllByRole('button').map((button) => button.textContent)
    ).toEqual([
      'Free ratioModel decides',
      '1:1Square image',
      '16:9Landscape image',
      '9:16Portrait image',
      '3:4Portrait image',
      '4:3Landscape image',
    ])
    fireEvent.click(ratios.getByRole('button', { name: /16:9/ }))
    expect(screen.getByLabelText('Image prompt')).toHaveValue(
      'Make the rocket green'
    )
    fireEvent.keyDown(ratios.getByRole('button', { name: /16:9/ }), {
      key: 'Escape',
    })
    expect(
      screen.getByRole('button', { name: 'Choose number of images' })
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(referenceState).toHaveBeenLastCalledWith({
        count: 1,
        enabled: true,
        limit: 4,
      })
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    )
    const referenceInput = await screen.findByLabelText(
      'Reference images (up to 4)',
      {
        selector: 'input',
      }
    )
    expect(referenceInput).toHaveAttribute('multiple')
    expect(referenceInput).toBeEnabled()
    // Reject the fifth input before uploading, then accept the full valid set.
    const files = Array.from(
      { length: 4 },
      (_, index) =>
        new File(['image'], `ref-${index + 2}.png`, { type: 'image/png' })
    )
    fireEvent.change(referenceInput, { target: { files } })
    expect(
      await screen.findByText('You can add up to 4 reference images.')
    ).toBeInTheDocument()
    expect(upload).not.toHaveBeenCalled()
    fireEvent.change(referenceInput, { target: { files: files.slice(0, 3) } })
    await waitFor(() =>
      expect(referenceState).toHaveBeenLastCalledWith({
        count: 4,
        enabled: true,
        limit: 4,
      })
    )
    expect(upload).not.toHaveBeenCalled()
    expect(referenceInput).toBeDisabled()
    fireEvent.keyDown(referenceInput, { key: 'Escape' })
    fireEvent.click(
      screen.getByRole('button', { name: 'Choose number of images' })
    )
    const counts = within(
      await screen.findByRole('group', { name: 'Number of images' })
    )
    fireEvent.click(counts.getByRole('button', { name: '4' }))
    await waitFor(() =>
      expect(
        screen.getByRole('status', { name: 'Estimated image cost' })
      ).toHaveTextContent('$0.8')
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Make the rocket green' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('gemini-job'))
    expect(upload).toHaveBeenCalledTimes(4)
    expect(create).toHaveBeenCalledWith(
      {
        model: gemini.model,
        prompt: 'Make the rocket green',
        n: 4,
        size: '',
        quality: '',
        aspect_ratio: '16:9',
        resolution: '4K',
        reference_id: undefined,
        reference_ids: [
          'cat',
          ...Array.from({ length: 3 }, (_, index) => `ref-${index + 2}`),
        ],
      },
      expect.any(String),
      false,
      1
    )
  })

  it('shows persistent browser history and disables deletion in an empty gallery', async () => {
    render(<ImageStudio />, { wrapper })
    expect(
      await screen.findByText(
        'Images and history are saved in this browser until you delete them. Clearing browser data also removes them.'
      )
    ).toBeInTheDocument()
    expect(await screen.findByText('No images yet')).toBeInTheDocument()
    expect(screen.queryByText(/remaining|expires in/i)).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Select records' })
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled()
  })
  it('disables generation when image storage is unavailable', async () => {
    render(
      <ImageForm
        options={{ ...options, available: false }}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    expect(
      screen.getByRole('button', { name: 'Generate image' })
    ).toBeDisabled()
  })
  it('keeps size and ratio modes mutually exclusive and submits the effective size and count', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, data: { id: 'task-one' } },
    })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={{
          ...options,
          models: [
            {
              ...options.models[0],
              sizes: ['', '1024x1024', '1536x1024', '1024x1536'],
            },
          ],
        }}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    const sizes = within(
      await screen.findByRole('group', { name: 'Image size' })
    )
    fireEvent.click(sizes.getByRole('button', { name: '1536×1024' }))
    const ratioTrigger = screen.getByRole('button', { name: 'Aspect ratio' })
    const sizeTrigger = screen.getByRole('button', {
      name: 'Choose image size',
    })
    expect(ratioTrigger).toHaveTextContent('Free ratio')
    fireEvent.click(ratioTrigger)
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    fireEvent.click(ratios.getByRole('button', { name: /2:3/ }))
    expect(sizeTrigger).toHaveTextContent('Auto')
    expect(ratioTrigger).toHaveTextContent('2:3')
    fireEvent.click(sizeTrigger)
    expect(sizes.getByRole('button', { name: 'Auto' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(sizes.getByRole('button', { name: '1024×1536' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    fireEvent.click(sizes.getByRole('button', { name: '1024×1024' }))
    expect(ratioTrigger).toHaveTextContent('Free ratio')
    fireEvent.click(ratioTrigger)
    expect(ratios.getByRole('button', { name: /Free ratio/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(ratios.getByRole('button', { name: /2:3/ })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    fireEvent.click(ratios.getByRole('button', { name: /3:2/ }))
    expect(sizeTrigger).toHaveTextContent('Auto')
    fireEvent.click(ratioTrigger)
    const countTrigger = screen.getByRole('button', {
      name: 'Choose number of images',
    })
    expect(countTrigger).toHaveTextContent('1')
    fireEvent.click(countTrigger)
    const counts = within(
      await screen.findByRole('group', { name: 'Number of images' })
    )
    fireEvent.click(counts.getByRole('button', { name: '3' }))
    await waitFor(() =>
      expect(countTrigger).toHaveAttribute('aria-expanded', 'false')
    )
    expect(countTrigger).toHaveTextContent('3')
    fireEvent.click(countTrigger)
    const selectedCount = within(
      await screen.findByRole('group', { name: 'Number of images' })
    ).getByRole('button', { name: '3' })
    expect(selectedCount).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(selectedCount)
    expect(countTrigger).toHaveTextContent('3')
    expect(post).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({ size: '1536x1024', n: 3 }),
      expect.any(Object)
    )
  })
  it('offers only supported sizes and counts while storage is unavailable', async () => {
    render(
      <ImageForm
        options={{
          available: false,
          models: [{ ...options.models[0], max_count: 1 }],
        }}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    const sizes = within(
      await screen.findByRole('group', { name: 'Image size' })
    )
    expect(
      sizes.getAllByRole('button').map((item) => item.textContent)
    ).toEqual(['Auto', '1024×1024'])
    fireEvent.click(sizes.getByRole('button', { name: '1024×1024' }))
    fireEvent.click(screen.getByRole('button', { name: 'Aspect ratio' }))
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    expect(ratios.queryByRole('button', { name: /3:2|2:3|3:4|4:3/ })).toBeNull()
    expect(ratios.getByRole('button', { name: /Free ratio/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    fireEvent.click(sizes.getByRole('button', { name: 'Auto' }))
    expect(sizes.getByRole('button', { name: 'Auto' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    expect(
      screen.queryByRole('button', { name: 'Choose number of images' })
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Choose image quality' })
    )
    const qualities = within(
      await screen.findByRole('group', { name: 'Quality' })
    )
    expect(
      qualities.getAllByRole('button').map((button) => button.textContent)
    ).toEqual(['Auto', 'High'])
    expect(
      screen.getByRole('button', { name: 'Generate image' })
    ).toBeDisabled()
  })
  it.each([
    ['3:4', '1152x1536'],
    ['4:3', '1536x1152'],
  ])(
    'submits the %s ratio while displaying automatic size',
    async (ratio, size) => {
      const post = vi.spyOn(api, 'post').mockResolvedValue({
        data: { success: true, data: { id: 'ratio-task' } },
      })
      const onCreated = vi.fn()
      render(
        <ImageForm
          options={{
            ...options,
            models: [
              {
                ...options.models[0],
                model: 'gpt-image-2',
                custom_size: true,
                sizes: ['', '1024x1024', '1536x864', '864x1536'],
              },
            ],
          }}
          reuse={null}
          reference={null}
          onCreated={onCreated}
        />,
        { wrapper }
      )
      fireEvent.change(screen.getByLabelText('Image prompt'), {
        target: { value: 'A small house' },
      })
      const ratioTrigger = screen.getByRole('button', { name: 'Aspect ratio' })
      fireEvent.click(ratioTrigger)
      const ratios = within(
        await screen.findByRole('group', { name: 'Aspect ratio' })
      )
      fireEvent.click(ratios.getByRole('button', { name: new RegExp(ratio) }))
      expect(ratioTrigger).toHaveTextContent(ratio)
      expect(
        screen.getByRole('button', { name: 'Choose image size' })
      ).toHaveTextContent('Auto')
      fireEvent.click(ratioTrigger)
      fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
      await waitFor(() => expect(onCreated).toHaveBeenCalledWith('ratio-task'))
      expect(post).toHaveBeenCalledWith(
        '/api/image-studio/jobs',
        expect.objectContaining({
          model: 'gpt-image-2',
          size,
          prompt: `A small house\n\nImage aspect ratio: ${ratio}`,
        }),
        expect.any(Object)
      )
    }
  )
  it('updates only the inserted ratio line when switching ratios and removes it for free ratio', async () => {
    render(
      <ImageForm
        options={{
          ...options,
          models: [{ ...options.models[0], custom_size: true }],
        }}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    const prompt = screen.getByLabelText('Image prompt')
    const original = 'A poster showing the text 16:9.\nKeep this sentence.'
    fireEvent.change(prompt, { target: { value: original } })
    fireEvent.click(screen.getByRole('button', { name: 'Aspect ratio' }))
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    fireEvent.click(ratios.getByRole('button', { name: /3:4/ }))
    expect(prompt).toHaveValue(`${original}\n\nImage aspect ratio: 3:4`)
    fireEvent.click(ratios.getByRole('button', { name: /4:3/ }))
    expect(prompt).toHaveValue(`${original}\n\nImage aspect ratio: 4:3`)
    fireEvent.click(ratios.getByRole('button', { name: /Free ratio/ }))
    expect(prompt).toHaveValue(original)
  })
  it('clears the reused automatic ratio without adding size instructions when selecting a fixed size', async () => {
    render(
      <ImageForm
        options={options}
        reuse={{
          version: 1,
          input: {
            model: options.models[0].model,
            prompt: 'A lake\n\nImage aspect ratio: 3:4',
            size: '1152x1536',
            quality: '',
            n: 1,
          },
        }}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    const sizes = within(
      await screen.findByRole('group', { name: 'Image size' })
    )
    fireEvent.click(sizes.getByRole('button', { name: '1024×1024' }))
    expect(screen.getByLabelText('Image prompt')).toHaveValue('A lake')
    fireEvent.click(sizes.getByRole('button', { name: 'Auto' }))
    expect(screen.getByLabelText('Image prompt')).toHaveValue('A lake')
  })
  it('preserves a user-edited ratio sentence when switching back to free ratio', async () => {
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    const prompt = screen.getByLabelText('Image prompt')
    fireEvent.click(screen.getByRole('button', { name: 'Aspect ratio' }))
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    fireEvent.click(ratios.getByRole('button', { name: /1:1/ }))
    fireEvent.change(prompt, {
      target: { value: 'My own square image instructions.' },
    })
    fireEvent.click(ratios.getByRole('button', { name: /Free ratio/ }))
    expect(prompt).toHaveValue('My own square image instructions.')
  })
  it('switches a selected ratio to a custom size and submits the chosen quality', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, data: { id: 'task-one' } },
    })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={{
          ...options,
          models: [
            {
              ...options.models[0],
              model: 'gpt-image-2',
              qualities: ['', 'low', 'medium', 'high'],
              custom_size: true,
              sizes: ['', '1024x1024', '1536x864', '864x1536'],
            },
          ],
        }}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    const sizes = within(
      await screen.findByRole('group', { name: 'Image size' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Aspect ratio' }))
    const ratios = within(
      await screen.findByRole('group', { name: 'Aspect ratio' })
    )
    fireEvent.click(ratios.getByRole('button', { name: /16:9/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    fireEvent.click(sizes.getByRole('button', { name: 'Custom' }))
    expect(
      screen.getByRole('button', { name: 'Aspect ratio' })
    ).toHaveTextContent('Free ratio')
    fireEvent.change(screen.getByRole('textbox', { name: 'Width' }), {
      target: { value: '3840' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Height' }), {
      target: { value: '2160' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    const qualityTrigger = screen.getByRole('button', {
      name: 'Choose image quality',
    })
    expect(qualityTrigger).toHaveTextContent('Auto')
    fireEvent.click(qualityTrigger)
    const qualities = within(
      await screen.findByRole('group', { name: 'Quality' })
    )
    expect(
      qualities.getAllByRole('button').map((button) => button.textContent)
    ).toEqual(['Auto', 'Low', 'Medium', 'High'])
    expect(
      qualities.queryByRole('button', { name: 'Model default' })
    ).not.toBeInTheDocument()
    fireEvent.click(qualities.getByRole('button', { name: 'High' }))
    await waitFor(() =>
      expect(qualityTrigger).toHaveAttribute('aria-expanded', 'false')
    )
    expect(qualityTrigger).toHaveTextContent('High')
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({
        model: 'gpt-image-2',
        size: '3840x2160',
        quality: 'high',
      }),
      expect.any(Object)
    )
  })
  it.each([
    {
      reason: 'a dimension is not a multiple of 16',
      width: '1025',
      height: '1024',
      invalid: 'width',
    },
    {
      reason: 'the pixel limit is exceeded',
      width: '3840',
      height: '2176',
      invalid: 'both',
    },
    {
      reason: 'height is not a multiple of 16',
      width: '1024',
      height: '1025',
      invalid: 'height',
    },
    {
      reason: 'the pixel count is below the minimum',
      width: '624',
      height: '1024',
      invalid: 'both',
    },
    {
      reason: 'the aspect ratio exceeds 3:1',
      width: '3072',
      height: '1008',
      invalid: 'both',
    },
    {
      reason: 'a dimension is zero',
      width: '0',
      height: '1024',
      invalid: 'width',
    },
  ])(
    'rejects a custom size when $reason without creating a paid task',
    async ({ width, height, invalid }) => {
      const post = vi.spyOn(api, 'post').mockResolvedValue({
        data: { success: true, data: { id: 'task-one' } },
      })
      render(
        <ImageForm
          options={{
            ...options,
            models: [
              {
                ...options.models[0],
                model: 'gpt-image-2',
                custom_size: true,
                sizes: ['', '1024x1024', '1536x864', '864x1536'],
              },
            ],
          }}
          reuse={null}
          reference={null}
          onCreated={vi.fn()}
        />,
        { wrapper }
      )
      fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
      await screen.findByRole('group', { name: 'Image size' })
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Image size' })).getByRole(
          'button',
          { name: 'Custom' }
        )
      )
      const widthInput = screen.getByRole('textbox', { name: 'Width' })
      const heightInput = screen.getByRole('textbox', { name: 'Height' })
      for (const input of [widthInput, heightInput]) {
        for (const value of ['4096', '12345678', '-16', '1.5', '1e3', 'abc']) {
          fireEvent.change(input, { target: { value } })
          expect(input).toHaveValue('1024')
        }
        fireEvent.change(input, { target: { value: '' } })
        expect(input).toHaveValue('')
        fireEvent.change(input, { target: { value: '1024' } })
      }
      fireEvent.change(widthInput, { target: { value: width } })
      fireEvent.change(screen.getByRole('textbox', { name: 'Height' }), {
        target: { value: height },
      })
      expect(await screen.findByRole('alert')).not.toBeEmptyDOMElement()
      fireEvent.change(screen.getByLabelText('Image prompt'), {
        target: { value: 'A small house' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
      expect(await screen.findByRole('alert')).not.toBeEmptyDOMElement()
      expect(screen.getByRole('textbox', { name: 'Width' })).toHaveAttribute(
        'aria-invalid',
        String(invalid !== 'height')
      )
      expect(screen.getByRole('textbox', { name: 'Height' })).toHaveAttribute(
        'aria-invalid',
        String(invalid !== 'width')
      )
      expect(
        screen.getByRole('button', { name: 'Choose image size' })
      ).not.toHaveAttribute('aria-invalid', 'true')
      expect(post).not.toHaveBeenCalled()
    }
  )
  it('updates the request-price estimate when image count changes without charging', async () => {
    const post = vi.spyOn(api, 'post')
    render(
      <ImageForm
        options={costOptions}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    const estimate = screen.getByRole('status', {
      name: 'Estimated image cost',
    })
    await waitFor(() => expect(estimate).toHaveTextContent(/^\$0\.04$/))
    expect(screen.queryByText('Image output only')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Cost estimate details' })
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Choose number of images' })
    )
    const counts = within(
      await screen.findByRole('group', { name: 'Number of images' })
    )
    fireEvent.click(counts.getByRole('button', { name: '4' }))
    await waitFor(() => expect(estimate).toHaveTextContent(/^\$0\.16$/))
    expect(screen.getByRole('button', { name: 'Generate image' })).toBeEnabled()
    expect(post).not.toHaveBeenCalled()
  })
  it('shows an output-only range for Auto and updates it for the selected size and quality', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...pricing,
        group_ratio: { default: 1 },
        data: [
          {
            ...pricing.data[0],
            billing_expr: 'tier("standard", p * 5 + c * 30)',
          },
        ],
      },
    })
    render(
      <ImageForm
        options={costOptions}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    const estimate = screen.getByRole('status', {
      name: 'Estimated image cost',
    })
    await waitFor(() =>
      expect(estimate).toHaveTextContent('$0.00162 – $0.71157')
    )
    expect(screen.queryByText('Image output only')).not.toBeInTheDocument()
    const detailsButton = screen.getByRole('button', {
      name: 'Cost estimate details',
    })
    act(() => detailsButton.focus())
    expect(
      await screen.findByText(
        'Excludes prompt and reference-image input costs. Final cost depends on actual usage.'
      )
    ).toBeVisible()
    expect(
      screen.getByText(
        'Automatic size or quality is shown as a range across supported settings.'
      )
    ).toBeVisible()
    act(() => detailsButton.blur())
    fireEvent.click(
      screen.getByRole('button', { name: 'Choose image quality' })
    )
    fireEvent.click(
      within(await screen.findByRole('group', { name: 'Quality' })).getByRole(
        'button',
        { name: 'Low' }
      )
    )
    fireEvent.click(screen.getByRole('button', { name: 'Choose image size' }))
    fireEvent.click(
      within(
        await screen.findByRole('group', { name: 'Image size' })
      ).getByRole('button', { name: '1024×1024' })
    )
    await waitFor(() => expect(estimate).toHaveTextContent('≈ $0.00588'))
    expect(screen.queryByText('Image output only')).not.toBeInTheDocument()
  })
  it('keeps generation available while pricing loads and after the pricing request fails', async () => {
    let rejectPricing!: (reason: Error) => void
    vi.mocked(api.get).mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectPricing = reject
      })
    )
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { success: true, data: { id: 'task-one' } } })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={costOptions}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    const estimate = screen.getByRole('status', {
      name: 'Estimated image cost',
    })
    expect(estimate).toHaveTextContent('Estimating…')
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    expect(screen.getByRole('button', { name: 'Generate image' })).toBeEnabled()
    rejectPricing(new Error('pricing offline'))
    await waitFor(() =>
      expect(estimate).toHaveTextContent('Estimate unavailable')
    )
    expect(screen.getByRole('button', { name: 'Generate image' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(post).toHaveBeenCalledTimes(1)
  })
  it('shows an unavailable estimate for unsupported expressions without blocking generation', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...pricing,
        data: [{ ...pricing.data[0], billing_expr: 'tier("custom", c * c)' }],
      },
    })
    render(
      <ImageForm
        options={costOptions}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    await waitFor(() =>
      expect(
        screen.getByRole('status', { name: 'Estimated image cost' })
      ).toHaveTextContent('Estimate unavailable')
    )
    expect(screen.queryByText('Image output only')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate image' })).toBeEnabled()
  })
  it('rejects an empty prompt without creating a paid task', async () => {
    const post = vi.spyOn(api, 'post')
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Generate image' })
      ).toBeEnabled()
    )
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    expect(
      await screen.findByText('Enter a prompt of up to 16,000 characters')
    ).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })
  it('submits with Enter once while preserving Shift+Enter and IME confirmation', async () => {
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockResolvedValue({ id: 'keyboard-task' })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    const prompt = screen.getByLabelText('Image prompt')
    fireEvent.change(prompt, { target: { value: 'A small house' } })
    expect(fireEvent.keyDown(prompt, { key: 'Enter', shiftKey: true })).toBe(
      true
    )
    expect(fireEvent.keyDown(prompt, { key: 'Enter', isComposing: true })).toBe(
      true
    )
    expect(fireEvent.keyDown(prompt, { key: 'Enter', keyCode: 229 })).toBe(true)
    fireEvent.keyDown(prompt, { key: 'Enter', repeat: true })
    expect(create).not.toHaveBeenCalled()
    fireEvent.keyDown(prompt, { key: 'Enter' })
    fireEvent.keyDown(prompt, { key: 'Enter' })
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('keyboard-task'))
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0][0].prompt).toBe('A small house')
  })
  it('validates an empty prompt when pressing Enter', async () => {
    const create = vi.spyOn(imageAPI, 'createImageJob')
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.keyDown(screen.getByLabelText('Image prompt'), { key: 'Enter' })
    expect(
      await screen.findByText('Enter a prompt of up to 16,000 characters')
    ).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })
  it('requires confirmation for an active duplicate and keeps confirmed retries on one request key', async () => {
    const conflict = Object.assign(new Error('duplicate'), {
      isAxiosError: true,
      response: { status: 409, data: { code: 'image_task_duplicate' } },
    })
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ id: 'repeated-task' })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Same prompt' },
    })
    const button = screen.getByRole('button', { name: 'Generate image' })
    fireEvent.click(button)
    fireEvent.click(button)
    const dialog = await screen.findByRole('alertdialog')
    expect(create).toHaveBeenCalledTimes(1)
    expect(onCreated).not.toHaveBeenCalled()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Generate another set' })
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Generate another set' })
    )
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('repeated-task'))
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1]).toEqual([
      create.mock.calls[0][0],
      create.mock.calls[0][1],
      true,
      1,
    ])
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  it('cancels a duplicate without generating and submits a changed prompt without confirmation', async () => {
    const conflict = Object.assign(new Error('duplicate'), {
      isAxiosError: true,
      response: { status: 409, data: { code: 'image_task_duplicate' } },
    })
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ id: 'different-task' })
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Original prompt' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(create).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Different prompt' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
    expect(create.mock.calls[1][0].prompt).toBe('Different prompt')
    expect(create.mock.calls[1][1]).not.toBe(create.mock.calls[0][1])
    expect(create.mock.calls[1][2]).toBe(false)
  })
  it('gives long model names the remaining detail width after the labels', async () => {
    const model = 'gpt-image-2.5-sunburst'
    render(
      <ImageResult
        job={{ ...job, input: { ...job.input, model } }}
        canEdit
        onReference={vi.fn()}
        onReuse={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const dialog = await screen.findByRole('dialog', { name: 'Image details' })
    const value = within(dialog).getByText(model)
    expect(value.closest('dl')).toHaveClass(
      'grid-cols-[max-content_minmax(0,1fr)]'
    )
    expect(value).toHaveClass('break-words')
  })
  it('opens a reference thumbnail without the upload popover and removes it from the form', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:reference-preview')
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={{
          localId: 'preview-ref',
          name: 'reference.png',
          blob: new File(['image'], 'reference.png', { type: 'image/png' }),
        }}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    expect(screen.getByRole('img', { name: 'reference.png' })).toHaveAttribute(
      'src',
      'blob:reference-preview'
    )
    expect(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    ).toHaveTextContent('1/4')
    fireEvent.click(
      screen.getByRole('button', { name: 'Image Preview: reference.png' })
    )
    const dialog = await screen.findByRole('dialog', { name: 'Image Preview' })
    expect(
      within(dialog).getByRole('img', { name: 'reference.png' })
    ).toHaveAttribute('src', 'blob:reference-preview')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove reference image: reference.png',
      })
    )
    expect(
      screen.queryByRole('group', { name: 'Reference images' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    ).not.toHaveTextContent('1/4')
  })
  it('releases a reference preview URL when the thumbnail is removed', () => {
    const createURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:uploaded-reference')
    const revokeURL = vi.spyOn(URL, 'revokeObjectURL')
    const blob = new File(['image'], 'reference.png', { type: 'image/png' })
    const view = render(
      <ImageReferencePreview
        reference={{ localId: 'ref', name: blob.name, blob }}
        disabled={false}
        onRemove={vi.fn()}
      />,
      { wrapper }
    )
    expect(createURL).toHaveBeenCalledWith(blob)
    expect(screen.getByRole('img', { name: blob.name })).toHaveAttribute(
      'src',
      'blob:uploaded-reference'
    )
    view.unmount()
    expect(revokeURL).toHaveBeenCalledWith('blob:uploaded-reference')
  })
  it('defers uploads until generation and never uploads a removed reference', async () => {
    let finishUploads!: () => void
    const uploadsReady = new Promise<void>((resolve) => {
      finishUploads = resolve
    })
    const post = vi.spyOn(api, 'post').mockImplementation(async (url, data) => {
      if (url === '/api/image-studio/references') {
        await uploadsReady
        const file = (data as FormData).get('image') as File
        return {
          data: { success: true, data: { id: file.name.replace('.png', '') } },
        }
      }
      return { data: { success: true, data: { id: 'task-one' } } }
    })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    )
    const input = await screen.findByLabelText('Reference images (up to 4)', {
      selector: 'input',
    })
    expect(input).toHaveAttribute('multiple')
    fireEvent.change(input, {
      target: {
        files: [1, 2, 3, 4].map(
          (number) =>
            new File(['image'], `ref-${number}.png`, { type: 'image/png' })
        ),
      },
    })
    await waitFor(() =>
      expect(screen.getAllByRole('img', { name: /ref-\d.png/ })).toHaveLength(4)
    )
    expect(post).not.toHaveBeenCalled()
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Remove reference image: ref-2.png',
      })
    )
    expect(
      screen.queryByRole('button', {
        name: 'Remove reference image: ref-2.png',
      })
    ).not.toBeInTheDocument()
    // Empty prompt validation should not trigger uploads.
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    expect(
      await screen.findByText('Enter a prompt of up to 16,000 characters')
    ).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
    expect(screen.getByRole('button', { name: /Uploading…/ })).toBeDisabled()
    finishUploads()
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    const uploadedNames = post.mock.calls
      .filter(([url]) => url === '/api/image-studio/references')
      .map(([, data]) => ((data as FormData).get('image') as File).name)
    expect(uploadedNames).toEqual(['ref-1.png', 'ref-3.png', 'ref-4.png'])
    const submitted = post.mock.calls.find(
      ([url]) => url === '/api/image-studio/jobs'
    )
    expect(submitted?.[1]).toEqual(
      expect.objectContaining({ reference_ids: ['ref-1', 'ref-3', 'ref-4'] })
    )
    expect(submitted?.[1]).not.toHaveProperty('reference_id')
  })
  it('rejects five selected references, unsupported types, and empty files without uploading', async () => {
    const post = vi.spyOn(api, 'post')
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    )
    const input = await screen.findByLabelText('Reference images (up to 4)', {
      selector: 'input',
    })
    fireEvent.change(input, {
      target: {
        files: [1, 2, 3, 4, 5].map(
          (number) =>
            new File(['image'], `ref-${number}.png`, { type: 'image/png' })
        ),
      },
    })
    expect(await screen.findByRole('alert')).not.toBeEmptyDOMElement()
    fireEvent.change(input, {
      target: {
        files: [new File(['gif'], 'anim.gif', { type: 'image/gif' })],
      },
    })
    expect(
      await screen.findByText('Use a PNG, JPEG or WebP image')
    ).toBeInTheDocument()
    fireEvent.change(input, {
      target: {
        files: [new File([], 'empty.png', { type: 'image/png' })],
      },
    })
    expect(
      await screen.findByText('Invalid or oversized image')
    ).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })
  it('caches succeeded uploads on partial failure during generation and retries only the failed file', async () => {
    let failedAttempts = 0
    const post = vi.spyOn(api, 'post').mockImplementation(async (url, data) => {
      if (url === '/api/image-studio/references') {
        const file = (data as FormData).get('image') as File
        if (file.name === 'ref-2.png' && failedAttempts++ === 0) {
          throw new Error('Upload failed')
        }
        return {
          data: { success: true, data: { id: file.name.replace('.png', '') } },
        }
      }
      return { data: { success: true, data: { id: 'task-one' } } }
    })
    const create = vi.spyOn(imageAPI, 'createImageJob')
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    )
    const input = await screen.findByLabelText('Reference images (up to 4)', {
      selector: 'input',
    })
    const first = new File(['image'], 'ref-1.png', { type: 'image/png' })
    const second = new File(['image'], 'ref-2.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [first, second] } })
    expect(
      await screen.findByRole('button', {
        name: 'Remove reference image: ref-1.png',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Remove reference image: ref-2.png' })
    ).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(
        post.mock.calls.filter(
          ([url]) => url === '/api/image-studio/references'
        )
      ).toHaveLength(2)
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Generate image' })
      ).toBeEnabled()
    )
    expect(create).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/references')
    ).toHaveLength(3)
    expect(post).toHaveBeenCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({ reference_ids: ['ref-1', 'ref-2'] }),
      expect.any(Object)
    )
  })
  it('reuses cached reference uploads across duplicate confirmation, retries, and repeated generations', async () => {
    const conflict = Object.assign(new Error('duplicate'), {
      isAxiosError: true,
      response: { status: 409, data: { code: 'image_task_duplicate' } },
    })
    const upload = vi
      .spyOn(imageAPI, 'uploadReference')
      .mockResolvedValue('cached-ref-1')
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ id: 'task-one' })
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce({ id: 'task-two' })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={{
          localId: 'ref-1',
          name: 'cat.png',
          blob: new File(['cat'], 'cat.png', { type: 'image/png' }),
        }}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Draw a cat' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(upload).toHaveBeenCalledTimes(1)
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Generate another set' })
    )
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(upload).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[1][1]).toBe(create.mock.calls[0][1])
    expect(create.mock.calls[1][2]).toBe(true)
    // Repeated generation with a modified prompt hits a transient error, then retries with cached upload & same key.
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Draw a cat in snow' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(3))
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Generate image' })
      ).toBeEnabled()
    )
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-two'))
    expect(upload).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[3][1]).toBe(create.mock.calls[2][1])
    expect(create.mock.calls[3][0]).toEqual(
      expect.objectContaining({
        prompt: 'Draw a cat in snow',
        reference_ids: ['cached-ref-1'],
      })
    )
  })
  it('recovers once by re-uploading when a cached reference returns image_reference_unavailable', async () => {
    const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
    const unavailable = Object.assign(new Error('unavailable'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          code: 'image_reference_unavailable',
          message: 'Reference image is unavailable',
        },
      },
    })
    let counter = 0
    const upload = vi
      .spyOn(imageAPI, 'uploadReference')
      .mockImplementation(async () => `ref-v${++counter}`)
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockResolvedValueOnce({ id: 'first-job' })
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValueOnce({ id: 'recovered-job' })
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={{
          localId: 'ref-1',
          name: 'cat.png',
          blob: new File(['cat'], 'cat.png', { type: 'image/png' }),
        }}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'First run' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('first-job'))
    expect(upload).toHaveBeenCalledTimes(1)

    // Second run uses cached ref-v1, gets 400 image_reference_unavailable, auto re-uploads ref-v2 and succeeds.
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Second run' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('recovered-job'))
    expect(upload).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1][0].reference_ids).toEqual(['ref-v1'])
    expect(create.mock.calls[2][0].reference_ids).toEqual(['ref-v2'])
    expect(create.mock.calls[2][1]).not.toBe(create.mock.calls[1][1])
    expect(notify).not.toHaveBeenCalled()

    // Third run fails both initial cached attempt and single re-upload retry -> surfaces error without looping.
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Third run' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('Reference image is unavailable')
    )
    expect(upload).toHaveBeenCalledTimes(3)
    expect(create).toHaveBeenCalledTimes(5)
  })
  it('recovers via re-upload when confirming a 409 duplicate hits image_reference_unavailable and closes the dialog if retry still fails', async () => {
    const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
    const conflict = Object.assign(new Error('duplicate'), {
      isAxiosError: true,
      response: { status: 409, data: { code: 'image_task_duplicate' } },
    })
    const unavailable = Object.assign(new Error('unavailable'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          code: 'image_reference_unavailable',
          message: 'Reference image is unavailable',
        },
      },
    })
    let counter = 0
    const upload = vi
      .spyOn(imageAPI, 'uploadReference')
      .mockImplementation(async () => `ref-dup-v${++counter}`)
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      // Round 1: initial 409 -> confirm gets 400 unavailable -> auto re-upload -> succeeds
      .mockRejectedValueOnce(conflict)
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValueOnce({ id: 'confirmed-recovered-job' })
      // Round 2: initial 409 -> confirm gets 400 unavailable -> re-upload retry also fails -> dialog closes & error toasts
      .mockRejectedValueOnce(conflict)
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={{
          localId: 'ref-dup',
          name: 'cat.png',
          blob: new File(['cat'], 'cat.png', { type: 'image/png' }),
        }}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Duplicate cat' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    const dialog1 = await screen.findByRole('alertdialog')
    expect(upload).toHaveBeenCalledTimes(1)
    fireEvent.click(
      within(dialog1).getByRole('button', { name: 'Generate another set' })
    )
    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith('confirmed-recovered-job')
    )
    expect(upload).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1][0].reference_ids).toEqual(['ref-dup-v1'])
    expect(create.mock.calls[1][1]).toBe(create.mock.calls[0][1])
    expect(create.mock.calls[1][2]).toBe(true)
    expect(create.mock.calls[2][0].reference_ids).toEqual(['ref-dup-v2'])
    expect(create.mock.calls[2][1]).not.toBe(create.mock.calls[1][1])
    expect(create.mock.calls[2][2]).toBe(true)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(notify).not.toHaveBeenCalled()

    // Round 2: retry still fails -> dialog closes instead of sticking open, error toast shown
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    const dialog2 = await screen.findByRole('alertdialog')
    expect(upload).toHaveBeenCalledTimes(2)
    fireEvent.click(
      within(dialog2).getByRole('button', { name: 'Generate another set' })
    )
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('Reference image is unavailable')
    )
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(upload).toHaveBeenCalledTimes(3)
    expect(create).toHaveBeenCalledTimes(6)
  })
  it('reuses an unexpired generated asset ID directly from the gallery and falls back to uploading on image_reference_unavailable', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([job])
    const localFile = new File(['original'], 'reference.png', {
      type: 'image/png',
    })
    vi.spyOn(imageAPI, 'readLocalImageReference').mockResolvedValue({
      file: localFile,
      reusableRemoteId: 'task-one-0-original',
      userId: 1,
    })
    const unavailable = Object.assign(new Error('unavailable'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          code: 'image_reference_unavailable',
          message: 'Reference image is unavailable',
        },
      },
    })
    let jobAttempts = 0
    const post = vi.spyOn(api, 'post').mockImplementation(async (url) => {
      if (url === '/api/image-studio/references') {
        return { data: { success: true, data: { id: 'reuploaded-ref' } } }
      }
      if (url === '/api/image-studio/jobs') {
        jobAttempts += 1
        if (jobAttempts === 1) {
          return { data: { success: true, data: { id: 'direct-job' } } }
        }
        if (jobAttempts === 2) {
          throw unavailable
        }
        return { data: { success: true, data: { id: 'fallback-job' } } }
      }
      return { data: { success: true, data: {} } }
    })
    render(<ImageStudio />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Use as reference' })
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Reference images (up to 4)' })
      ).toHaveTextContent('1/4')
    )
    expect(post).not.toHaveBeenCalled()

    // First generate reuses task-one-0-original directly with 0 /references calls.
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Add snow' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(jobAttempts).toBe(1))
    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/references')
    ).toHaveLength(0)
    expect(post).toHaveBeenCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({ reference_ids: ['task-one-0-original'] }),
      expect.any(Object)
    )

    // Second generate hits 400 image_reference_unavailable -> uploads local blob once and succeeds.
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Add rain' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(jobAttempts).toBe(3))
    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/references')
    ).toHaveLength(1)
    expect(post).toHaveBeenLastCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({ reference_ids: ['reuploaded-ref'] }),
      expect.any(Object)
    )
  })
  it('aborts image_reference_unavailable recovery without uploading or creating a job after switching accounts', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([job])
    vi.spyOn(imageAPI, 'readLocalImageReference').mockResolvedValue({
      file: new File(['original'], 'reference.png', { type: 'image/png' }),
      reusableRemoteId: 'task-one-0-original',
      userId: 1,
    })
    const unavailable = Object.assign(new Error('unavailable'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          code: 'image_reference_unavailable',
          message: 'Reference image is unavailable',
        },
      },
    })
    let rejectJob!: (reason?: unknown) => void
    let markJobSent!: () => void
    const jobSent = new Promise<void>((resolve) => {
      markJobSent = resolve
    })
    const post = vi.spyOn(api, 'post').mockImplementation(async (url) => {
      if (url === '/api/image-studio/references') {
        return { data: { success: true, data: { id: 'unexpected-upload' } } }
      }
      if (url === '/api/image-studio/jobs') {
        markJobSent()
        return await new Promise((_resolve, reject) => {
          rejectJob = reject
        })
      }
      return { data: { success: true, data: {} } }
    })

    render(<ImageStudio />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Use as reference' })
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Reference images (up to 4)' })
      ).toHaveTextContent('1/4')
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'User A edit prompt' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await jobSent

    // Switch active account from User A (id: 1) to User B (id: 2) while POST /jobs is pending.
    act(() => {
      useAuthStore
        .getState()
        .auth.setUser({ id: 2, username: 'user-b', role: 1 })
    })

    await act(async () => {
      rejectJob(unavailable)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/references')
    ).toHaveLength(0)
    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/jobs')
    ).toHaveLength(1)
  })
  it('preserves the frozen reference snapshot during image_reference_unavailable retry after clicking Reuse parameters', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([job])
    vi.spyOn(imageAPI, 'readLocalImageReference').mockResolvedValue({
      file: new File(['original'], 'reference.png', { type: 'image/png' }),
      reusableRemoteId: 'task-one-0-original',
      userId: 1,
    })
    const unavailable = Object.assign(new Error('unavailable'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          code: 'image_reference_unavailable',
          message: 'Reference image is unavailable',
        },
      },
    })
    let rejectFirstJob!: (reason?: unknown) => void
    let markFirstJobSent!: () => void
    const firstJobSent = new Promise<void>((resolve) => {
      markFirstJobSent = resolve
    })
    let jobAttempts = 0
    const post = vi.spyOn(api, 'post').mockImplementation(async (url) => {
      if (url === '/api/image-studio/references') {
        return {
          data: { success: true, data: { id: 'reuploaded-frozen-ref' } },
        }
      }
      if (url === '/api/image-studio/jobs') {
        jobAttempts += 1
        if (jobAttempts === 1) {
          markFirstJobSent()
          return await new Promise((_resolve, reject) => {
            rejectFirstJob = reject
          })
        }
        return { data: { success: true, data: { id: 'recovered-edit-job' } } }
      }
      return { data: { success: true, data: {} } }
    })

    render(<ImageStudio />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Use as reference' })
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Reference images (up to 4)' })
      ).toHaveTextContent('1/4')
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Add snow to house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await firstJobSent

    // While POST /jobs is pending, click "Reuse parameters" which clears live form references.
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const details = await screen.findByRole('dialog', { name: 'Image details' })
    fireEvent.click(
      within(details).getByRole('button', { name: 'Reuse parameters' })
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Reference images (up to 4)' })
      ).not.toHaveTextContent('1/4')
    )

    // Reject first POST /jobs with 400 image_reference_unavailable -> retry must re-upload frozen reference.
    act(() => {
      rejectFirstJob(unavailable)
    })

    await waitFor(() => expect(jobAttempts).toBe(2))
    const uploadCalls = post.mock.calls.filter(
      ([url]) => url === '/api/image-studio/references'
    )
    const jobCalls = post.mock.calls.filter(
      ([url]) => url === '/api/image-studio/jobs'
    )
    expect(uploadCalls).toHaveLength(1)
    expect(jobCalls).toHaveLength(2)
    expect(jobCalls[0][1]).toEqual(
      expect.objectContaining({
        prompt: 'Add snow to house',
        reference_ids: ['task-one-0-original'],
      })
    )
    expect(jobCalls[1][1]).toEqual(
      expect.objectContaining({
        prompt: 'Add snow to house',
        reference_ids: ['reuploaded-frozen-ref'],
      })
    )
    // Live form remains cleared with the reused parameters.
    expect(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    ).not.toHaveTextContent('1/4')
  })
  it('uses the same request key when retrying after a lost response', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce({
        data: { success: true, data: { id: 'task-one' } },
      })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Generate image' })
      ).toBeEnabled()
    )
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('task-one'))
    expect(post.mock.calls[0][2]?.headers).toEqual(
      post.mock.calls[1][2]?.headers
    )
  })
  it('keeps running tasks visible and disables deleting them', () => {
    render(
      <ImageResult
        job={{ ...job, status: 'running', assets: [] }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
      'Generating…'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    expect(screen.getByRole('button', { name: 'Delete image' })).toBeDisabled()
  })
  it('allows reusing expired parameters without offering downloads', () => {
    const reuse = vi.fn()
    render(
      <ImageResult
        job={{ ...job, status: 'expired', assets: [] }}
        canEdit
        onReuse={reuse}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reuse parameters' }))
    expect(reuse).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'task-one' })
    )
  })
  it('shows an error with retry when the gallery request fails', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('unavailable'))
    render(<ImageStudio />, { wrapper })
    expect(
      (await screen.findAllByRole('button', { name: 'Retry' })).length
    ).toBeGreaterThan(0)
  })
  it('opens details and closes only after adding the reference succeeds', async () => {
    let finish!: () => void
    const reference = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        })
    )
    render(
      <ImageResult
        job={job}
        canEdit
        onReuse={vi.fn()}
        onReference={reference}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Image details')
    fireEvent.click(screen.getByRole('button', { name: 'Use as reference' }))
    await waitFor(() =>
      expect(reference).toHaveBeenCalledWith(job, 'task-one-0-original')
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await act(async () => finish())
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })
  it('shows one compact card per generation and reuses parameters from its details', async () => {
    const second = {
      ...job,
      id: 'task-two',
      quota: 100000,
      input: {
        ...job.input,
        prompt: 'A blue lake',
        size: '1024x1024',
        quality: 'high',
      },
    }
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([second, job])
    render(<ImageStudio />, { wrapper })
    const lake = await screen.findByRole('article', { name: 'A blue lake' })
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(within(lake).queryByText('1024×1024')).not.toBeInTheDocument()
    fireEvent.click(within(lake).getByRole('button', { name: 'Details' }))
    const details = screen.getByRole('dialog')
    expect(within(details).getByText('1024×1024')).toBeInTheDocument()
    expect(within(details).getByText('High')).toBeInTheDocument()
    expect(within(details).getByText('Generation cost')).toBeInTheDocument()
    fireEvent.click(
      within(details).getByRole('button', { name: 'Reuse parameters' })
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Image prompt')).toHaveValue('A blue lake')
    )
  })
  it('requires confirmation before removing a history entry', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([job])
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: {
        success: true,
        data: url === '/api/image-studio/options' ? options : [job],
      },
    }))
    const remove = vi
      .spyOn(imageAPI, 'deleteImageJobs')
      .mockResolvedValue(undefined)
    render(<ImageStudio />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete image' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName(
      'Delete image generation?'
    )
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(remove).not.toHaveBeenCalled()
  })
  it('selects records by card without opening details and downloads only selected images', async () => {
    const load = vi
      .spyOn(imageAPI, 'getImageURL')
      .mockResolvedValue('blob:download')
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([
      batchJob,
      { ...job, id: 'another', input: { ...job.input, prompt: 'Another' } },
    ])
    render(<ImageStudio />, { wrapper })
    const select = screen.getByRole('button', { name: 'Select records' })
    await waitFor(() => expect(select).toBeEnabled())
    fireEvent.click(select)
    const card = screen.getByRole('article', { name: 'A small house' })
    fireEvent.click(
      within(card).getByRole('button', { name: 'Preview generated image' })
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const checkbox = within(card).getByRole('checkbox')
    expect(checkbox).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Download selected' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2))
    expect(load).toHaveBeenCalledWith('task-one-0-original', true)
    expect(load).toHaveBeenCalledWith('task-one-1-original', true)
    fireEvent.click(within(card).getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(4))
    expect(checkbox).toBeChecked()
    fireEvent.click(within(card).getByRole('button', { name: 'Details' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Image details')
    expect(checkbox).toBeChecked()
  })
  it('opens one detail dialog to switch and delete individual images', async () => {
    const remove = vi
      .spyOn(imageAPI, 'deleteImageAssets')
      .mockResolvedValue(undefined)
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([batchJob])
    render(<ImageStudio />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    expect(screen.getByRole('button', { name: 'Download all' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'View image 2' }))
    expect(screen.getByRole('button', { name: 'Download image' })).toBeEnabled()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete image' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith(['task-one-1-original'])
    )
  })
  it('clears finished history after confirmation while keeping a running generation', async () => {
    const running: ImageJob = {
      ...job,
      id: 'task-running',
      status: 'running',
      input: { ...job.input, prompt: 'Still generating' },
      assets: [],
    }
    const failed: ImageJob = {
      ...job,
      id: 'task-failed',
      status: 'failed',
      input: { ...job.input, prompt: 'A failed request' },
      assets: [],
    }
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([
      batchJob,
      running,
      failed,
    ])
    const remove = vi
      .spyOn(imageAPI, 'deleteImageJobs')
      .mockImplementation(async () => {
        vi.mocked(imageAPI.getImageJobs).mockResolvedValue([running])
      })
    render(<ImageStudio />, { wrapper })
    const selectImages = screen.getByRole('button', { name: 'Select records' })
    await waitFor(() => expect(selectImages).toBeEnabled())
    fireEvent.click(selectImages)
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).toBeChecked()
    }
    expect(
      screen.queryByRole('checkbox', { name: /Still generating/ })
    ).not.toBeInTheDocument()
    expect(await screen.findByRole('status', { name: '' })).toHaveTextContent(
      'Generating…'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    let dialog = await screen.findByRole('alertdialog', {
      name: 'Clear all image history?',
    })
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    dialog = await screen.findByRole('alertdialog', {
      name: 'Clear all image history?',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }))
    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith(['task-one', 'task-failed'])
    )
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
      'Generating…'
    )
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled()
  })
  it('keeps the selected-record deletion dialog open and shows an asynchronous deletion failure', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([batchJob])
    let rejectDeletion!: (reason: Error) => void
    const remove = vi.spyOn(imageAPI, 'deleteImageJobs').mockReturnValue(
      new Promise<void>((_resolve, reject) => {
        rejectDeletion = reject
      })
    )
    render(<ImageStudio />, { wrapper })
    const selectImages = screen.getByRole('button', { name: 'Select records' })
    await waitFor(() => expect(selectImages).toBeEnabled())
    fireEvent.click(selectImages)
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete selected records?',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith(['task-one']))
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Delete' })
      ).toBeDisabled()
    )
    rejectDeletion(new Error('Browser storage is unavailable'))
    expect(
      await within(dialog).findByText('Browser storage is unavailable')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('alertdialog', { name: 'Delete selected records?' })
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeEnabled()
  })
  it('keeps a missing original visible without requesting unavailable bytes or enabling download', () => {
    const load = vi.spyOn(imageAPI, 'getImageURL')
    render(
      <ImageResult
        job={{
          ...job,
          assets: [
            {
              id: 'missing-original',
              kind: 'original',
              url: '',
              unavailable: true,
            },
          ],
        }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    expect(screen.getByText('Image unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    expect(
      screen.getByRole('button', { name: 'Use as reference' })
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Download image' })
    ).toBeDisabled()
    expect(load).not.toHaveBeenCalled()
  })
  it('keeps the selected model label visible on narrow screens', async () => {
    render(
      <ImageForm
        options={options}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    expect(await screen.findByText('gpt-image-1')).not.toHaveClass('hidden')
  })

  it('shows the matching thumbnail on the card and in details until the original arrives', async () => {
    let finish!: (url: string) => void
    const loading = new Promise<string>((resolve) => {
      finish = resolve
    })
    vi.spyOn(imageAPI, 'getImageURL').mockReturnValue(loading)
    render(
      <ImageResult
        job={{
          ...job,
          pending_delivery: true,
          assets: [
            { ...job.assets[0], url: '' },
            { ...job.assets[1], url: 'blob:thumbnail' },
          ],
        }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    const card = screen.getByRole('article')
    const cardImage = within(card).getByRole('img')
    expect(cardImage).toHaveAttribute('src', 'blob:thumbnail')
    fireEvent.click(within(card).getByRole('button', { name: 'Details' }))
    const preview = screen.getByRole('region', { name: 'Image Preview' })
    expect(within(preview).getByRole('img')).toHaveAttribute(
      'src',
      'blob:thumbnail'
    )
    finish('blob:full-size')
    await waitFor(() => {
      expect(within(preview).getByRole('img')).toHaveAttribute(
        'src',
        'blob:full-size'
      )
      expect(cardImage).toHaveAttribute('src', 'blob:full-size')
    })
    fireEvent.error(within(preview).getByRole('img'))
    expect(within(preview).getByRole('img')).toHaveAttribute(
      'src',
      'blob:thumbnail'
    )
  })

  it('keeps the correct thumbnail selected when a different original finishes first', async () => {
    let finishFirst!: (url: string) => void
    const loadingFirst = new Promise<string>((resolve) => {
      finishFirst = resolve
    })
    vi.spyOn(imageAPI, 'getImageURL').mockImplementation((id) =>
      id === batchJob.assets[0].id
        ? loadingFirst
        : Promise.reject(new Error('Download interrupted'))
    )
    render(
      <ImageResult
        job={{
          ...batchJob,
          assets: [
            { ...batchJob.assets[0], url: '' },
            batchJob.assets[3],
            { ...batchJob.assets[2], url: '' },
            batchJob.assets[1],
          ],
        }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const preview = screen.getByRole('region', { name: 'Image Preview' })
    const first = screen.getByRole('button', { name: 'View image 1' })
    fireEvent.click(screen.getByRole('button', { name: 'View image 2' }))
    expect(within(preview).getByRole('img')).toHaveAttribute(
      'src',
      'blob:second-thumbnail'
    )
    finishFirst('blob:first-original')
    await waitFor(() =>
      expect(within(first).getByRole('img')).toHaveAttribute(
        'src',
        'blob:first-original'
      )
    )
    expect(within(preview).getByRole('img')).toHaveAttribute(
      'src',
      'blob:second-thumbnail'
    )
  })

  it('loads the selected original from browser storage before enabling preview', async () => {
    const load = vi
      .spyOn(imageAPI, 'getImageURL')
      .mockResolvedValue('blob:owned-image')
    render(
      <ImageResult
        job={{
          ...job,
          assets: [{ id: 'local-original', kind: 'original', url: '' }],
        }}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    await waitFor(() => expect(load).toHaveBeenCalledWith('local-original'))
    expect(
      await screen.findByRole('img', { name: 'Generated image' })
    ).toHaveAttribute('src', 'blob:owned-image')
    expect(
      screen.getByRole('button', { name: 'Preview generated image' })
    ).toBeEnabled()
  })
  it('keeps successful output downloadable when browser persistence fails', async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([
      { ...job, storage_error: true },
    ])
    render(<ImageStudio />, { wrapper })
    expect(
      await screen.findByText(
        'Could not save some images in this browser. Download them before closing this page.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled()
    expect(screen.getByText('Completed')).toBeInTheDocument()
  })
  it('appends generated references without replacing the prompt or existing references and caps at four', async () => {
    const onState = vi.fn()
    const props = {
      options,
      reuse: null,
      onCreated: vi.fn(),
      onReferenceStateChange: onState,
    }
    const view = render(<ImageForm {...props} reference={null} />, { wrapper })
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Keep my prompt' },
    })
    for (let i = 1; i <= 5; i++) {
      view.rerender(
        <ImageForm
          {...props}
          reference={{
            localId: `ref-${i}`,
            name: `Reference ${i}`,
            blob: new Blob(['img'], { type: 'image/png' }),
          }}
        />
      )
    }
    expect(screen.getByLabelText('Image prompt')).toHaveValue('Keep my prompt')
    fireEvent.click(
      screen.getByRole('button', { name: 'Reference images (up to 4)' })
    )
    expect(
      screen.getAllByRole('button', { name: /Remove reference image:/ })
    ).toHaveLength(4)
    expect(
      screen.getByRole('button', {
        name: 'Remove reference image: Reference 1',
      })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Remove reference image: Reference 5',
      })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeDisabled()
    expect(onState).toHaveBeenLastCalledWith({
      count: 4,
      enabled: true,
      limit: 4,
    })
  })
  it('updates details, actions and the shared close label when language changes', async () => {
    const french = (await import('@/i18n/locales/fr.json')).default.translation
    const chinese = (await import('@/i18n/locales/zh-TW.json')).default
      .translation
    i18next.addResourceBundle('fr', 'translation', french)
    i18next.addResourceBundle('zhTW', 'translation', chinese)
    render(
      <ImageResult
        job={job}
        canEdit
        onReuse={vi.fn()}
        onReference={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    try {
      await act(async () => {
        await i18next.changeLanguage('fr')
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        french['Image details']
      )
      expect(
        screen.getByRole('button', { name: french['Download image'] })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: french['Close'] })
      ).toBeInTheDocument()
      await act(async () => {
        await i18next.changeLanguage('zhTW')
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        chinese['Image details']
      )
      expect(
        screen.getByRole('button', { name: chinese['Delete image'] })
      ).toBeInTheDocument()
    } finally {
      await act(async () => {
        await i18next.changeLanguage('en')
      })
    }
  })
})

it('preserves the image prompt when a background pricing request returns HTTP 500', async () => {
  const redirect = vi.fn()
  const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
  const client = createAppQueryClient(redirect)
  const view = render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ImageStudio />
      </TooltipProvider>
    </QueryClientProvider>
  )
  const prompt = await screen.findByRole('textbox', { name: 'Image prompt' })
  fireEvent.change(prompt, { target: { value: 'Keep this prompt' } })
  await waitFor(() =>
    expect(client.getQueryData(['image-studio-pricing', 1])).toBeDefined()
  )
  vi.mocked(api.get).mockRejectedValue({
    response: {
      status: 500,
      data: { message: 'Pricing temporarily unavailable' },
    },
  })
  await act(async () => {
    await client.refetchQueries({ queryKey: ['image-studio-pricing', 1] })
  })
  expect(redirect).not.toHaveBeenCalled()
  expect(notify).toHaveBeenCalledWith('Pricing temporarily unavailable')
  expect(prompt).toHaveValue('Keep this prompt')
  view.unmount()
  client.clear()
})

it.each(['failed', 'unknown'] as const)(
  'notifies once when a running image task becomes %s without clearing the prompt',
  async (status) => {
    const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
    const client = createAppQueryClient()
    const running = { ...job, status: 'running' as const, assets: [] }
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([running])
    const view = render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ImageStudio />
        </TooltipProvider>
      </QueryClientProvider>
    )
    const prompt = await screen.findByRole('textbox', { name: 'Image prompt' })
    fireEvent.change(prompt, { target: { value: 'Keep this prompt' } })
    await waitFor(() =>
      expect(client.getQueryData(['image-studio-jobs', 1])).toEqual([running])
    )
    const failed = {
      ...running,
      status,
      error: 'Image generation failed; check usage logs',
    }
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([failed])
    await act(async () => {
      await client.refetchQueries({ queryKey: ['image-studio-jobs', 1] })
    })
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1))
    await act(async () => {
      await client.refetchQueries({ queryKey: ['image-studio-jobs', 1] })
    })
    expect(notify).toHaveBeenCalledTimes(1)
    expect(prompt).toHaveValue('Keep this prompt')
    view.unmount()
    client.clear()
  }
)

it('notifies when a newly submitted task has already failed on its first poll, but leaves old failures silent', async () => {
  const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
  const failed = {
    ...job,
    status: 'failed' as const,
    assets: [],
    error: 'Image generation failed; check usage logs',
  }
  vi.mocked(imageAPI.getImageJobs).mockResolvedValue([
    { ...failed, id: 'old-failure' },
  ])
  vi.spyOn(api, 'post').mockImplementation(async () => {
    vi.mocked(imageAPI.getImageJobs).mockResolvedValue([failed])
    return { data: { success: true, data: { id: job.id } } }
  })
  const client = createAppQueryClient()
  const view = render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ImageStudio />
      </TooltipProvider>
    </QueryClientProvider>
  )
  const prompt = await screen.findByRole('textbox', { name: 'Image prompt' })
  await waitFor(() =>
    expect(client.getQueryData(['image-studio-jobs', 1])).toBeDefined()
  )
  expect(notify).not.toHaveBeenCalled()
  fireEvent.change(prompt, { target: { value: 'Keep this prompt' } })
  fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
  await waitFor(() => expect(notify).toHaveBeenCalledTimes(1))
  expect(prompt).toHaveValue('Keep this prompt')
  view.unmount()
  client.clear()
})

it('renders automatic parameters when the server omits empty size and quality fields', async () => {
  const input = { model: job.input.model, prompt: job.input.prompt, n: 1 }
  const remoteJob: ImageJob = JSON.parse(
    JSON.stringify({ ...job, input, status: 'unknown', assets: [] })
  )
  render(
    <ImageResult
      job={remoteJob}
      canEdit
      onReuse={vi.fn()}
      onReference={vi.fn()}
      onDelete={vi.fn()}
    />,
    { wrapper }
  )
  fireEvent.click(screen.getByRole('button', { name: 'Details' }))
  expect(
    await screen.findByRole('heading', { name: 'Image details' })
  ).toBeInTheDocument()
  expect(screen.getAllByText('Auto')).toHaveLength(2)
})

it('shows completed images alongside pending and failed slots without waiting for the group', async () => {
  const grouped: ImageJob = {
    ...job,
    status: 'running',
    input: { ...job.input, n: 4 },
    items: [
      { id: 'one', status: 'success', asset_id: job.assets[0].id },
      { id: 'two', status: 'running' },
      {
        id: 'three',
        status: 'failed',
        error: 'Image generation failed; check usage logs',
      },
      { id: 'four', status: 'queued' },
    ],
  }
  render(
    <ImageResult
      job={grouped}
      canEdit
      onReuse={vi.fn()}
      onReference={vi.fn()}
      onDelete={vi.fn()}
    />,
    { wrapper }
  )
  expect(screen.getByText('1/4')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Download$/ })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'Details' }))
  const preview = screen.getByRole('region', { name: 'Image Preview' })
  const firstThumbnail = screen.getByRole('button', { name: 'View image 1' })
  fireEvent.keyDown(firstThumbnail, { key: 'ArrowUp' })
  expect(screen.getByRole('button', { name: 'View image 4' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  expect(within(preview).getByText('Queued')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'View image 3' }))
  expect(within(preview).getByText('Failed')).toBeInTheDocument()
  expect(
    await screen.findByRole('button', { name: 'View image 1' })
  ).toBeEnabled()
  expect(
    screen.getByRole('status', { name: 'Image 2: Generating…' })
  ).toBeInTheDocument()
  expect(
    screen.getByRole('status', { name: 'Image 4: Queued' })
  ).toBeInTheDocument()
  expect(
    screen.getByText('Image generation failed; check usage logs')
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Download all' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Delete all' })).toBeDisabled()
})

it('keeps the original card and switches images in one dialog with vertical arrow keys', async () => {
  render(
    <ImageResult
      job={batchJob}
      canEdit
      onReuse={vi.fn()}
      onReference={vi.fn()}
      onDelete={vi.fn()}
    />,
    { wrapper }
  )
  const card = screen.getByRole('article', { name: batchJob.input.prompt })
  expect(
    within(card).queryByRole('button', { name: 'View image 1' })
  ).not.toBeInTheDocument()
  fireEvent.click(within(card).getByRole('button', { name: 'Details' }))
  const dialog = screen.getByRole('dialog')
  const preview = within(dialog).getByRole('region', { name: 'Image Preview' })
  const first = within(dialog).getByRole('button', { name: 'View image 1' })
  const second = within(dialog).getByRole('button', { name: 'View image 2' })
  expect(first).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(second)
  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  await waitFor(() =>
    expect(within(preview).getByRole('img')).toHaveAttribute(
      'src',
      'blob:second-original'
    )
  )
  fireEvent.keyDown(second, { key: 'ArrowDown' })
  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveFocus()
  fireEvent.keyDown(first, { key: 'ArrowUp' })
  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(second).toHaveFocus()
})

it('lays nine equal-height results across responsive grid columns and remeasures changed heights', () => {
  let height = 300
  const callbacks: Array<() => void> = []
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 200,
      bottom: height,
      width: 200,
      height,
      toJSON: () => ({}),
    })
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        callbacks.push(callback)
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  )
  render(
    <ImageGallery
      jobs={Array.from({ length: 9 }, (_, i) => ({ ...job, id: `equal-${i}` }))}
      busy={false}
      canEdit={() => true}
      onReuse={vi.fn()}
      onReference={vi.fn()}
      onDelete={vi.fn()}
      onDeleteJobs={vi.fn()}
      onDeleteAssets={vi.fn()}
      onClearAll={vi.fn()}
    />,
    { wrapper }
  )
  const cards = screen.getAllByRole('article')
  expect(cards).toHaveLength(9)
  const grid = cards[0].parentElement?.parentElement
  expect(grid).toHaveClass(
    'grid',
    'grid-cols-2',
    'lg:grid-cols-4',
    'auto-rows-[1px]'
  )
  for (const card of cards) {
    expect(card.parentElement).toHaveStyle({ gridRowEnd: 'span 300' })
  }
  act(() => {
    height = 450
    callbacks.forEach((callback) => callback())
  })
  for (const card of cards) {
    expect(card.parentElement).toHaveStyle({ gridRowEnd: 'span 450' })
  }
})

it('shows no charge for balance rejection while preserving unknown costs', async () => {
  const rejection =
    'Insufficient balance for image generation. Please top up and try again.'
  const props = {
    canEdit: true,
    onReuse: vi.fn(),
    onReference: vi.fn(),
    onDelete: vi.fn(),
  }
  const view = render(
    <ImageResult
      {...props}
      job={{
        ...job,
        status: 'failed',
        error: rejection,
        quota: undefined,
        assets: [],
      }}
    />,
    { wrapper }
  )
  fireEvent.click(screen.getByRole('button', { name: 'Details' }))
  const dialog = await screen.findByRole('dialog', { name: 'Image details' })
  expect(within(dialog).getByText('Not charged')).toBeInTheDocument()
  view.rerender(
    <ImageResult
      {...props}
      job={{
        ...job,
        status: 'unknown',
        error: undefined,
        quota: undefined,
        assets: [],
      }}
    />
  )
  expect(within(dialog).queryByText('Not charged')).not.toBeInTheDocument()
  expect(
    within(dialog).getAllByText('Result unconfirmed').length
  ).toBeGreaterThan(0)
})

describe('Image complexity and markup capabilities', () => {
  const capableOptions: ImageOptions = {
    available: true,
    models: [
      {
        ...options.models[0],
        model: 'gpt-image-2.6',
        complexities: ['', 'low', 'medium', 'high'],
        markup: true,
      },
      options.models[0],
    ],
  }
  it('submits complexity and clears unsupported parameters when switching models', async () => {
    const create = vi
      .spyOn(imageAPI, 'createImageJob')
      .mockResolvedValue({ id: 'complexity-task' })
    render(
      <ImageForm
        options={capableOptions}
        reuse={null}
        reference={null}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    const complexityButton = await screen.findByRole('button', {
      name: 'Choose image complexity',
    })
    expect(complexityButton).toHaveTextContent('Auto')
    expect(complexityButton).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('group', { name: 'Image complexity' })
    ).not.toBeInTheDocument()
    fireEvent.click(complexityButton)
    expect(complexityButton).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Image complexity' })).getByRole(
        'button',
        { name: 'Low' }
      )
    )
    expect(complexityButton).toHaveTextContent('Low')
    expect(complexityButton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(complexityButton)
    const selectedComplexity = within(
      screen.getByRole('group', { name: 'Image complexity' })
    ).getByRole('button', { name: 'Low' })
    expect(selectedComplexity).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(selectedComplexity, { key: 'Escape' })
    await waitFor(() =>
      expect(complexityButton).toHaveAttribute('aria-expanded', 'false')
    )
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'A small house' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ complexity: 'low' }),
        expect.any(String),
        false,
        1
      )
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'gpt-image-2.6' }))
    fireEvent.click(await screen.findByRole('option', { name: 'gpt-image-1' }))
    expect(
      screen.queryByRole('button', { name: 'Choose image complexity' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          model: 'gpt-image-1',
          complexity: undefined,
        }),
        expect.any(String),
        false,
        1
      )
    )
  })
  it.each(['removed', 'reordered'])(
    'defers markup upload until generation and clears it when the first reference is %s',
    async (action) => {
      const context = {
        clearRect: vi.fn(),
        beginPath: vi.fn(),
        ellipse: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        drawImage: vi.fn(),
      }
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        context as unknown as CanvasRenderingContext2D
      )
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
        (callback) => callback(new Blob(['png'], { type: 'image/png' }))
      )
      vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) =>
        blob instanceof File ? `blob:${blob.name}` : 'blob:source'
      )
      const create = vi
        .spyOn(imageAPI, 'createImageJob')
        .mockResolvedValue({ id: 'marked-task' })
      const post = vi
        .spyOn(api, 'post')
        .mockImplementation(async (url, data) => {
          if (url === '/api/image-studio/references') {
            const file = (data as FormData).get('image') as File
            if (file.name === 'reference.png') {
              return { data: { success: true, data: { id: 'normalized' } } }
            }
            if (file.name === 'markup.png') {
              return { data: { success: true, data: { id: 'overlay' } } }
            }
            return {
              data: {
                success: true,
                data: { id: file.name.replace('.png', '') },
              },
            }
          }
          return { data: { success: true, data: { id: 'marked-task' } } }
        })
      const view = render(
        <ImageForm
          options={capableOptions}
          reuse={null}
          reference={{
            localId: 'first',
            name: 'Original',
            blob: new File(['first'], 'Original.png', { type: 'image/png' }),
          }}
          onCreated={vi.fn()}
        />,
        { wrapper }
      )
      if (action === 'reordered') {
        for (const name of ['Second', 'Third']) {
          view.rerender(
            <ImageForm
              options={capableOptions}
              reuse={null}
              reference={{
                localId: name,
                name,
                blob: new File([name], `${name}.png`, { type: 'image/png' }),
              }}
              onCreated={vi.fn()}
            />
          )
          await screen.findByRole('button', { name: `Image Preview: ${name}` })
        }
      }
      fireEvent.click(
        await screen.findByRole('button', { name: 'Mark areas to edit' })
      )
      const image = within(screen.getByRole('dialog')).getByRole('img', {
        name: 'Original',
      })
      Object.defineProperties(image, {
        naturalWidth: { value: 400 },
        naturalHeight: { value: 300 },
      })
      fireEvent.load(image)
      fireEvent.keyDown(
        screen.getByRole('img', { name: 'Image markup canvas' }),
        { key: ' ' }
      )
      fireEvent.click(screen.getByRole('button', { name: 'Apply markup' }))
      await screen.findByRole('button', { name: 'Edit markup' })
      // Applying markup does not upload anything until Generate.
      expect(post).not.toHaveBeenCalled()
      fireEvent.change(screen.getByLabelText('Image prompt'), {
        target: { value: 'Make the marked area blue' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
      await waitFor(() =>
        expect(create).toHaveBeenCalledWith(
          expect.objectContaining({
            markup_id: 'overlay',
            reference_ids:
              action === 'reordered'
                ? ['normalized', 'Second', 'Third']
                : ['normalized'],
          }),
          expect.any(String),
          false,
          1
        )
      )
      const uploadsAfterFirst = post.mock.calls.length
      if (action === 'reordered') {
        const third = screen.getByRole('button', {
          name: 'Image Preview: Third',
        })
        fireEvent.keyDown(third, { key: 'ArrowLeft' })
        fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
        await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
        // Reordering non-first images reuses all cached remote IDs (0 extra uploads).
        expect(post).toHaveBeenCalledTimes(uploadsAfterFirst)
        expect(create.mock.calls[1][0]).toMatchObject({
          markup_id: 'overlay',
          reference_ids: ['normalized', 'Third', 'Second'],
        })
        fireEvent.keyDown(third, { key: 'ArrowLeft' })
        fireEvent.click(
          screen.getByRole('button', { name: 'Mark areas to edit' })
        )
        expect(
          within(screen.getByRole('dialog')).getByRole('img', { name: 'Third' })
        ).toHaveAttribute('src', 'blob:Third.png')
        fireEvent.click(
          within(screen.getByRole('dialog')).getByRole('button', {
            name: 'Cancel',
          })
        )
      } else {
        fireEvent.click(
          screen.getByRole('button', {
            name: 'Remove reference image: Original',
          })
        )
      }
      fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
      await waitFor(() =>
        expect(create).toHaveBeenCalledTimes(action === 'reordered' ? 3 : 2)
      )
      const submitted = create.mock.calls.at(-1)?.[0]
      expect(submitted?.markup_id).toBeUndefined()
      expect(submitted?.reference_ids).toEqual(
        action === 'reordered' ? ['Third', 'Original', 'Second'] : undefined
      )
    }
  )

  it('reuses the cached normalized markup image on retry after overlay upload failure', async () => {
    const context = {
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      ellipse: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      drawImage: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback) => callback(new Blob(['png'], { type: 'image/png' }))
    )
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:source')
    vi.spyOn(toast, 'error').mockReturnValue('error')
    let overlayAttempts = 0
    const post = vi.spyOn(api, 'post').mockImplementation(async (url, data) => {
      if (url === '/api/image-studio/references') {
        const file = (data as FormData).get('image') as File
        if (file.name === 'reference.png') {
          return { data: { success: true, data: { id: 'normalized' } } }
        }
        if (file.name === 'markup.png') {
          if (overlayAttempts++ === 0) {
            throw new Error('Overlay upload failed')
          }
          return { data: { success: true, data: { id: 'overlay' } } }
        }
      }
      return { data: { success: true, data: { id: 'marked-task' } } }
    })
    const onCreated = vi.fn()
    render(
      <ImageForm
        options={capableOptions}
        reuse={null}
        reference={{
          localId: 'first',
          name: 'Original',
          blob: new File(['first'], 'Original.png', { type: 'image/png' }),
        }}
        onCreated={onCreated}
      />,
      { wrapper }
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark areas to edit' })
    )
    const image = within(screen.getByRole('dialog')).getByRole('img', {
      name: 'Original',
    })
    Object.defineProperties(image, {
      naturalWidth: { value: 400 },
      naturalHeight: { value: 300 },
    })
    fireEvent.load(image)
    fireEvent.keyDown(
      screen.getByRole('img', { name: 'Image markup canvas' }),
      { key: ' ' }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Apply markup' }))
    await screen.findByRole('button', { name: 'Edit markup' })
    fireEvent.change(screen.getByLabelText('Image prompt'), {
      target: { value: 'Make the marked area blue' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() =>
      expect(
        post.mock.calls.filter(
          ([url]) => url === '/api/image-studio/references'
        )
      ).toHaveLength(2)
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Generate image' })
      ).toBeEnabled()
    )
    expect(
      post.mock.calls.filter(([url]) => url === '/api/image-studio/jobs')
    ).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Generate image' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('marked-task'))
    const uploadedNames = post.mock.calls
      .filter(([url]) => url === '/api/image-studio/references')
      .map(([, data]) => ((data as FormData).get('image') as File).name)
    expect(uploadedNames).toEqual(['reference.png', 'markup.png', 'markup.png'])
    expect(post).toHaveBeenCalledWith(
      '/api/image-studio/jobs',
      expect.objectContaining({
        reference_ids: ['normalized'],
        markup_id: 'overlay',
      }),
      expect.any(Object)
    )
  })

  it('removes the markup editor when its first reference is removed', async () => {
    render(
      <ImageForm
        options={capableOptions}
        reuse={null}
        reference={{
          localId: 'first',
          name: 'Original',
          blob: new Blob(['source'], { type: 'image/png' }),
        }}
        onCreated={vi.fn()}
      />,
      { wrapper }
    )
    expect(
      await screen.findByRole('button', { name: 'Mark areas to edit' })
    ).toBeEnabled()
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove reference image: Original' })
    )
    expect(
      screen.queryByRole('button', { name: 'Mark areas to edit' })
    ).not.toBeInTheDocument()
  })
})
