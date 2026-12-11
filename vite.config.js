import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleApiRequest } from './server/httpHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Mounts the backend /api/resume/* routes directly inside Vite dev server
 * so `npm run dev` handles API calls securely on the Node server side
 * without exposing .env secrets to the browser.
 */
function resumeApiMiddlewarePlugin() {
  return {
    name: 'jobready-resume-api',
    configureServer(server) {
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
