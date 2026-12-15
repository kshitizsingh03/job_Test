import { handleApiRequest } from '../server/httpHandler.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

function restoreVercelApiUrl(req) {
  const raw = String(req.url || '');
  const parsed = new URL(raw, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
    req.url = `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`;
    return;
  }

  if (!parsed.pathname.startsWith('/api/')) {
    req.url = `/api/${raw.replace(/^\/+/, '')}`;
  }
}

export default async function vercelApiHandler(req, res) {
  restoreVercelApiUrl(req);
  const handled = await handleApiRequest(req, res);
  if (!handled) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: `Unknown API route: ${req.url}` }));
  }
}
