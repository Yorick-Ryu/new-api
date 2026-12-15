import path from 'node:path'

import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss'

// Compile independently so an admin-only import cannot promote a dependency
// into a shared initial chunk on the public homepage.
export default defineConfig({
  plugins: [pluginReact(), pluginTailwindcss({ optimize: false })],
  source: { entry: { home: './src/features/home/entry.tsx' } },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  html: { template: './index.html', favicon: './src/assets/brand/beiapi.svg' },
  output: { cleanDistPath: false, dataUriLimit: 0 },
  performance: { buildCache: false },
})
