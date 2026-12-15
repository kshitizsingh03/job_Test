import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { ensureBootstrapReady, handleApiRequest, validateRequiredEnv } from './server/httpHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Mounts the backend /api/* routes directly inside Vite dev server
 * so `npm run dev` handles API calls securely on the Node server side
 * without exposing .env secrets to the browser.
 */
function resumeApiMiddlewarePlugin() {
  return {
    name: 'jobready-resume-api',
    configureServer(server) {
      validateRequiredEnv();
      ensureBootstrapReady().catch((err) => {
        console.error('[Startup] Postgres bootstrap failed:', err?.message || err);
      });
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.startsWith('/api/')) {
          const handled = await handleApiRequest(req, res);
          if (handled) return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), resumeApiMiddlewarePlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
