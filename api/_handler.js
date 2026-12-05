import { handleApiRequest } from '../server/httpHandler.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function vercelApiHandler(req, res) {
  if (!req.url?.startsWith('/api/')) {
    req.url = `/api/${String(req.url || '').replace(/^\/+/, '')}`;
  }
  const handled = await handleApiRequest(req, res);
  if (!handled) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: `Unknown API route: ${req.url}` }));
  }
}
