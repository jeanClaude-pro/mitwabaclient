import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { checkDeployConfig } from './deploy-config.ts'

export default defineConfig(({ mode, command }) => {
  const release = command === 'build' ? checkDeployConfig(new URL('netlify.toml', import.meta.url)) : 'dev'
  if (process.env.VITE_API_URL) console.warn('VITE_API_URL is ignored: the API address is defined once, in netlify.toml. Remove this variable.')
  const { API_PROXY } = loadEnv(mode, process.cwd(), 'API_PROXY')
  const proxy = { '/api': { target: API_PROXY ?? 'http://localhost:4000', changeOrigin: false } }

  return {
    plugins: [
      react(),
      { name: 'mitwaba-release', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'release', content: release }, injectTo: 'head' as const }] },
      tailwindcss(),
      VitePWA({
        registerType: 'prompt', // the user decides when to reload, never in the middle of an operation
        includeAssets: ['logo.svg', 'theme.js', 'icons/apple-touch-icon.png'],
        manifest: {
          id: '/', name: 'MITWABA — Gestion de stock', short_name: 'MITWABA', description: 'Gestion de stock simple et fiable', lang: 'fr', start_url: '/', scope: '/', display: 'standalone', theme_color: '#153D35', background_color: '#F5F3EB',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallback: '/index.html', navigateFallbackDenylist: [/^\/api\//], importScripts: ['/push-sw.js'], cleanupOutdatedCaches: true,
          // Only immutable product photos are cached at runtime. API data and authentication never go through the service worker cache.
          runtimeCaching: [{ urlPattern: /\/api\/v1\/images\//, handler: 'CacheFirst', options: { cacheName: 'mitwaba-images', expiration: { maxEntries: 300, maxAgeSeconds: 2_592_000 }, cacheableResponse: { statuses: [200] } } }],
        },
      }),
    ],
    server: { proxy },
    preview: { proxy },
  }
})
