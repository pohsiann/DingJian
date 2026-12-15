// Read and write the app's documents, with who-can-do-what enforced here on the server.
//   GET    /api/docs?coll=orders        list a collection
//   GET    /api/docs?path=config/menu   read one document
//   PUT    /api/docs?path=orders/abc    body {data}  create or replace
//   DELETE /api/docs?path=orders/abc
//
// HQ can read and write everything.
// Outlet staff only see and change orders collected at their own outlet,
// can see HQ's payment checks on those orders, and cannot delete orders, confirm payments or edit the menu.
import { send, fail, query, readJson, httpError } from '../lib/http.js';
import { requireSession } from '../lib/auth.js';
import { listColl, getDoc, putDoc, delDoc } from '../lib/store.js';

const COLLS = ['orders', 'checks', 'config'];
const PATH = /^(orders|checks|config)\/[A-Za-z0-9_-]{1,120}$/;
const idOf = path => path.split('/')[1];

async function ownOrderIds(outlet) {
  const rows = await listColl('orders');
  return new Set(rows.filter(r => r.data && r.data.outlet === outlet).map(r => idOf(r.path)));
}

async function canRead(s, path, data) {
  if (s.role === 'hq') return true;
  const coll = path.split('/')[0];
  if (coll === 'config') return true;
  if (coll === 'orders') return !!data && data.outlet === s.outlet;
  if (coll === 'checks') return !!data && (await ownOrderIds(s.outlet)).has(data.orderId);
  return false;
}

async function checkWrite(s, path, next) {
  if (s.role === 'hq') return;
  const coll = path.split('/')[0];
  if (coll === 'checks') throw httpError(403, 'Only HQ can confirm payments. 只有总部可以确认付款。');
  if (coll === 'config') throw httpError(403, 'Only HQ can change the menu. 只有总部可以更改菜单。');
  if (coll === 'orders') {
    const prev = await getDoc(path);
    if (prev && prev.outlet !== s.outlet) throw httpError(403, 'This order belongs to another outlet. 此订单属于其他门市。');
    if (next && next.outlet !== s.outlet) throw httpError(403, `You can only save orders collected at ${s.outlet}. 您只能保存本门市的订单。`);
    return;
  }
  throw httpError(403, 'Not allowed. 不允许。');
}

export default async function handler(req, res) {
  try {
    const s = requireSession(req);
    const q = query(req);

    if (req.method === 'GET' && q.coll) {
      if (!COLLS.includes(q.coll)) throw httpError(400, 'Unknown collection');
      let rows = await listColl(q.coll);
      if (s.role !== 'hq') {
        if (q.coll === 'orders') rows = rows.filter(r => r.data && r.data.outlet === s.outlet);
        if (q.coll === 'checks') {
          const own = await ownOrderIds(s.outlet);
          rows = rows.filter(r => r.data && own.has(r.data.orderId));
        }
      }
      rows.sort((a, b) => (a.path < b.path ? -1 : 1));
      return send(res, 200, { docs: rows.map(r => ({ id: idOf(r.path), data: r.data })) });
    }

    const path = String(q.path || '');
    if (!PATH.test(path)) throw httpError(400, 'Bad document path');

    if (req.method === 'GET') {
      const data = await getDoc(path);
      if (!data || !(await canRead(s, path, data))) return send(res, 200, { id: idOf(path), exists: false });
      return send(res, 200, { id: idOf(path), exists: true, data });
    }

    if (req.method === 'PUT') {
      const body = await readJson(req);
      const data = body && body.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'Missing data');
      if (JSON.stringify(data).length > 500000) throw httpError(413, 'Too much data');
      await checkWrite(s, path, data);
      await putDoc(path, data);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'DELETE') {
      if (s.role !== 'hq' && path.startsWith('orders/')) throw httpError(403, 'Only HQ can delete orders. Set the status to Cancelled instead. 只有总部可以删除订单，请把状态改为「已取消」。');
      await checkWrite(s, path, null);
      await delDoc(path);
      return send(res, 200, { ok: true });
    }

    throw httpError(405, 'Method not allowed');
  } catch (e) { fail(res, e); }
}
