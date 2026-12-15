// GET /api/health — shows whether the app's settings are in place. Reveals no secrets.
import { send } from '../lib/http.js';
import { listColl } from '../lib/store.js';
import { databaseUrl, blobToken, findEnv } from '../lib/env.js';
import { OUTLETS } from '../lib/outlets.js';

export default async function handler(req, res) {
  const out = {
    hqPin: !!(process.env.HQ_PIN || process.env.HQ),
    outletPins: OUTLETS.filter(o => process.env['PIN_' + o.toUpperCase().replace(/[^A-Z0-9]+/g, '_')]).length + ' of ' + OUTLETS.length,
    staffPin: !!(process.env.STAFF_PIN || process.env.STAFF),
    database: 'not connected',
    screenshots: blobToken() ? 'connected' : 'not connected',
  };
  if (process.env.DJ_MEMORY_STORE === '1' || databaseUrl()) {
    try { await listColl('config'); out.database = 'ok'; }
    catch (e) { out.database = 'error: ' + String(e && e.message || e).slice(0, 120); }
  }
  void findEnv;
  send(res, 200, out);
}
