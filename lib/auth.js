import crypto from 'node:crypto';
import { httpError } from './http.js';
import { OUTLETS } from './outlets.js';
import { databaseUrl } from './env.js';

const COOKIE = 'dj_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// Accept both the documented names and the short ones (HQ, STAFF).
const HQ_PIN = () => process.env.HQ_PIN || process.env.HQ || '';
const STAFF_PIN = () => process.env.STAFF_PIN || process.env.STAFF || '';

function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  // Fallback so the app works with only the PINs set. Changing HQ_PIN signs everyone out.
  const base = HQ_PIN() + '|' + (databaseUrl() || 'dingjian');
  return crypto.createHash('sha256').update(base).digest('hex');
}

function b64(buf) { return Buffer.from(buf).toString('base64url'); }

function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return body + '.' + mac;
}

function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const want = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  const a = Buffer.from(mac), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p.exp || p.exp < Date.now()) return null;
    return p;
  } catch { return null; }
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function secure(req) {
  return (req.headers['x-forwarded-proto'] || '').includes('https') || process.env.VERCEL === '1';
}

export function getSession(req) {
  return verify(cookies(req)[COOKIE]);
}

export function requireSession(req) {
  const s = getSession(req);
  if (!s) throw httpError(401, 'Please sign in. 请登录。');
  return s;
}

export function setSession(req, res, s) {
  const token = sign({ ...s, exp: Date.now() + MAX_AGE * 1000 });
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure(req) ? '; Secure' : ''}`);
}

export function clearSession(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req) ? '; Secure' : ''}`);
}

function same(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function outletPins() {
  let map = {};
  if (process.env.OUTLET_PINS) {
    try { map = JSON.parse(process.env.OUTLET_PINS); } catch { console.error('OUTLET_PINS is not valid JSON'); }
  }
  return map;
}

// who: 'HQ' or an outlet name
export function checkPin(who, pin) {
  if (!pin) return null;
  if (who === 'HQ') {
    if (!HQ_PIN()) throw httpError(500, 'HQ_PIN is not set in Vercel environment variables. 未设置总部密码。');
    return same(pin, HQ_PIN().trim()) ? { role: 'hq', outlet: '' } : null;
  }
  if (!OUTLETS.includes(who)) return null;
  // Per-outlet PIN: PIN_YISHUN, PIN_BUKIT_BATOK, ... (or OUTLET_PINS JSON)
  const envName = 'PIN_' + who.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const own = process.env[envName] || outletPins()[who];
  const want = String(own || STAFF_PIN()).trim();
  if (!want) throw httpError(500, 'No PIN is set for this outlet. 此门市未设置密码。');
  return same(pin, want) ? { role: 'outlet', outlet: who } : null;
}

export function publicMe(s) {
  return {
    role: s.role,
    outlet: s.outlet || '',
    name: s.name,
    id: `${s.role}:${s.outlet || ''}:${s.name}`,
  };
}
