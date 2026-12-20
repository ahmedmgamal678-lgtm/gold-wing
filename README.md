# GOLD WING — connected storefront and scale foundation

The original black-and-gold storefront is preserved in `public/index.html`. The frontend is connected to the Node.js API for live store settings/products, server-side admin login, dashboard saving, image uploads, customer accounts, order creation, and customer order history. PostgreSQL stores persistent data; Redis stores sessions, cached store data, and shared rate-limit counters.

## Honest status

This is an integrated development package, **not a verified production deployment**. The current environment does not have Docker available and dependency installation timed out, so the API has not been run against PostgreSQL/Redis and the 1,000-user load test has not been executed. Do not advertise a 1,000-concurrent-user capacity until the test passes on the intended hosting plan.

The backend now:
- Hashes customer passwords with bcrypt and stores sessions in Redis.
- Requires an admin password hash in every environment; no plain-text or default admin password is accepted.
- Checks uploaded image file signatures as well as MIME type; upload limit is 5 MB.
- Validates product price, discount, stock and order quantities on the server.
- Calculates coupon discounts and currency on the server (the browser cannot set its own currency or discount amount).
- Creates orders transactionally, locks stock rows in consistent product-ID order, and rejects insufficient stock.
- Restores stock once when an eligible order is cancelled, and enforces forward-only order status transitions.
- Uses Redis-backed rate-limit counters so limits are shared across app instances.
- Returns JSON errors for rejected async API requests.

The storefront contains sample products and a sample discount code. Replace these before accepting real orders. On a new database, open Dashboard, sign in, and press Save Changes to publish the initial settings/products together. The database becomes authoritative after the first save, including when the product list is intentionally empty.

Uploaded images currently live on a persistent Docker volume. Before using multiple app instances, move images to S3-compatible object storage plus a CDN. A single local Docker volume is not shared across separate hosts.

## Windows quick start

1. Install and open Docker Desktop.
2. Copy `.env.example` to `.env` (the `START-WINDOWS.bat` script can create it for you).
3. Set a strong `POSTGRES_PASSWORD`, a random `SESSION_SECRET` of at least 32 characters, and your `ADMIN_EMAIL`.
4. Generate an admin password hash from the project folder after dependencies are installed:

   `docker compose run --build --no-deps --rm app node -e "console.log(require('bcryptjs').hashSync('YOUR_LONG_UNIQUE_PASSWORD', 12))"`

   Put the resulting hash in `ADMIN_PASSWORD_HASH`. Use a long, unique password that you do not use elsewhere.
5. Run `START-WINDOWS.bat`. It builds the app, starts PostgreSQL and Redis, waits for health, initializes the database, and opens the site.
6. Visit `http://localhost:3000`, click Dashboard, sign in, set the store WhatsApp number, update products, and press Save Changes.

If you prefer commands, run `docker compose up --build -d`, then `docker compose exec app npm run db:init`. Create a database backup with `BACKUP-WINDOWS.bat` (or `docker compose exec -T postgres pg_dump -U goldwing -d goldwing -Fc > goldwing-backup.dump`). View logs with `docker compose logs -f app` and stop with `docker compose down` (this preserves named volumes). `docker compose down -v` deletes database, Redis and uploaded-image data.

## Environment variables

- `POSTGRES_PASSWORD`: database password; must match `DATABASE_URL`.
- `SESSION_SECRET`: random secret, minimum 32 characters in every environment.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH`: admin credentials. The hash is required in both development and production; no default admin password is enabled.
- `PUBLIC_ORIGIN`: exact public site origin, including scheme, e.g. `https://shop.example.com`.
- `TRUST_PROXY=1`: only when deployed behind a trusted reverse proxy.
- `DB_POOL_MAX`: PostgreSQL pool size per app instance (default 20); size it against the database's total connection limit.
- `PGSSL=true`: enable verified PostgreSQL TLS when supported by the host.

## Main API

- `GET /api/health`, `GET /api/store` — health and cached public storefront data.
- `POST /api/admin/login`, `GET /api/admin/session`, `POST /api/admin/logout` — admin session.
- `PUT /api/admin/publish` — atomically publishes store settings and the full product list. `PUT /api/admin/store`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id`, and `POST /api/admin/upload` are also available.
- `POST /api/account/signup`, `POST /api/account/login`, `GET /api/account/session`, `PATCH /api/account/profile`, `POST /api/account/logout`, `GET /api/account/orders` — customer accounts and order history.
- `POST /api/orders` — validated transactional checkout and stock reservation.
- `GET /api/admin/orders`, `PATCH /api/admin/orders/:id` — admin order management.

## Load testing

Install k6 separately, start the app, then run:

`BASE_URL=http://localhost:3000 k6 run scripts/load-test.js`

The script ramps through 100, 250, 500 and 1,000 virtual users against the cached public store endpoint. Virtual users are not the same as 1,000 simultaneously active human shoppers. Record p95/p99 latency, errors, CPU, memory, PostgreSQL connections, Redis, disk and network. Also test account login, product browsing, image delivery and order submission separately with realistic data. A single endpoint test does not prove full-store capacity.

## Before public launch

- Use HTTPS and set `PUBLIC_ORIGIN` to the exact production origin.
- Use strong unique secrets and an admin password hash; never publish `.env`.
- Configure PostgreSQL backups and test restoration.
- Move uploads to object storage/CDN before horizontal scaling.
- Add email verification, password recovery, customer support, privacy/terms pages, monitoring and alerting.
- Review payment/shipping workflows; checkout currently records cash-on-delivery orders and opens WhatsApp for confirmation. It does not process card payments.
- Perform a security review and load tests on the actual hosting plan. No server size guarantees 1,000 concurrent users without measurement.
