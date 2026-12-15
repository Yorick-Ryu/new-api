import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss'
import { tanstackRouter } from '@tanstack/router-plugin/rspack'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ envMode }) => {
  const env = loadEnv({ mode: envMode, prefixes: ['VITE_'] })
  const serverUrl =
    process.env.VITE_REACT_APP_SERVER_URL ||
    env.rawPublicVars.VITE_REACT_APP_SERVER_URL ||
    'http://localhost:3000'

  const isProd = envMode === 'production'
  const devProxy = Object.fromEntries(
    (['/api', '/v1', '/mj', '/pg'] as const).map((key) => [
      key,
      { target: serverUrl, changeOrigin: true },
    ])
  ) as Record<string, { target: string; changeOrigin: boolean }>

  return {
    plugins: [pluginReact(), pluginTailwindcss({ optimize: false })],
    // Rsbuild 2: replaces deprecated `performance.chunkSplit` (RSPack 2 aligned)
    splitChunks: {
      preset: 'default',
      cacheGroups: {
        'vendor-react': {
          test: /node_modules[\\/](react|react-dom)[\\/]/,
          name: 'vendor-react',
          chunks: 'all',
          priority: 0,
          enforce: true,
        },
        'vendor-ui-primitives': {
          test: /node_modules[\\/](@base-ui|@radix-ui)[\\/]/,
          name: 'vendor-ui-primitives',
          chunks: 'all',
          priority: 0,
          enforce: true,
        },
        'vendor-tanstack': {
          test: /node_modules[\\/]@tanstack[\\/]/,
          name: 'vendor-tanstack',
          chunks: 'all',
          priority: 0,
          enforce: true,
        },
      },
    },
    source: {
      entry: {
        index: './src/main.tsx',
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    html: {
      template: './index.html',
      favicon: './src/assets/brand/beiapi.svg',
    },
    server: {
      host: '0.0.0.0',
      strictPort: false,
      proxy: devProxy,
    },
    output: {
      // Production optimizations
      minify: isProd,
      target: 'web',
      distPath: {
        root: 'dist',
      },
      // Rely on Rsbuild default legalComments ("linked" → per-chunk *.LICENSE.txt) in all modes.
      // Do not set "none" in production: that strips minifier-preserved third-party notices and
      // extracted license files, which some distributions require for open-source compliance.
    },
    performance: {
      // Remove console in production
      removeConsole: isProd ? ['log'] : false,
      buildCache: false,
    },
    tools: {
      rspack: {
        plugins: [
          {
            apply(compiler: import('@rspack/core').Compiler) {
              if (!isProd) return
              // Resolve content-hashed files from the bundler graph. Never parse
              // minified JavaScript or speculate on a route's data requests.
              compiler.hooks.afterEmit.tap('HomeRouteAssets', (compilation) => {
                const routes: Record<string, string[]> = {}
                for (const module of compilation.modules) {
                  const id = module.identifier().replaceAll('\\', '/')
                  const match =
                    /\/src\/routes\/(?:\(auth\)\/)?(sign-in|plans|pricing|rankings|about|_authenticated\/(?:campus-partner|route|dashboard\/\$section)|privacy-policy|user-agreement)(?:\/index)?\.tsx\?tsr-split=component/.exec(
                      id
                    )
                  if (!match) continue
                  const files = new Set<string>()
                  for (const chunk of compilation.chunkGraph.getModuleChunksIterable(
                    module
                  )) {
                    if (chunk.canBeInitial()) continue
                    for (const group of chunk.groupsIterable) {
                      for (const file of group.getFiles()) {
                        if (/^static\/.*\.(?:css|js)$/.test(file)) {
                          files.add(`/${file}`)
                        }
                      }
                    }
                  }
                  if (!files.size) continue
                  const name = match[1]
                    .replace('_authenticated/', '')
                    .split('/')[0]
                  routes[`/${name}`] = [...files]
                }
                // The dashboard needs both its authenticated parent layout
                // and the section component reached via the index redirect.
                if (!routes['/route'] || !routes['/dashboard']) {
                  throw new Error('Dashboard route assets missing')
                }
                routes['/dashboard'] = [
                  ...new Set([...routes['/route'], ...routes['/dashboard']]),
                ]
                delete routes['/route']

                writeFileSync(
                  path.join(compiler.outputPath, 'home-routes.json'),
                  JSON.stringify(routes)
                )
              })
            },
          },
          tanstackRouter({
            target: 'react',
            // Dev: avoid per-route async chunks (reduces white flash on navigation + faster HMR feedback).
            // Prod: keep route-based code splitting.
            autoCodeSplitting: isProd,
          }),
        ],
      },
    },
  }
})
