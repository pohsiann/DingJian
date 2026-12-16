// GET /api/report — read-only daily performance summary for automated reports.
// Needs the secret REPORT_KEY (header x-report-key or ?key=). Totals only: no customer names or phone numbers.
import crypto from 'node:crypto';
import { send, fail, query, httpError } from '../lib/http.js';
import { listColl } from '../lib/store.js';
import { sgToday, titleCase } from '../lib/catalog.js';
import { OUTLETS } from '../lib/outlets.js';

const r2 = n => Math.round(n * 100) / 100;
const total = o => (o.items || []).reduce((a, i) => a + (+i.price || 0) * (+i.qty || 0), 0);
const pays = o => Array.isArray(o.payments) ? o.payments : ((+o.paid || 0) > 0 ? [{ id: 'legacy', amount: +o.paid }] : []);
const orderedDay = o => o.ordered || (o.created ? new Date(o.created + 8 * 3600e3).toISOString().slice(0, 10) : '');

function keyOk(req) {
  const want = process.env.REPORT_KEY;
  if (!want) throw httpError(503, 'REPORT_KEY is not set.');
  const got = String(req.headers['x-report-key'] || query(req).key || '');
  const a = crypto.createHash('sha256').update(got).digest(), b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  try {
    if (!keyOk(req)) { await new Promise(r => setTimeout(r, 500)); throw httpError(401, 'Bad key'); }
    const today = sgToday(), yesterday = sgToday(-1);
    const all = (await listColl('orders')).map(r => r.data).filter(Boolean);
    const checks = {};
    (await listColl('checks')).forEach(r => { if (r.data && r.data.key) checks[r.data.key] = r.data.state; });
    const active = all.filter(o => o.status !== 'Cancelled' && !o.sample);

    const blank = () => ({ orders: 0, sales: 0, collected: 0, confirmed: 0, newToday: 0, newTodayValue: 0, newYesterday: 0, newYesterdayValue: 0, onlineYesterday: 0, paidYesterday: 0, online: 0 });
    const by = Object.fromEntries(OUTLETS.map(n => [n, blank()]));
    const tot = blank();
    let toCheck = 0, toCheckAmt = 0, notReceived = 0;
    const via = {}, status = {};
    for (const o of active) {
      const t = total(o), ps = pays(o);
      const paid = Math.min(ps.reduce((a, p) => a + (+p.amount || 0), 0), t);
      let conf = 0;
      for (const p of ps) {
        const st = checks[o.id + '__' + p.id];
        if (st === 'ok') conf += +p.amount || 0;
        else if (st === 'missing') notReceived++;
        else { toCheck++; toCheckAmt += +p.amount || 0; }
      }
      for (const x of [by[o.outlet] || (by[o.outlet || 'No outlet'] = blank()), tot]) {
        x.orders++; x.sales += t; x.collected += paid; x.confirmed += Math.min(conf, paid);
        if (orderedDay(o) === today) { x.newToday++; x.newTodayValue += t; }
        if (orderedDay(o) === yesterday) { x.newYesterday++; x.newYesterdayValue += t; if (o.via === 'Online') x.onlineYesterday++; }
        x.paidYesterday += ps.filter(p => p.date === yesterday).reduce((a, p) => a + (+p.amount || 0), 0);
        if (o.via === 'Online') x.online++;
      }
      via[o.via || 'Not recorded'] = (via[o.via || 'Not recorded'] || 0) + 1;
      status[o.status || 'New'] = (status[o.status || 'New'] || 0) + 1;
    }
    const fix = x => ({ ...x, sales: r2(x.sales), collected: r2(x.collected), confirmed: r2(x.confirmed), balanceDue: r2(x.sales - x.collected), newTodayValue: r2(x.newTodayValue), newYesterdayValue: r2(x.newYesterdayValue), paidYesterday: r2(x.paidYesterday) });

    // Item quantities (pcs/kg/pigs) for a set of orders, grouped by item
    const tally = os => {
      const g = {};
      os.forEach(o => (o.items || []).forEach(i => {
        const k = titleCase(i.group || i.name); g[k] = g[k] || { qty: 0, unit: i.gunit || '' }; g[k].qty += (+i.amt || 1) * (+i.qty || 0);
      }));
      return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { qty: r2(v.qty), unit: v.unit }]));
    };

    // Prep for the next pickup days that have orders
    const days = [...new Set(active.map(o => o.date).filter(d => d && d >= today))].sort().slice(0, 4);
    const prep = days.map(d => {
      const os = active.filter(o => o.date === d);
      return { date: d, orders: os.length, items: tally(os) };
    });

    const pickups = d => active.filter(o => o.date === d).length;
    send(res, 200, {
      pickupsToday: pickups(today), pickupsTomorrow: pickups(sgToday(1)),
      generatedAt: new Date().toISOString(), today, yesterday,
      totals: { ...fix(tot), items: tally(active) },
      byOutlet: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { ...fix(v), items: tally(active.filter(o => (o.outlet || 'No outlet') === k)) }])),
      payments: { toCheck, toCheckAmount: r2(toCheckAmt), notReceived },
      orderSources: via, statuses: status,
      cancelled: all.filter(o => o.status === 'Cancelled').length,
      upcomingPrep: prep,
    });
  } catch (e) { fail(res, e); }
}
