# PayHub — Payment Processing & Transactions REST API

PayHub is a payment processing and transactions REST API built with **Node.js**, **Express**, and **SQLite** (`better-sqlite3` in WAL mode).

It provides end-to-end payment lifecycle management: customer profiles, saved payment instruments, charge processing, partial and full refunds, payouts/disbursements, a unified ledger, platform financial analytics, and webhook event logging.

---

## Features

- **Customer Profiles**: Create, list, search, update, and manage customers with currency and balance tracking.
- **Payment Instruments**: Store and manage cards, bank accounts, and digital wallets with default method resolution.
- **Charge Engine**: Process payment charges in cents with automated fee calculation (`2.9% + 30 cents`) and simulated failure testing (`card_declined`, `insufficient_funds`).
- **Refund Engine**: Issue partial or full refunds with strict validation against remaining refundable balances.
- **Payouts & Disbursements**: Process outbound payouts (e.g., mobile money / `m-pesa` or wallet disbursements) with balance debits and failure simulation.
- **Unified Accounting Ledger**: Track credit and debit ledger entries (`charge`, `refund`, `adjustment`) with net amounts and fees.
- **Financial Analytics**: Real-time summary metrics (gross volume, refunded volume, total fees, net volume, success rates) and 30-day daily volume history.
- **Webhook Events**: Register webhook endpoints and inspect recorded event logs (`charge.succeeded`, `charge.failed`, `charge.refunded`, `payout.paid`, `payout.failed`).
- **Interactive API Docs**: Built-in HTML API explorer at `/docs` and OpenAPI 3.0 JSON specification at `/api/openapi.json`.

---

## Project Structure

```text
payhub/
├── src/
│   ├── db/
│   │   ├── index.js          # SQLite connection (WAL mode & foreign keys)
│   │   ├── schema.sql        # Database schema, constraints, and indexes
│   │   └── seed.js           # Demo database seeder
│   ├── docs/
│   │   ├── docPage.js        # Built-in interactive HTML API documentation
│   │   └── openapi.js        # OpenAPI 3.0 specification
│   ├── middlewares/
│   │   ├── errorHandler.js   # Centralized JSON error handler
│   │   └── requestLogger.js  # HTTP request & timing logger
│   ├── routes/
│   │   ├── analytics.js      # Platform summary & daily volume metrics
│   │   ├── charges.js        # Payment charge processing
│   │   ├── customers.js      # Customer CRUD & balance endpoints
│   │   ├── paymentMethods.js # Saved payment instruments
│   │   ├── payouts.js        # Payout disbursements
│   │   ├── refunds.js        # Full and partial refunds
│   │   ├── transactions.js   # Unified ledger endpoints
│   │   └── webhooks.js       # Webhook endpoint management & event logs
│   ├── utils/
│   │   ├── events.js         # Webhook event recorder
│   │   └── id.js             # Prefixed ID generator (cus_, ch_, ref_, po_, etc.)
│   ├── app.js                # Express app configuration & routes
│   └── server.js             # HTTP server entry point
├── test/
│   └── api.test.js           # Automated integration test suite
├── .env.example              # Environment configuration template
├── .gitignore
├── package-lock.json
├── package.json
└── README.md
```

---

## Quick Start

### Prerequisites

- **Node.js** (v20+ recommended; tested on Node.js v26)
- **npm**

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` (optional — defaults are used if omitted):

```bash
cp .env.example .env
```

Environment variables:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port for the HTTP server |
| `NODE_ENV` | `development` | Set to `development` to enable SQL query logging |
| `DB_PATH` | `./data/payhub.db` | Path to the SQLite database file |

### 3. Seed Demo Data (Optional)

Populate the SQLite database with sample customers, payment methods, charges, refunds, and webhook endpoints:

```bash
npm run seed
```

### 4. Start the Server

```bash
npm start
```

Or run in watch mode during development:

```bash
npm run dev
```

Once running:
- **Interactive API Docs**: `http://localhost:3000/docs`
- **Health Check**: `http://localhost:3000/health`
- **OpenAPI 3.0 JSON**: `http://localhost:3000/api/openapi.json`

### 5. Run Tests

```bash
npm test
```

---

## API Endpoints

### Health & Docs

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check and uptime |
| `GET` | `/` or `/docs` | Interactive HTML API explorer |
| `GET` | `/api/openapi.json` | Raw OpenAPI 3.0 specification |

### Customers (`/api/customers`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/customers` | List customers (`limit`, `offset`, `search`) |
| `POST` | `/api/customers` | Create a new customer |
| `GET` | `/api/customers/:id` | Get customer with payment methods & recent charges |
| `PUT` | `/api/customers/:id` | Update customer details |
| `DELETE` | `/api/customers/:id` | Delete customer (blocked if charges exist) |

### Payment Methods (`/api`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/customers/:customerId/payment-methods` | List customer payment methods |
| `POST` | `/api/customers/:customerId/payment-methods` | Attach a card, bank account, or digital wallet |
| `POST` | `/api/payment-methods/:id/set-default` | Set a payment method as default |
| `DELETE` | `/api/payment-methods/:id` | Remove a payment method |

### Charges (`/api/charges`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/charges` | List charges (`customer_id`, `status`, `limit`, `offset`) |
| `POST` | `/api/charges` | Process a charge (amount in cents) |
| `GET` | `/api/charges/:id` | Get charge details, refunds, and ledger entry |

### Refunds (`/api/refunds`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/refunds` | List refunds (`charge_id`, `limit`, `offset`) |
| `POST` | `/api/refunds` | Issue a full or partial refund |
| `GET` | `/api/refunds/:id` | Get refund details |

### Payouts (`/api/payouts`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/payouts` | List payouts (`customer_id`, `status`, `limit`, `offset`) |
| `POST` | `/api/payouts` | Create and process a payout disbursement |
| `GET` | `/api/payouts/:id` | Get payout details and linked ledger entry |

### Transactions (`/api/transactions`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/transactions` | List ledger entries (`customer_id`, `type`, `limit`, `offset`) |
| `GET` | `/api/transactions/:id` | Get single ledger transaction |

### Analytics (`/api/analytics`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/analytics/summary` | Gross volume, refunded volume, fees, net volume, and success rate |
| `GET` | `/api/analytics/daily-volume` | Daily charge volume for the past 30 days |

### Webhooks (`/api/webhooks`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/webhooks/endpoints` | List registered webhook endpoints |
| `POST` | `/api/webhooks/endpoints` | Register a webhook endpoint URL |
| `DELETE` | `/api/webhooks/endpoints/:id` | Delete a webhook endpoint |
| `GET` | `/api/webhooks/events` | List recorded webhook events |

---

## Example Requests (cURL)

### Create a Customer
```bash
curl -X POST "http://localhost:3000/api/customers" \
  -H "Content-Type: application/json" \
  -d '{"name": "Alex Mercer", "email": "alex.mercer@example.com", "phone": "+1-555-0144", "currency": "USD"}'
```

### Process a Charge ($49.99 = 4999 cents)
```bash
curl -X POST "http://localhost:3000/api/charges" \
  -H "Content-Type: application/json" \
  -d '{"customer_id": "<CUSTOMER_ID>", "amount": 4999, "currency": "USD", "description": "Premium Subscription"}'
```

### Issue a Partial Refund ($15.00 = 1500 cents)
```bash
curl -X POST "http://localhost:3000/api/refunds" \
  -H "Content-Type: application/json" \
  -d '{"charge_id": "<CHARGE_ID>", "amount": 1500, "reason": "requested_by_customer"}'
```

### Create a Payout Disbursement
```bash
curl -X POST "http://localhost:3000/api/payouts" \
  -H "Content-Type: application/json" \
  -d '{"customer_id": "<CUSTOMER_ID>", "amount": 1500, "currency": "LSL", "destination_type": "m-pesa", "destination_number": "+266 5800 1234", "description": "Loan Disbursement"}'
```

---

## License

ISC
