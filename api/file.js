// Shows a payment screenshot to signed-in staff.
import { send } from '../lib/http.js';
import { requireSession } from '../lib/auth.js';
import { getFile } from '../lib/store.js';

export default async function handler(req, res) {
  try { requireSession(req); } catch { return send(res, 401, { error: 'Please sign in. 请登录。' }); }
  const id = new URL(req.url, 'http://localhost').searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return send(res, 400, { error: 'Bad id' });
  try {
    const f = await getFile(id);
    if (!f) return send(res, 404, { error: 'Not found' });
    res.setHeader('Content-Type', f.type);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.end(f.buf);
  } catch (e) { send(res, 500, { error: 'Could not load file' }); }
}
