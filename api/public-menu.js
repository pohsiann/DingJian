// GET /api/public-menu — menu, outlets and pickup times for the customer order form. No sign-in needed.
import { send, fail } from '../lib/http.js';
import { currentMenu, SLOTS, OUTLET_INFO, isBird, sgToday } from '../lib/catalog.js';

export default async function handler(req, res) {
  try {
    const menu = await currentMenu();
    send(res, 200, {
      items: menu.map(m => ({ id: m.id, name: m.name, unit: m.unit || '', price: +m.price || 0, options: isBird(m) })),
      outlets: Object.entries(OUTLET_INFO).map(([name, address]) => ({ name, address })),
      slots: SLOTS,
      today: sgToday(),
      paynow: process.env.PAYNOW_INFO || '',
    });
  } catch (e) { fail(res, e); }
}
