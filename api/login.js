import { send, fail, readJson, onlyMethods, httpError } from '../lib/http.js';
import { checkPin, setSession, publicMe } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    onlyMethods(req, ['POST']);
    const { who, pin, name } = await readJson(req);
    const nm = String(name || '').trim().slice(0, 40);
    if (!nm) throw httpError(400, 'Enter your name. 请填写名字。');
    const ok = checkPin(String(who || ''), String(pin || '').trim());
    if (!ok) {
      await new Promise(r => setTimeout(r, 800)); // slow down guessing
      throw httpError(401, 'Wrong PIN. Please try again. 密码错误，请重试。');
    }
    const s = { ...ok, name: nm };
    setSession(req, res, s);
    send(res, 200, publicMe(s));
  } catch (e) { fail(res, e); }
}
