# Boutique Store API

Single-shop e-commerce API built with Express, TypeScript, and MongoDB. Prices are integer Kenyan shillings (`priceKes`); payment totals are calculated by the API and never accepted from the browser.

## Requirements and setup

- Node.js 20.11 or newer
- MongoDB configured as a replica set (MongoDB Atlas works)
- Safaricom Daraja credentials for M-Pesa checkout; optional during development

```powershell
cd backend
npm install
Copy-Item .env.example .env
# Set MONGODB_URI in .env if MongoDB is not using the local default.
npm run admin
# Choose "Generate initial registration code", then enter it in the admin registration form
npm run dev
```

The first admin must register with the one-time code issued by `npm run admin`, or be created directly from that CLI. The code expires after 30 minutes and is stored only as a hash. The web registration page should first call `GET /api/admin/auth/registration-status`; show the registration form only when `registrationAvailable` is `true`, otherwise show login only. Submit the code, email, and a password of at least 6 characters as JSON to `POST /api/admin/auth/register`:

```json
{
  "email": "owner@example.com",
  "password": "a-unique-password",
  "registrationCode": "the-code-shown-by-the-cli"
}
```

That first successful registration permanently closes public registration. Deleting all admins does not reopen it; create another admin through the CLI.

If you ran an earlier version that seeded an admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`, that account is preserved and public registration is automatically locked on startup.

MongoDB transactions are used for inventory deduction, order creation, cancellation, and payment callbacks. A standalone local MongoDB server will reject checkout transactions; use a replica-set-enabled local instance or Atlas. The pending-payment expiry worker runs in this API process once per minute. Run one API instance unless that worker is moved to a singleton job.

## Commands

```powershell
npm run dev
npm run build
npm run check
npm test
npm run admin
npm start
```

Copy the compiled build and production dependencies to the deployment environment, set its environment variables, then run `npm start`. Do not commit `.env` or production credentials.

`npm run build` runs the strict TypeScript compiler and writes JavaScript to `dist/`; a successful build exits with code `0`, while type errors fail the command. `npm run check` runs both the build and unit tests. The tests cover catalog CSV/JSON normalization, Kenyan phone normalization, and delivery/pickup price calculation.

The backend loads `backend/.env` regardless of the shell's current directory. It listens on port `5000` locally; Render supplies its own `PORT` at runtime. Set `FRONTEND_ORIGINS` to a comma-separated list containing the local storefront/admin origins and the exact origins of any hosted frontends, including `https://bulls-empire.pxxl.click`. The hosted admin origin (`https://bulls-admin.pxxl.click`) is always allowed, even if `FRONTEND_ORIGINS` is overridden. In development, `npm run dev` creates a cryptographically random 256-bit JWT secret on first startup and saves it in the ignored `backend/.jwt-secret` file. Later runs reuse that file, so existing login tokens remain verifiable across restarts. The admin CLI does not require the JWT secret. In production, set `JWT_SECRET` through the deployment environment or `.env`; production never auto-generates it.

`GET /health` is a runtime diagnostic, not a substitute for the build check. It reports service version, environment, uptime, and MongoDB connection state. It returns HTTP `200` when MongoDB is connected and `503` otherwise. For example:

```json
{
  "status": "ok",
  "service": "boutique-store-api",
  "version": "1.0.0",
  "environment": "development",
  "uptimeSeconds": 45,
  "database": { "status": "connected", "readyState": 1 }
}
```

## Configuration

See [.env.example](./.env.example). `FRONTEND_ORIGINS` is a comma-separated CORS allowlist. Store details are seeded from `STORE_*` on first run; admins can subsequently change the public store profile through the admin API.

For M-Pesa, configure Daraja consumer key/secret, shortcode, passkey, a random `MPESA_CALLBACK_TOKEN`, transaction type, and a publicly reachable callback URL containing that token, for example `https://your-domain.example/api/payments/mpesa/callback?token=YOUR_RANDOM_TOKEN`. Start with `MPESA_ENVIRONMENT=sandbox`; switch to production only after Safaricom production credentials and callback registration are ready. If credentials are absent, the API reports M-Pesa as unavailable and rejects M-Pesa checkout; pay-on-delivery and WhatsApp remain available.

## API

All responses are JSON. Validation errors use `400` with field details; business conflicts use `409`; unexpected server failures do not expose stack traces. `GET /health` reports API/database readiness.

### Public storefront

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/storefront` | Shop details, delivery/pickup settings, and available payment options |
| GET | `/api/admin/auth/registration-status` | Whether the one-time registration form should be shown |
| POST | `/api/admin/auth/register` | Register the first admin using the one-time code |
| GET | `/api/products` | Active products; supports `page`, `limit`, `category`, `search`, `featured`, and `sort` |
| GET | `/api/products/categories` | Categories with active products |
| GET | `/api/products/:slug` | One active product |
| POST | `/api/orders` | Create a checkout order from product IDs and quantities |
| GET | `/api/orders/:orderNumber` | Track an order with `x-order-access-token` header |
| POST | `/api/orders/:orderNumber/payments/mpesa` | Request one M-Pesa STK prompt; requires the order access token |
| POST | `/api/orders/whatsapp` | Build a WhatsApp order link from active, in-stock products |
| POST | `/api/payments/mpesa/callback?token=...` | Daraja callback endpoint; token must match `MPESA_CALLBACK_TOKEN` |

Example checkout:

```json
{
  "customer": { "name": "Customer Name", "email": "customer@example.com", "phone": "0712345678" },
  "fulfillment": { "method": "delivery", "address": "Town, street, building" },
  "items": [{ "productId": "64f000000000000000000001", "quantity": 2 }],
  "paymentMethod": "mpesa"
}
```

The response contains the order summary and a one-time `orderAccessToken`. Keep that token on the client to track the order and start M-Pesa payment; it is stored only as a hash by the API. Payment orders reserve inventory for 15 minutes. Failed/expired payments and valid cancellations restore stock. M-Pesa is confirmed only when the callback checkout IDs and paid amount match the order. Late or mismatched callbacks are retained for admin review rather than automatically fulfilling an order.

WhatsApp checkout does not reserve stock or collect payment. It generates an encoded `wa.me` link with the current item prices; the owner confirms the order and availability in chat.

### Owner/admin

All admin accounts have equal access; this is a single-shop app, not an owner/staff role system. Send `Authorization: Bearer <accessToken>` to protected admin routes. Login tokens expire after 8 hours; changing credentials increments the token version and invalidates previous sessions.

### Admin CLI

Run `npm run admin` from the `backend` directory. The interactive manager can list, create, and delete admin accounts, or generate/reset the first-registration code. Password input is hidden. Admin creation invalidates any pending registration code and keeps public registration closed. The code is displayed once; only its hash is stored in MongoDB.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/admin/auth/login` | Admin login |
| GET | `/api/admin/auth/me` | Current admin |
| POST | `/api/admin/auth/credentials` | Verify current password and change password/email |
| GET | `/api/admin/dashboard?range=7` | Product, stock, order, paid-sales, sales-trend, and best-seller metrics; `range` supports 7, 30, or 90 days |
| GET/POST | `/api/admin/products` | List or create products |
| PATCH/DELETE | `/api/admin/products/:id` | Update or archive a product (delete is soft/archive) |
| GET | `/api/admin/inventory` | Paginated active inventory; filter with `stock=all\|low\|out`, `threshold`, and `search` |
| PATCH | `/api/admin/inventory/:id` | Apply an atomic signed stock adjustment with `{"adjustment": 4}` |
| GET | `/api/admin/customers` | Paginated customer directory grouped by phone; supports name, email, or phone search |
| GET | `/api/admin/customers/:phone/orders` | Paginated order history for a customer |
| POST | `/api/admin/catalog/preview` | Validate a CSV/JSON catalog file without changing products |
| POST | `/api/admin/catalog/import` | Import reviewed product rows as drafts; existing SKUs/slugs are skipped |
| GET | `/api/admin/orders` | List/filter orders |
| GET | `/api/admin/orders/:id` | View customer/order details |
| PATCH | `/api/admin/orders/:id` | Update order or payment status |
| GET/PATCH | `/api/admin/storefront` | Read or edit public shop details, delivery/pickup settings, branding, and site content |
| POST | `/api/media` | Upload a validated site image to MongoDB GridFS (admin token required) |
| GET | `/api/media/:id` | Serve an uploaded public site image |

Order updates follow guarded transitions. Marking an order cancelled restores its inventory; cancelling an already-paid order does not issue a refund, and the API flags it for owner follow-up. The owner must process any refund with the payment provider and then mark the order payment as `refunded`.

Product images can use HTTPS URLs. Site branding images can use HTTPS URLs or be uploaded from the admin panel as PNG, JPEG, or WebP files up to 5 MB. Uploaded files are verified and stored in MongoDB GridFS, then served publicly from `/api/media/:id`; MongoDB backups therefore include the site's uploaded media.

The admin panel manages the storefront name and logo, brand colors and tagline, hero/story/footer and informational-page images, homepage section copy, footer copy, and editable content for the About, FAQ, Delivery & returns, Privacy, Terms, Contact, and Categories pages. Core product, cart, checkout, and order flows retain their purpose-built behavior.

Catalog import accepts uploaded CSV or JSON text through the admin API (`Content-Type: text/plain`, `X-Catalog-Format: csv` or `json`). Files are limited to 2 MB and 500 products per import. Common product columns such as `title`/`name`, `product_type`/`category`, `price`, `availability`/`quantity`, `image_link`, and `sku` are normalized. Prices must already be in KES. Imports are previewed first, saved as drafts, and do not fetch remote URLs or publish products. Direct social-platform/API integrations require a provider-specific adapter and credentials; the generic importer can use product catalog exports.

## Security and operations

- Multiple equal-access admin accounts; no staff roles.
- First registration requires a CLI-generated, one-use code and locks permanently after success.
- Passwords use bcrypt; admin routes require expiring signed tokens.
- Login and checkout endpoints are rate-limited; request bodies are schema-validated and size-limited.
- Orders snapshot names and prices, validate stock, and decrement inventory in a MongoDB transaction.
- M-Pesa credentials are read from environment variables, never returned by API endpoints, and provider error bodies are not sent to clients.
- Use HTTPS in production, keep secrets out of source control, and back up the MongoDB database.
