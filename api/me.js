import { send, fail } from '../lib/http.js';
import { requireSession, publicMe } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    send(res, 200, publicMe(requireSession(req)));
  } catch (e) { fail(res, e); }
}
