
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api/urlhaus-feed': {
          target: 'https://urlhaus.abuse.ch',
          changeOrigin: true,
          rewrite: (path) => {
            const sub = path.replace(/^\/api\/urlhaus-feed\/?/, '')
            return sub ? `/${sub}` : '/downloads/csv_recent/'
          },
        },
        '/api/urlhaus-api': {
          target: 'https://urlhaus-api.abuse.ch',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/urlhaus-api/, ''),
          headers: env.URLHAUS_AUTH_KEY
            ? { 'Auth-Key': env.URLHAUS_AUTH_KEY }
            : {},
        },
        '/api/health': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true,
        },
        '/api/threat-lookup': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true,
        },
      },
    },
  }
})
