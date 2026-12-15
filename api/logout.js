import { send, fail, onlyMethods } from '../lib/http.js';
import { clearSession } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    onlyMethods(req, ['POST']);
    clearSession(req, res);
    send(res, 200, { ok: true });
  } catch (e) { fail(res, e); }
}
