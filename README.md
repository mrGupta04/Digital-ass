# Golf Charity Subscription Platform

Production-ready assignment implementation based on the Digital Heroes PRD.

## Implemented PRD Modules

- JWT auth with subscriber and admin roles
- Monthly/yearly subscription model and charity split selection
- Stableford score management with latest-5 rolling retention
- Draw engine with random and algorithmic modes
- Prize tier split: 40% (5-match), 35% (4-match), 25% (3-match)
- 5-match jackpot rollover logic
- Winner proof upload and admin verification workflow
- Admin controls for users, draws, payouts, charities, and reports
- Responsive frontend with user and admin dashboards
- Email notifications for subscription/winner/payout events

## Integrations

- Stripe checkout session endpoint and webhook handling
- Supabase-backed state persistence mode
- SMTP email transport support (with JSON fallback for local)

## Stack

- Node.js + Express
- Supabase (`app_state` table) or JSON fallback for local development
- Stripe API for billing flow
- Nodemailer for notifications
- Vitest test suite for core domain logic

## Project Structure

- [client](client): frontend app shell and assets ([index.html](client/index.html), [assets/js/main.js](client/assets/js/main.js), [assets/css/styles.css](client/assets/css/styles.css))
- [client/assets/js/core](client/assets/js/core): shared frontend state, API client, and UI helpers
- [client/assets/js/features](client/assets/js/features): feature modules for public, subscriber, and admin flows
- [server](server): backend API and business logic entrypoint ([server.js](server/server.js))
- [server/src](server/src): backend composition modules ([app.js](server/src/app.js), [config.js](server/src/config.js), [seed.js](server/src/seed.js))
- [server/lib](server/lib): domain and integration modules
- [server/data](server/data): local JSON fallback state
- [server/tests](server/tests): automated tests

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment file and set values:

```bash
cp .env.example .env
```

3. Optional but recommended for production mode: run SQL in Supabase from [supabase.sql](supabase.sql).

4. Start server:

```bash
npm start
```

5. Open http://localhost:3000

## Test

```bash
npm test
```

## Admin Demo Credentials

- Email: admin@golfcharity.local
- Password: admin123

## Deployment (Vercel + Supabase)

1. Create a fresh Supabase project and execute [supabase.sql](supabase.sql).
2. Create a fresh Vercel project and import this repository.
3. Add environment variables from [.env.example](.env.example).
4. Configure Stripe webhook endpoint to:

	- `https://<your-vercel-domain>/api/webhooks/stripe`

5. Redeploy.

## Key API Additions

- `POST /api/subscription/checkout-session`
- `POST /api/webhooks/stripe`
- `POST /api/subscription/cancel`
- `POST /api/donations`
- `POST /api/public/donations`
- `GET /api/public/charities?q=&location=&featured=true`
- `GET /api/public/charities/:charityId`
- `GET /api/public/impact-summary`
- `GET /api/admin/draws`
- `GET /api/admin/payouts`
- `PATCH /api/admin/users/:userId`
- `GET /api/admin/users/:userId/scores`
- `PUT /api/admin/users/:userId/scores/:scoreId`

All previous user/admin endpoints remain available.
