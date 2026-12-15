// Serves files uploaded while running locally with DJ_MEMORY_STORE=1. Not used on Vercel.
import { send } from '../lib/http.js';
import { requireSession } from '../lib/auth.js';

export default async function handler(req, res) {
  try { requireSession(req); } catch { return send(res, 401, { error: 'Please sign in.' }); }
  const id = new URL(req.url, 'http://localhost').searchParams.get('id');
  const f = (globalThis.__djFiles || new Map()).get(id);
  if (!f) return send(res, 404, { error: 'Not found' });
  res.setHeader('Content-Type', f.type);
  res.end(f.buf);
}
