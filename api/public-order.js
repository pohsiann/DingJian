// POST /api/public-order — a customer submits an order from the online form. No sign-in needed.
// Prices come from the server's menu, never from the form. The order lands in the main app as
// status "New", taken via "Online"; a payment with a screenshot lands as "To check" for HQ.
import crypto from 'node:crypto';
import { send, fail, readJson, onlyMethods, httpError } from '../lib/http.js';
import { listColl, putDoc, putFile } from '../lib/store.js';
import { currentMenu, SLOTS, OUTLET_INFO, isBird, sgToday } from '../lib/catalog.js';

const IMG = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/heic': 1, 'image/heif': 1 };
const hits = globalThis.__djHits || (globalThis.__djHits = new Map());

function rateLimit(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || 'x';
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 15) throw httpError(429, 'Too many orders from this device. Please call 8028 8726. 提交次数太多，请致电 8028 8726。');
  list.push(now); hits.set(ip, list);
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const round2 = n => Math.round(n * 100) / 100;

const FIRST_NO = 801; // first order number at every outlet

export default async function handler(req, res) {
  try {
    onlyMethods(req, ['POST']);
    const b = await readJson(req, 4.4 * 1024 * 1024);
    if (b.website) return send(res, 200, { ok: true, no: '' }); // spam trap
    rateLimit(req);

    const outlet = clean(b.outlet, 40);
    if (!OUTLET_INFO[outlet]) throw httpError(400, 'Please choose a collection outlet. 请选择领取地点。');
    const name = clean(b.name, 60);
    if (!name) throw httpError(400, 'Please enter your name. 请填写姓名。');
    const phone = clean(b.phone, 20);
    if (phone.replace(/\D/g, '').length < 8) throw httpError(400, 'Please enter your mobile number. 请填写手机号码。');
    const date = clean(b.date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < sgToday() || date > sgToday(150)) throw httpError(400, 'Please choose a valid pickup date. 请选择正确的领取日期。');
    const slot = clean(b.slot, 20);
    if (!SLOTS.includes(slot)) throw httpError(400, 'Please choose a pickup time. 请选择领取时间。');
    const notes = clean(b.notes, 300);

    const menu = await currentMenu();
    const items = [];
    for (const it of Array.isArray(b.items) ? b.items.slice(0, 30) : []) {
      const m = menu.find(x => x.id === it.id);
      const qty = Math.floor(+it.qty || 0);
      if (!m || qty < 1) continue;
      if (qty > 50) throw httpError(400, 'For more than 50 of one item, please call 8028 8726. 大量订购请致电。');
      const line = { id: m.id, name: m.name, unit: m.unit || '', price: +m.price || 0, group: m.group || m.name, amt: +m.amt || 1, gunit: m.gunit || '', qty };
      if (isBird(m)) {
        if (it.cut) line.cut = 'Cut 斩件';
        if (it.head) line.head = true;
        if (it.limbs) line.limbs = true;
      }
      items.push(line);
    }
    if (!items.length) throw httpError(400, 'Please choose at least one item. 请至少选择一项食品。');
    const total = round2(items.reduce((a, i) => a + i.price * i.qty, 0));

    // Optional payment with screenshot
    const payments = [];
    if (b.payment && (b.payment.amount || b.payment.screenshot)) {
      const amount = round2(+b.payment.amount || 0);
      const shot = b.payment.screenshot || {};
      if (!(amount > 0)) throw httpError(400, 'Please enter the amount you paid. 请填写付款金额。');
      if (amount > total + 0.001) throw httpError(400, 'The amount paid is more than the order total. 付款金额超过订单总额。');
      const proofs = [];
      if (shot.data) { // screenshot is optional
        if (!IMG[shot.type] || typeof shot.data !== 'string') throw httpError(400, 'Please attach a photo or screenshot. 请上传图片。');
        const buf = Buffer.from(shot.data, 'base64');
        if (!buf.length || buf.length > 3 * 1024 * 1024) throw httpError(413, 'Screenshot is too large. 截图太大。');
        const fid = crypto.randomUUID();
        await putFile(fid, shot.type, buf);
        proofs.push({ id: fid, url: `/api/file?id=${fid}`, type: shot.type, at: Date.now(), by: 'customer' });
      }
      payments.push({
        id: crypto.randomUUID().slice(0, 12), amount, method: 'PayNow', date: sgToday(), at: Date.now(),
        proofs, byCustomer: true,
      });
    }

    // Next running number for this outlet. Numbers start at 801 (Tiffany, Dec 2026).
    const rows = await listColl('orders');
    const no = rows.filter(r => r.data && r.data.outlet === outlet).reduce((m, r) => Math.max(m, +r.data.no || 0), FIRST_NO - 1) + 1;
    const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const order = {
      id, no, name, phone, date, slot, outlet, status: 'New',
      paid: round2(payments.reduce((a, p) => a + p.amount, 0)), payments, notes, items,
      created: Date.now(), updated: Date.now(), ordered: sgToday(),
      via: 'Online', takenBy: 'Customer 顾客', createdBy: 'online',
    };
    await putDoc('orders/' + id, order);

    const code = { 'Bukit Batok': 'BB', Yishun: 'YS', Compassvale: 'CV', 'Serangoon North': 'SN', Woodlands: 'WL', Tuas: 'TS', 'Bedok Reservoir': 'BR', 'Bukit Panjang': 'BP', 'MediaCorp Campus': 'MC' }[outlet];
    send(res, 200, { ok: true, no: code + '-' + String(no).padStart(3, '0'), total, paid: order.paid, outlet, address: OUTLET_INFO[outlet], date, slot, items: items.map(i => ({ name: i.name, unit: i.unit, qty: i.qty, price: i.price, cut: !!i.cut, head: !!i.head, limbs: !!i.limbs })) });
  } catch (e) { fail(res, e); }
}
