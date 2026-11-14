# PayHub - Payment Processing & Transactions REST API

PayHub is a high-performance, developer-friendly payment processing REST API built with **Node.js**, **Express**, and **SQLite** (via `better-sqlite3` with WAL mode enabled).

It provides complete transaction lifecycle management: customer profiles, stored payment instruments, charge processing, partial & full refunds, double-entry ledger accounting, platform financial analytics, and webhook event dispatching.

---

## Features

- **Customer Profiles**: Create, list, search, and manage customers with multi-currency balances.
- **Payment Instruments**: Support for tokenized credit cards, ACH/bank accounts, and digital wallets.
- **Charge Engine**: Process payment charges (amounts stored in cents) with automated processing fee calculations (2.9% + $0.30). Includes simulated declined charges (`card_declined`, `insufficient_funds`).
- **Refund Engine**: Issue partial or full refunds with strict validation against remaining refundable balances.
- **Unified Accounting Ledger**: Double-entry ledger tracking all credit and debit cash flows (`charge`, `refund`).
- **Financial Analytics**: Real-time aggregated metrics (gross volume, net volume, platform fees, refund totals, success rates, daily volume).
- **Webhook Events System**: Structured audit logs and event dispatching for `charge.succeeded`, `charge.failed`, `charge.refunded`.
- **Interactive Documentation**: Built-in interactive API documentation interface at `http://localhost:3000/docs` and raw OpenAPI 3.0 specification at `/api/openapi.json`.

---

## Project Structure

```
payhub/
├── src/
│   ├── db/
│   │   ├── index.js          # SQLite connection (WAL mode & foreign keys enabled)
│   │   ├── schema.sql        # Database schema, indexes, and constraints
│   │   └── seed.js           # Demo database seeder script
│   ├── middlewares/
│   │   ├── errorHandler.js   # Centralized error handler
│   │   └── requestLogger.js  # Colorized HTTP request logger
│   ├── routes/
│   │   ├── customers.js      # Customer CRUD & balance
│   │   ├── paymentMethods.js # Saved payment instruments
│   │   ├── charges.js        # Payment charges & authorizations
│   │   ├── refunds.js        # Refund handling & balance deductions
│   │   ├── transactions.js   # Unified accounting ledger
│   │   ├── analytics.js      # Platform metrics & daily volume
│   │   └── webhooks.js       # Webhook endpoints & event stream
│   ├── docs/
│   │   ├── openapi.js        # OpenAPI 3.0 specification definition
│   │   └── docPage.js        # Built-in interactive HTML API explorer
│   ├── utils/
│   │   ├── id.js             # Cryptographic ID generator (cus_*, ch_*, ref_*, etc.)
│   │   └── events.js         # Webhook event logger
│   ├── app.js                # Express app configuration & middleware pipeline
│   └── server.js             # HTTP server listener
├── test/
│   └── api.test.js           # Automated end-to-end test suite
├── data/
│   └── payhub.db             # SQLite database file
├── .env                      # Local environment configuration
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Seed Database (Optional)
Populate with realistic demo customers, cards, charges, and refunds:
```bash
npm run seed
```

### 3. Start Server
Run the API server:
```bash
npm start
```
Or start in development mode with auto-reload:
```bash
npm run dev
```

The API will be available at:
* **Server Root & Interactive Docs**: [http://localhost:3000/docs](http://localhost:3000/docs)
* **Health Check**: [http://localhost:3000/health](http://localhost:3000/health)
* **OpenAPI 3.0 Specification**: [http://localhost:3000/api/openapi.json](http://localhost:3000/api/openapi.json)

### 4. Run Automated Tests
```bash
npm test
```

---

## API Endpoints Reference

### Customers (`/api/customers`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/customers` | List customers (supports `limit`, `offset`, `search`) |
| `POST` | `/api/customers` | Create a new customer profile |
| `GET` | `/api/customers/:id` | Get customer details with payment methods & recent charges |
| `PUT` | `/api/customers/:id` | Update customer details |
| `DELETE` | `/api/customers/:id` | Delete customer (blocked if active charges exist) |

### Payment Methods (`/api`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/customers/:customerId/payment-methods` | List customer's saved payment methods |
| `POST` | `/api/customers/:customerId/payment-methods` | Attach a card/bank method to customer |
| `POST` | `/api/payment-methods/:id/set-default` | Set a payment method as default |
| `DELETE` | `/api/payment-methods/:id` | Remove a payment method |

### Charges (`/api/charges`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/charges` | List charges (filter by `customer_id`, `status`) |
| `POST` | `/api/charges` | Process a payment charge (amount in cents) |
| `GET` | `/api/charges/:id` | Get charge details, refundable amount, and refunds |

### Refunds (`/api/refunds`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/refunds` | List all refunds (filter by `charge_id`) |
| `POST` | `/api/refunds` | Issue full or partial refund for a charge |
| `GET` | `/api/refunds/:id` | Get refund details |

### Ledger Transactions (`/api/transactions`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/transactions` | Unified financial ledger (filter by `customer_id`, `type`) |
| `GET` | `/api/transactions/:id` | Get single ledger transaction entry |

### Analytics (`/api/analytics`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/analytics/summary` | Platform metrics (gross volume, fees, net, success rate) |
| `GET` | `/api/analytics/daily-volume` | Daily charge volume over the past 30 days |

### Webhooks (`/api/webhooks`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/webhooks/endpoints` | List registered webhook endpoints |
| `POST` | `/api/webhooks/endpoints` | Register a new webhook listener URL |
| `DELETE` | `/api/webhooks/endpoints/:id` | Unregister a webhook endpoint |
| `GET` | `/api/webhooks/events` | List recorded system event audit log |

---

## Example Usage with cURL

### 1. Create a Customer
```bash
curl -X POST "http://localhost:3000/api/customers" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alex Mercer",
    "email": "alex.mercer@example.com",
    "phone": "+1-555-0144",
    "currency": "USD"
  }'
```

### 2. Attach a Payment Method
```bash
curl -X POST "http://localhost:3000/api/customers/<CUSTOMER_ID>/payment-methods" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "card",
    "brand": "Visa",
    "last4": "4242",
    "exp_month": 12,
    "exp_year": 2029,
    "is_default": true
  }'
```

### 3. Process a Charge ($49.99 = 4999 cents)
```bash
curl -X POST "http://localhost:3000/api/charges" \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": "<CUSTOMER_ID>",
    "amount": 4999,
    "currency": "USD",
    "description": "Premium Subscription"
  }'
```

### 4. Test Simulated Declined Charge
```bash
curl -X POST "http://localhost:3000/api/charges" \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": "<CUSTOMER_ID>",
    "amount": 2500,
    "simulate_failure": true,
    "failure_code": "insufficient_funds"
  }'
```

### 5. Issue a Partial Refund ($15.00 = 1500 cents)
```bash
curl -X POST "http://localhost:3000/api/refunds" \
  -H "Content-Type: application/json" \
  -d '{
    "charge_id": "<CHARGE_ID>",
    "amount": 1500,
    "reason": "requested_by_customer"
  }'
```

### 6. Query Unified Ledger
```bash
curl "http://localhost:3000/api/transactions"
```

### 7. Get Platform Analytics
```bash
curl "http://localhost:3000/api/analytics/summary"
```

---

## License
ISC
