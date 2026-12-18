
/* global process */
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import threatFeedHandler from './api/urlhaus-feed.js';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'cybershield-threat-feed-proxy',
        configureServer(server) {
          server.middlewares.use('/api/urlhaus-feed', async (req, res) => {
            await threatFeedHandler(req, res);
          });
        },
      },
    ],

    server: {
      proxy: {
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
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.js',
      css: true,
      include: ['src/**/*.{test,spec}.{js,jsx}', 'tests/**/*.{test,spec}.{js,jsx}'],
    },
  };
});
