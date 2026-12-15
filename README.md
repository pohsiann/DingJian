# Ding Jian CNY 2027 orders 鼎尖新春预订

An order book for Ding Jian's Chinese New Year roast meat pre-orders. It covers orders for each outlet, kitchen preparation totals, payments with screenshots and HQ confirmation, and sales by outlet. Staff sign in with a PIN, so they don't need any other account.

| Page | Address | Who uses it |
|---|---|---|
| Order book | `/` | HQ and outlet staff (PIN sign-in) |
| Sign in | `/login.html` | Staff |
| Customer pre-order | `/order.html` | Customers (no sign-in, sends the order by WhatsApp) |

## Who can do what

| | HQ PIN | Outlet PIN |
|---|---|---|
| See orders | All outlets | Own outlet only |
| Take and edit orders | Any outlet | Own outlet only |
| Delete orders | Yes | No (set status to Cancelled) |
| Record payments and attach screenshots | Yes | Yes |
| Confirm a payment was received | Yes | No |
| Sales | All outlets | Own outlet only |
| Change menu and prices | Yes | No |

These rules are checked on the server, not just hidden on screen.

## Deploy on Vercel (about 15 minutes)

1. **Import the project.** In Vercel, go to **Add New → Project** and import `pohsiann/DingJian`. Leave Framework Preset as **Other** and the build settings empty, then deploy. The first deploy will load, but sign-in won't work until steps 2 and 3 are done.
2. **Add storage.** Open the project's **Storage** tab:
   - **Create Database → Neon (Postgres)**, free plan, region Singapore if offered, then connect it to this project. This adds `DATABASE_URL`. The app creates its table automatically on first use.
   - **Create → Blob**, choose **Public** access, then connect it to this project. This adds `BLOB_READ_WRITE_TOKEN`, used for payment screenshots.
3. **Set the PINs.** Go to **Settings → Environment Variables** and add:

   | Name | Example | Notes |
   |---|---|---|
   | `HQ_PIN` (or `HQ`) | `482913` | Required. HQ / back office PIN. Use 6 digits or more. |
   | `STAFF_PIN` (or `STAFF`) | `275604` | One PIN for every outlet that has no PIN of its own. |
   | `PIN_YISHUN`, `PIN_TUAS`, … | `110233` | Optional. A different PIN for one outlet; outlets without their own use `STAFF_PIN`. Names: `PIN_BUKIT_BATOK`, `PIN_YISHUN`, `PIN_COMPASSVALE`, `PIN_SERANGOON_NORTH`, `PIN_WOODLANDS`, `PIN_TUAS`, `PIN_BEDOK_RESERVOIR`, `PIN_BUKIT_PANJANG`. |
   | `SESSION_SECRET` | any long random text | Optional but recommended. Changing it signs everyone out. |

4. **Redeploy.** Go to **Deployments → ⋯ → Redeploy** so the new settings take effect.
5. Open your Vercel address, choose **HQ / Back office**, enter your name and the HQ PIN.

Staff stay signed in for 30 days on each device. To sign everyone out (for example after a staff member leaves), change the PINs and `SESSION_SECRET`, then redeploy.

## Day-to-day

- **New orders:** `+ New order`. Hotline orders taken by HQ still choose the collection outlet, so they get that outlet's number (for example `YS-004`).
- **Payments:** tap **Pay** on an order, record the amount and method, and attach the screenshot. It shows as *To check* until HQ taps **Confirm received** on the Payments tab.
- **Kitchen Preparation:** totals per day and outlet, plus the pickup schedule.
- **Sales:** sales, collected, confirmed and balance due per outlet. **Copy CSV** pastes into Excel or Google Sheets.
- **Customer page:** share `/order.html` with customers. It builds a WhatsApp message to 8028 8726 with their order. Its prices are written in `public/order.html`; update them there if the menu changes.

## Good to know

- Pages refresh every 5 seconds, so orders from other outlets appear without reloading.
- Payment screenshots are stored in Vercel Blob with long random addresses. Anyone who has a screenshot's exact address can open it, but the addresses aren't listed anywhere public.
- Outlet names appear in `lib/outlets.js`, `public/index.html` (`OUTLETS`), `public/login.html` and `public/order.html`. Keep them identical if you add or rename an outlet.
- Orders entered in the earlier Claude version of the order book are not copied here automatically.

## Run it on your computer

Requires Node.js 20 or newer.

```bash
npm run dev
```

Then open http://localhost:3000. The HQ PIN is `8888` and the outlet PIN is `1234`. Data is kept in memory and is lost when you stop it.

## Files

```
api/        server endpoints (sign-in, orders data, screenshot upload)
lib/        shared server code (sessions, permissions, database)
public/     the pages: index.html (order book), login.html, order.html (customers), app.js, logo.jpg
vercel.json Vercel settings
```
