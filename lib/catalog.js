// Menu, time slots and outlet details used by the customer order form.
// The menu saved by HQ in the app (Menu & outlets tab) always takes priority over DEFAULT_MENU.
import { getDoc } from './store.js';

export const DEFAULT_MENU = [
  { id: 'd1', name: 'Dang Gui Duck 当归鸭', unit: 'whole', price: 55, group: 'Dang Gui Duck', amt: 1, gunit: 'pcs' },
  { id: 'd2', name: 'Dang Gui Duck 当归鸭', unit: 'half', price: 30, group: 'Dang Gui Duck', amt: 0.5, gunit: 'pcs' },
  { id: 'c1', name: 'Roasted Chicken 烧鸡', unit: 'whole', price: 32, group: 'Roasted Chicken', amt: 1, gunit: 'pcs' },
  { id: 'p2', name: 'Roast Pork 烧肉', unit: '1kg', price: 60, group: 'Roast Pork', amt: 1, gunit: 'kg' },
  { id: 'p1', name: 'Roast Pork 烧肉', unit: '500g', price: 32, group: 'Roast Pork', amt: 0.5, gunit: 'kg' },
  { id: 's2', name: 'Char Siew 叉烧', unit: '1kg', price: 60, group: 'Char Siew', amt: 1, gunit: 'kg' },
  { id: 's1', name: 'Char Siew 叉烧', unit: '500g', price: 32, group: 'Char Siew', amt: 0.5, gunit: 'kg' },
  { id: 'sp', name: 'Suckling Pig 乳猪', unit: 'whole', price: 228, group: 'Suckling Pig', amt: 1, gunit: 'pigs' },
];

export const SLOTS = ['7–9am', '9–11am', '11am–1pm', '1–3pm', '3–5pm', '5–7pm', '7–9pm'];

export const OUTLET_INFO = {
  'Bukit Batok': 'Blk 440 Bukit Batok West Ave 8, #01-01, S650440',
  'Yishun': 'Blk 317 Yishun Ave 9, #01-01, S760317',
  'Compassvale': '275D Compassvale Link, #01-01, S544275',
  'Serangoon North': '147 Serangoon North Ave 1, #01-419, S550147',
  'Woodlands': '304 Woodlands Street 31, #01-125, S730304',
  'Tuas': '21 Tuas Ave 13, S638988',
  'Bedok Reservoir': '740 Bedok Reservoir Road, #01-3143, S470740',
  'Bukit Panjang': '101 Bukit Panjang Road, #01-04, Senja-Cashew Community Club, S679910',
  'MediaCorp Campus': '1 Stars Avenue, #04-01, Mediacorp Campus, S138507',
};

// Item names in Title Case (Dang Gui Duck), also for menus and orders saved before this rule.
export const titleCase = v => String(v ?? '').replace(/(^|[\s(\/-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

export const isBird = i => /duck|chicken/i.test((i.group || '') + ' ' + (i.name || ''));

export async function currentMenu() {
  try {
    const d = await getDoc('config/menu');
    if (d && Array.isArray(d.items) && d.items.length) return d.items.map(m => ({ ...m, name: titleCase(m.name), group: titleCase(m.group || m.name) }));
  } catch (e) { /* fall back */ }
  return DEFAULT_MENU;
}

// Today's date in Singapore as YYYY-MM-DD.
export function sgToday(offsetDays = 0) {
  const t = new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 86400000);
  return t.toISOString().slice(0, 10);
}
