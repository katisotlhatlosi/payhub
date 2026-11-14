function getOpenApiSpec() {
  return {
    openapi: '3.0.0',
    info: {
      title: 'PayHub Payment Processing API',
      version: '1.0.0',
      description: 'A developer-friendly REST API for managing customers, payment methods, charges, refunds, ledger transactions, and webhook event notifications.',
      contact: {
        name: 'PayHub Engineering',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Local Development Server',
      },
    ],
    tags: [
      { name: 'Customers', description: 'Customer profiles and balance management' },
      { name: 'Payment Methods', description: 'Saved cards, bank accounts, and digital wallets' },
      { name: 'Charges', description: 'Process payments and authorizations' },
      { name: 'Refunds', description: 'Full and partial refund operations' },
      { name: 'Transactions', description: 'Unified financial ledger timeline' },
      { name: 'Analytics', description: 'Payment volume, fee, and success rate metrics' },
      { name: 'Webhooks', description: 'Event delivery endpoints and notification logs' },
    ],
    paths: {
      '/api/customers': {
        get: {
          tags: ['Customers'],
          summary: 'List customers',
          description: 'Retrieve a paginated list of customers.',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 }, description: 'Number of items to return (1-100)' },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 }, description: 'Number of items to skip' },
            { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search term matching name or email' },
          ],
          responses: {
            200: { description: 'Paginated customer list' },
          },
        },
        post: {
          tags: ['Customers'],
          summary: 'Create customer',
          description: 'Create a new customer profile.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'email'],
                  properties: {
                    name: { type: 'string', example: 'Alice Johnson' },
                    email: { type: 'string', example: 'alice@example.com' },
                    phone: { type: 'string', example: '+1-555-0199' },
                    currency: { type: 'string', default: 'USD', example: 'USD' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Customer created successfully' },
            400: { description: 'Validation error' },
            409: { description: 'Email already exists' },
          },
        },
      },
      '/api/customers/{id}': {
        get: {
          tags: ['Customers'],
          summary: 'Get customer',
          description: 'Retrieve customer by ID, including saved payment methods and recent charges.',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: 'cus_3f8a92b1' },
          ],
          responses: {
            200: { description: 'Customer found' },
            404: { description: 'Customer not found' },
          },
        },
        put: {
          tags: ['Customers'],
          summary: 'Update customer',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    email: { type: 'string' },
                    phone: { type: 'string' },
                    currency: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Customer updated' },
            404: { description: 'Customer not found' },
          },
        },
        delete: {
          tags: ['Customers'],
          summary: 'Delete customer',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            200: { description: 'Customer deleted' },
            400: { description: 'Cannot delete customer with transaction history' },
            404: { description: 'Customer not found' },
          },
        },
      },
      '/api/customers/{id}/payment-methods': {
        get: {
          tags: ['Payment Methods'],
          summary: 'List customer payment methods',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { 200: { description: 'Payment methods list' } },
        },
        post: {
          tags: ['Payment Methods'],
          summary: 'Add payment method to customer',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['last4'],
                  properties: {
                    type: { type: 'string', enum: ['card', 'bank_account', 'digital_wallet'], default: 'card' },
                    brand: { type: 'string', example: 'Visa' },
                    last4: { type: 'string', example: '4242' },
                    exp_month: { type: 'integer', example: 12 },
                    exp_year: { type: 'integer', example: 2028 },
                    is_default: { type: 'boolean', default: false },
                  },
                },
              },
            },
          },
          responses: { 201: { description: 'Payment method saved' } },
        },
      },
      '/api/charges': {
        get: {
          tags: ['Charges'],
          summary: 'List charges',
          parameters: [
            { name: 'customer_id', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['succeeded', 'failed', 'refunded', 'partially_refunded'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { 200: { description: 'List of charges' } },
        },
        post: {
          tags: ['Charges'],
          summary: 'Create a charge',
          description: 'Charge a customer. Amount is supplied in cents (e.g. 5000 = $50.00). Use simulate_failure: true or failure_code to test declined states.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['customer_id', 'amount'],
                  properties: {
                    customer_id: { type: 'string', example: 'cus_3f8a92b1' },
                    amount: { type: 'integer', example: 4500, description: 'Amount in cents ($45.00)' },
                    currency: { type: 'string', default: 'USD', example: 'USD' },
                    payment_method_id: { type: 'string', description: 'Optional: defaults to customer default card' },
                    description: { type: 'string', example: 'Subscription fee - Pro Plan' },
                    simulate_failure: { type: 'boolean', default: false },
                    failure_code: { type: 'string', enum: ['card_declined', 'insufficient_funds'] },
                    metadata: { type: 'object', example: { order_id: 'ord_9901' } },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Charge succeeded' },
            402: { description: 'Charge failed (card declined / insufficient funds)' },
          },
        },
      },
      '/api/charges/{id}': {
        get: {
          tags: ['Charges'],
          summary: 'Get charge details',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { 200: { description: 'Charge found' } },
        },
      },
      '/api/refunds': {
        get: {
          tags: ['Refunds'],
          summary: 'List refunds',
          parameters: [
            { name: 'charge_id', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { 200: { description: 'List of refunds' } },
        },
        post: {
          tags: ['Refunds'],
          summary: 'Create refund',
          description: 'Refund a charge either partially or in full.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['charge_id'],
                  properties: {
                    charge_id: { type: 'string', example: 'ch_8a7d19c0' },
                    amount: { type: 'integer', description: 'Amount in cents (omitted defaults to remaining refundable balance)' },
                    reason: { type: 'string', enum: ['duplicate', 'fraudulent', 'requested_by_customer', 'other'], default: 'requested_by_customer' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Refund created successfully' },
            400: { description: 'Charge not refundable or amount exceeds refundable total' },
          },
        },
      },
      '/api/transactions': {
        get: {
          tags: ['Transactions'],
          summary: 'Get ledger entries',
          description: 'Retrieve the unified double-entry accounting ledger of all charges, refunds, and adjustments.',
          parameters: [
            { name: 'customer_id', in: 'query', schema: { type: 'string' } },
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['charge', 'refund', 'adjustment'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { 200: { description: 'Ledger transactions list' } },
        },
      },
      '/api/analytics/summary': {
        get: {
          tags: ['Analytics'],
          summary: 'Get platform metrics',
          description: 'Get gross volume, refunded volume, total fees, net volume, charge counts, and success rates.',
          responses: { 200: { description: 'Financial analytics summary' } },
        },
      },
      '/api/analytics/daily-volume': {
        get: {
          tags: ['Analytics'],
          summary: 'Get daily volume history',
          responses: { 200: { description: 'Daily volume time series' } },
        },
      },
      '/api/webhooks/endpoints': {
        get: {
          tags: ['Webhooks'],
          summary: 'List webhook subscriptions',
          responses: { 200: { description: 'Webhook endpoints list' } },
        },
        post: {
          tags: ['Webhooks'],
          summary: 'Register webhook endpoint',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['url'],
                  properties: {
                    url: { type: 'string', example: 'https://example.com/webhooks/payhub' },
                    events: { type: 'array', items: { type: 'string' }, example: ['charge.succeeded', 'charge.failed', 'charge.refunded'] },
                  },
                },
              },
            },
          },
          responses: { 201: { description: 'Webhook endpoint registered' } },
        },
      },
      '/api/webhooks/events': {
        get: {
          tags: ['Webhooks'],
          summary: 'List event audit log',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { 200: { description: 'Webhook events list' } },
        },
      },
    },
  };
}

module.exports = {
  getOpenApiSpec,
};
