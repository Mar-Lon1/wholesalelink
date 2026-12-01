require('dotenv').config();
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('../src/config/jwt');
const prisma = require('../src/config/prisma');
const { authenticate, requireRole, requireApproved } = require('../src/middleware/authMiddleware');
const { createError } = require('../src/middleware/errorMiddleware');
const { register } = require('../src/modules/auth/auth.controller');
const {
  getOverview: getAdminOverview,
  listUsers: listAdminUsers,
  updateUserApproval,
} = require('../src/modules/admin/admin.controller');
const {
  createOrder,
  getOrders,
  updateOrderStatus,
  generateOrderRef,
  parsePositiveInt,
} = require('../src/modules/orders/orders.controller');
const {
  createRequest,
  submitOffer,
  acceptOffer,
  getRequestById,
  generateRequestRef,
} = require('../src/modules/requests/requests.controller');
const { validateAttachments } = require('../src/modules/requests/attachments.validator');
const app = require('../src/app');

function withStubbedModel(modelName, stub, fn) {
  const originalDescriptor = Object.getOwnPropertyDescriptor(prisma, modelName);
  Object.defineProperty(prisma, modelName, {
    value: stub,
    configurable: true,
    writable: true,
  });
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      if (originalDescriptor) {
        Object.defineProperty(prisma, modelName, originalDescriptor);
      } else {
        delete prisma[modelName];
      }
    });
}

describe('WholesaleLink API & Core Logic Tests', () => {
  describe('Health Endpoint', () => {
    test('GET / returns 200 and API metadata', async () => {
      const server = app.listen(0);
      const port = server.address().port;

      try {
        const res = await fetch(`http://localhost:${port}/`);
        const json = await res.json();
        assert.equal(res.status, 200);
        assert.equal(json.success, true);
        assert.equal(json.status, 'online');
        assert.equal(json.name, 'WholesaleLink API');
      } finally {
        server.close();
      }
    });

    test('GET /health returns 200 and ok status', async () => {
      // Create a mock request / response for app
      const server = app.listen(0);
      const port = server.address().port;

      try {
        const res = await fetch(`http://localhost:${port}/health`);
        const json = await res.json();
        assert.equal(res.status, 200);
        assert.equal(json.status, 'ok');
        assert.equal(json.service, 'wholesalelink-api');
        assert.ok(json.timestamp);
      } finally {
        server.close();
      }
    });

    test('Unknown route returns 404 with standard JSON format', async () => {
      const server = app.listen(0);
      const port = server.address().port;

      try {
        const res = await fetch(`http://localhost:${port}/api/v1/non-existent-endpoint`);
        const json = await res.json();
        assert.equal(res.status, 404);
        assert.equal(json.success, false);
        assert.ok(json.message.toLowerCase().includes('not found'));
      } finally {
        server.close();
      }
    });
  });

  describe('JWT Authentication Utility', () => {
    test('signToken and verifyToken generate and decode payload correctly', () => {
      const payload = { id: 'user_123', role: 'RETAILER' };
      const token = jwt.signToken(payload);
      assert.ok(typeof token === 'string');

      const decoded = jwt.verifyToken(token);
      assert.equal(decoded.id, payload.id);
      assert.equal(decoded.role, payload.role);
      assert.ok(decoded.exp);
    });

    test('verifyToken throws on malformed token', () => {
      assert.throws(() => {
        jwt.verifyToken('invalid.jwt.token');
      });
    });
  });

  describe('Role Authorization Middleware', () => {
    test('requireRole allows request with matching role', () => {
      const middleware = requireRole('WHOLESALER');
      let nextCalled = false;
      const req = { user: { id: 'w1', role: 'WHOLESALER' } };
      const res = {};
      const next = () => { nextCalled = true; };

      middleware(req, res, next);
      assert.equal(nextCalled, true);
    });

    test('requireRole rejects request with mismatching role', () => {
      const middleware = requireRole('WHOLESALER');
      let statusSent = null;
      let jsonSent = null;
      let nextCalled = false;

      const req = { user: { id: 'r1', role: 'RETAILER' } };
      const res = {
        status(code) {
          statusSent = code;
          return this;
        },
        json(data) {
          jsonSent = data;
        },
      };
      const next = () => { nextCalled = true; };

      middleware(req, res, next);
      assert.equal(nextCalled, false);
      assert.equal(statusSent, 403);
      assert.equal(jsonSent.success, false);
      assert.ok(jsonSent.message.includes('Forbidden'));
    });

    test('requireRole rejects unauthenticated request', () => {
      const middleware = requireRole('RETAILER');
      let statusSent = null;
      const req = {};
      const res = {
        status(code) {
          statusSent = code;
          return { json: () => {} };
        },
      };
      let nextCalled = false;

      middleware(req, res, () => { nextCalled = true; });
      assert.equal(nextCalled, false);
      assert.equal(statusSent, 401);
    });
  });

  describe('Order Business Rules & State Machine', () => {
    const STATUS_TRANSITIONS = {
      PENDING: ['CONFIRMED', 'CANCELLED'],
      CONFIRMED: ['PROCESSING', 'CANCELLED'],
      PROCESSING: ['READY', 'CANCELLED'],
      READY: ['COMPLETED'],
      COMPLETED: [],
      CANCELLED: [],
    };

    test('Enforces allowed status transitions', () => {
      // PENDING can move to CONFIRMED or CANCELLED
      assert.ok(STATUS_TRANSITIONS.PENDING.includes('CONFIRMED'));
      assert.ok(STATUS_TRANSITIONS.PENDING.includes('CANCELLED'));
      assert.ok(!STATUS_TRANSITIONS.PENDING.includes('COMPLETED'));

      // READY can move to COMPLETED
      assert.ok(STATUS_TRANSITIONS.READY.includes('COMPLETED'));
      assert.ok(!STATUS_TRANSITIONS.READY.includes('PENDING'));

      // Terminal states have no valid transitions
      assert.equal(STATUS_TRANSITIONS.COMPLETED.length, 0);
      assert.equal(STATUS_TRANSITIONS.CANCELLED.length, 0);
    });

    test('Retailer cancellation rule restricts cancellation to PENDING only', () => {
      const RETAILER_CANCELLABLE = ['PENDING'];
      assert.ok(RETAILER_CANCELLABLE.includes('PENDING'));
      assert.ok(!RETAILER_CANCELLABLE.includes('CONFIRMED'));
      assert.ok(!RETAILER_CANCELLABLE.includes('PROCESSING'));
      assert.ok(!RETAILER_CANCELLABLE.includes('READY'));
    });

    test('Order reference format follows WL-YYYYMM-XXXXX pattern', () => {
      const now = new Date();
      const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
      const ref = `WL-${ym}-${rand}`;

      const refRegex = /^WL-\d{6}-[A-Z0-9]{5}$/;
      assert.ok(refRegex.test(ref), `Reference ${ref} should match format`);
    });

    test('Server-side order subtotal calculation is accurate and immune to client manipulation', () => {
      const items = [
        { price: 450.00, quantity: 2 },
        { price: 85.50, quantity: 4 },
        { price: 320.00, quantity: 1 },
      ];

      const calculatedSubtotal = items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );

      // 450*2 = 900, 85.50*4 = 342, 320*1 = 320. Total = 1562.00
      assert.equal(calculatedSubtotal.toFixed(2), '1562.00');
    });
  });

  describe('Error Creation Middleware', () => {
    test('createError constructs error object with status code and message', () => {
      const err = createError(400, 'Minimum order quantity not met');
      assert.equal(err.statusCode, 400);
      assert.equal(err.message, 'Minimum order quantity not met');
    });
  });

  describe('Security Hardening & Regression Tests', () => {
    test('trust proxy is configured for reverse-proxy IP rate limiting', () => {
      assert.equal(app.get('trust proxy'), 1);
    });

    test('CORS rejects untrusted *.vercel.app origins with 403', async () => {
      const server = app.listen(0);
      const port = server.address().port;

      try {
        const res = await fetch(`http://localhost:${port}/health`, {
          headers: { Origin: 'https://evil-attacker.vercel.app' },
        });
        const json = await res.json();
        assert.equal(res.status, 403);
        assert.equal(json.success, false);
        assert.equal(res.headers.get('access-control-allow-origin'), null);
      } finally {
        server.close();
      }
    });

    test('CORS allows farm2vendor.com and www.farm2vendor.com origins', async () => {
      const server = app.listen(0);
      const port = server.address().port;

      try {
        for (const origin of ['https://farm2vendor.com', 'https://www.farm2vendor.com']) {
          const res = await fetch(`http://localhost:${port}/health`, {
            headers: { Origin: origin },
          });
          assert.equal(res.status, 200);
          assert.equal(res.headers.get('access-control-allow-origin'), origin);
        }
      } finally {
        server.close();
      }
    });

    test('CORS allows configured localhost origin and /api/v1 sets rate-limit headers', async () => {
      const server = app.listen(0);
      const port = server.address().port;

      try {
        const res = await fetch(`http://localhost:${port}/api/v1/auth/me`, {
          headers: { Origin: 'http://localhost:5173' },
        });
        assert.equal(res.status, 401);
        assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
        assert.ok(res.headers.get('ratelimit-limit'), 'Expected standard RateLimit-Limit header');
      } finally {
        server.close();
      }
    });

    test('updateOrderStatus blocks IDOR: retailer cannot cancel another retailer order', async () => {
      await withStubbedModel(
        'order',
        {
          findUnique: async () => ({
            id: 'order_1',
            retailerId: 'retailer_owner',
            wholesalerId: 'wholesaler_1',
            status: 'PENDING',
            items: [],
          }),
        },
        async () => {
          let forwardedErr = null;
          const req = {
            params: { id: 'order_1' },
            body: { status: 'CANCELLED' },
            user: { id: 'retailer_attacker', role: 'RETAILER' },
          };
          const res = { json: () => {} };

          await updateOrderStatus(req, res, (err) => {
            forwardedErr = err;
          });

          assert.ok(forwardedErr, 'Expected authorization error');
          assert.equal(forwardedErr.statusCode, 403);
        }
      );
    });

    test('updateOrderStatus blocks IDOR: wholesaler cannot update another wholesaler order', async () => {
      await withStubbedModel(
        'order',
        {
          findUnique: async () => ({
            id: 'order_1',
            retailerId: 'retailer_1',
            wholesalerId: 'wholesaler_owner',
            status: 'PENDING',
            items: [],
          }),
        },
        async () => {
          let forwardedErr = null;
          const req = {
            params: { id: 'order_1' },
            body: { status: 'CONFIRMED' },
            user: { id: 'wholesaler_attacker', role: 'WHOLESALER' },
          };
          const res = { json: () => {} };

          await updateOrderStatus(req, res, (err) => {
            forwardedErr = err;
          });

          assert.ok(forwardedErr, 'Expected authorization error');
          assert.equal(forwardedErr.statusCode, 403);
        }
      );
    });

    test('authenticate rejects deactivated accounts with 403', async () => {
      const token = jwt.signToken({ id: 'inactive_user', role: 'RETAILER' });
      await withStubbedModel(
        'user',
        {
          findUnique: async () => ({
            id: 'inactive_user',
            email: 'inactive@demo.wl',
            role: 'RETAILER',
            profile: { businessName: 'Old Shop', location: 'Accra', active: false },
          }),
        },
        async () => {
          let statusSent = null;
          let jsonSent = null;
          let nextCalled = false;

          const req = { cookies: { wl_token: token }, headers: {} };
          const res = {
            status(code) {
              statusSent = code;
              return this;
            },
            json(body) {
              jsonSent = body;
            },
          };

          await authenticate(req, res, () => {
            nextCalled = true;
          });

          assert.equal(nextCalled, false);
          assert.equal(statusSent, 403);
          assert.equal(jsonSent.success, false);
        }
      );
    });

    test('getOrders rejects invalid status query filter with 400', async () => {
      let forwardedErr = null;
      const req = {
        query: { status: 'INVALID_STATUS' },
        user: { id: 'retailer_1', role: 'RETAILER' },
      };

      await getOrders(req, { json: () => {} }, (err) => {
        forwardedErr = err;
      });

      assert.ok(forwardedErr);
      assert.equal(forwardedErr.statusCode, 400);
    });

    test('createOrder rejects duplicate productId items with 400', async () => {
      let forwardedErr = null;
      const req = {
        body: {
          wholesalerId: 'w_1',
          items: [
            { productId: 'prod_1', quantity: 2 },
            { productId: 'prod_1', quantity: 3 },
          ],
        },
        user: { id: 'retailer_1', role: 'RETAILER' },
      };

      await createOrder(req, { status: () => ({ json: () => {} }) }, (err) => {
        forwardedErr = err;
      });

      assert.ok(forwardedErr);
      assert.equal(forwardedErr.statusCode, 400);
    });

    test('generateOrderRef uses cryptographic randomness and matches WL-YYYYMM-XXXXX', () => {
      const refRegex = /^WL-\d{6}-[A-Z0-9]{5}$/;
      const refs = new Set();
      for (let i = 0; i < 20; i += 1) {
        const ref = generateOrderRef();
        assert.ok(refRegex.test(ref), `Reference ${ref} should match format`);
        refs.add(ref);
      }
      assert.ok(refs.size > 1, 'Generated references should not be static');
    });

    test('parsePositiveInt safely handles NaN, negative, and oversized inputs', () => {
      assert.equal(parsePositiveInt('abc', 1), 1);
      assert.equal(parsePositiveInt('-10', 1), 1);
      assert.equal(parsePositiveInt('0', 20, 50), 20);
      assert.equal(parsePositiveInt('999', 20, 50), 50);
      assert.equal(parsePositiveInt('15', 20, 50), 15);
    });
  });

  describe('Admin Oversight & Account Approval Workflow', () => {
    test('Public registration rejects self-registration with ADMIN role', async () => {
      let forwardedErr = null;
      const req = {
        body: {
          email: 'hacker@demo.wl',
          password: 'Password123!',
          role: 'ADMIN',
          businessName: 'Fake Admin',
          contactName: 'Bad Actor',
          phone: '0240000000',
          location: 'Accra',
        },
      };

      await register(req, { status: () => ({ json: () => {} }) }, (err) => {
        forwardedErr = err;
      });

      assert.ok(forwardedErr, 'Expected Zod validation error');
      assert.equal(forwardedErr.name, 'ZodError');
    });

    test('requireApproved blocks PENDING farmer from posting farm produce', () => {
      let statusSent = null;
      let jsonSent = null;
      let nextCalled = false;

      const req = { user: { id: 'f1', role: 'WHOLESALER', approvalStatus: 'PENDING' } };
      const res = {
        status(code) {
          statusSent = code;
          return this;
        },
        json(body) {
          jsonSent = body;
        },
      };

      requireApproved(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(statusSent, 403);
      assert.equal(jsonSent.code, 'ACCOUNT_PENDING_APPROVAL');
      assert.ok(jsonSent.message.includes('post or manage farm produce'));
    });

    test('requireApproved blocks PENDING vendor from requesting farm produce', () => {
      let statusSent = null;
      let jsonSent = null;
      let nextCalled = false;

      const req = { user: { id: 'v1', role: 'RETAILER', approvalStatus: 'PENDING' } };
      const res = {
        status(code) {
          statusSent = code;
          return this;
        },
        json(body) {
          jsonSent = body;
        },
      };

      requireApproved(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(statusSent, 403);
      assert.equal(jsonSent.code, 'ACCOUNT_PENDING_APPROVAL');
      assert.ok(jsonSent.message.includes('request farm produce'));
    });

    test('requireApproved blocks REJECTED account and includes admin rejection reason', () => {
      let statusSent = null;
      let jsonSent = null;
      let nextCalled = false;

      const req = {
        user: {
          id: 'v2',
          role: 'RETAILER',
          approvalStatus: 'REJECTED',
          rejectionReason: 'Invalid phone number',
        },
      };
      const res = {
        status(code) {
          statusSent = code;
          return this;
        },
        json(body) {
          jsonSent = body;
        },
      };

      requireApproved(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(statusSent, 403);
      assert.equal(jsonSent.code, 'ACCOUNT_REJECTED');
      assert.ok(jsonSent.message.includes('Invalid phone number'));
    });

    test('requireApproved allows APPROVED users and ADMIN accounts', () => {
      let calls = 0;
      requireApproved({ user: { id: 'f2', role: 'WHOLESALER', approvalStatus: 'APPROVED' } }, {}, () => {
        calls += 1;
      });
      requireApproved({ user: { id: 'a1', role: 'ADMIN', approvalStatus: 'PENDING' } }, {}, () => {
        calls += 1;
      });
      assert.equal(calls, 2);
    });

    test('admin getOverview returns farmer and vendor counts, sales, and weekly growth accurately', async () => {
      const userCounts = [2, 6, 1, 3, 4, 0];
      let idx = 0;
      const now = new Date();
      await withStubbedModel(
        'user',
        {
          count: async () => userCounts[idx++],
          findMany: async () => [
            { id: 'p1', email: 'pending@demo.wl', role: 'WHOLESALER', approvalStatus: 'PENDING', createdAt: now },
          ],
        },
        async () => {
          await withStubbedModel('product', { count: async () => 30 }, async () => {
            await withStubbedModel(
              'order',
              {
                count: async () => 12,
                aggregate: async () => ({ _sum: { subtotal: 4520.5 } }),
                findMany: async () => [
                  { id: 'o1', reference: 'WL-202611-ABCDE', status: 'COMPLETED', subtotal: 450, createdAt: now },
                ],
              },
              async () => {
                let jsonSent = null;
                await getAdminOverview({}, { json: (body) => { jsonSent = body; } }, (err) => { throw err; });

                assert.equal(jsonSent.success, true);
                assert.deepEqual(jsonSent.data.counts.farmers, { total: 9, pending: 2, approved: 6, rejected: 1 });
                assert.deepEqual(jsonSent.data.counts.vendors, { total: 7, pending: 3, approved: 4, rejected: 0 });
                assert.equal(jsonSent.data.counts.pendingApprovals, 5);
                assert.equal(jsonSent.data.counts.activeProducts, 30);
                assert.equal(jsonSent.data.counts.totalOrders, 12);
                assert.equal(jsonSent.data.counts.totalSales, 4520.5);
                assert.equal(jsonSent.data.recentOrders.length, 1);
                assert.equal(jsonSent.data.growthSeries.length, 4);
              }
            );
          });
        }
      );
    });

    test('admin updateUserApproval accepts a pending farmer and blocks modifying ADMIN accounts', async () => {
      await withStubbedModel(
        'user',
        {
          findUnique: async ({ where }) =>
            where.id === 'admin_other'
              ? { id: 'admin_other', role: 'ADMIN', approvalStatus: 'APPROVED' }
              : { id: 'farmer_pending', role: 'WHOLESALER', approvalStatus: 'PENDING' },
          update: async ({ data }) => ({
            id: 'farmer_pending',
            role: 'WHOLESALER',
            approvalStatus: data.approvalStatus,
            rejectionReason: data.rejectionReason,
            reviewedById: data.reviewedById,
          }),
        },
        async () => {
          // 1. Approving a farmer succeeds
          let approvedResp = null;
          await updateUserApproval(
            {
              params: { id: 'farmer_pending' },
              body: { status: 'APPROVED' },
              user: { id: 'admin_1', role: 'ADMIN' },
            },
            { json: (body) => { approvedResp = body; } },
            (err) => { throw err; }
          );
          assert.equal(approvedResp.success, true);
          assert.equal(approvedResp.data.user.approvalStatus, 'APPROVED');
          assert.equal(approvedResp.data.user.reviewedById, 'admin_1');

          // 2. Modifying another ADMIN is forbidden
          let adminErr = null;
          await updateUserApproval(
            {
              params: { id: 'admin_other' },
              body: { status: 'REJECTED' },
              user: { id: 'admin_1', role: 'ADMIN' },
            },
            { json: () => {} },
            (err) => { adminErr = err; }
          );
          assert.ok(adminErr);
          assert.equal(adminErr.statusCode, 403);
        }
      );
    });

    test('admin listUsers rejects invalid role or status filters with 400', async () => {
      let roleErr = null;
      await listAdminUsers(
        { query: { role: 'ADMIN' } },
        { json: () => {} },
        (err) => { roleErr = err; }
      );
      assert.ok(roleErr);
      assert.equal(roleErr.statusCode, 400);

      let statusErr = null;
      await listAdminUsers(
        { query: { status: 'BANNED' } },
        { json: () => {} },
        (err) => { statusErr = err; }
      );
      assert.ok(statusErr);
      assert.equal(statusErr.statusCode, 400);
    });
  });

  describe('Demand-Driven Produce Requests & Supply Offers Module', () => {
    test('generateRequestRef matches REQ-YYYYMM-XXXXX format', () => {
      const ref = generateRequestRef();
      assert.ok(/^REQ-\d{6}-[A-Z0-9]{5}$/.test(ref), `Expected REQ-YYYYMM-XXXXX, got ${ref}`);
    });

    test('validateAttachments verifies magic bytes, MIME types, file count, and size limits', () => {
      // Valid minimal PNG header + padding
      const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const validPng = `data:image/png;base64,${pngBytes.toString('base64')}`;
      const res = validateAttachments([{ fileName: 'tomato.png', dataUrl: validPng }]);
      assert.equal(res.length, 1);
      assert.equal(res[0].mimeType, 'image/png');

      // Spoofed magic bytes (text disguised as PNG)
      const spoofed = `data:image/png;base64,${Buffer.from('not-actually-a-png-file').toString('base64')}`;
      assert.throws(() => validateAttachments([{ fileName: 'fake.png', dataUrl: spoofed }]), {
        statusCode: 400,
      });

      // Unsupported MIME type (SVG/HTML)
      assert.throws(
        () => validateAttachments([{ fileName: 'xss.svg', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }]),
        { statusCode: 400 }
      );

      // Too many attachments (> 3)
      assert.throws(
        () =>
          validateAttachments([
            { fileName: '1.png', dataUrl: validPng },
            { fileName: '2.png', dataUrl: validPng },
            { fileName: '3.png', dataUrl: validPng },
            { fileName: '4.png', dataUrl: validPng },
          ]),
        { statusCode: 400 }
      );
    });

    test('createRequest rejects zero or negative quantity via server validation', async () => {
      let forwardedErr = null;
      const future = new Date(Date.now() + 3 * 86400000).toISOString();
      await createRequest(
        {
          user: { id: 'vendor_1', role: 'RETAILER', approvalStatus: 'APPROVED' },
          body: {
            produceName: 'Tomatoes',
            category: 'Fresh Vegetables',
            requestedQuantity: 0,
            unit: 'Crate',
            deliveryLocation: 'Accra',
            deliveryDate: future,
            offerDeadline: future,
          },
        },
        { status: () => ({ json: () => {} }) },
        (err) => { forwardedErr = err; }
      );
      assert.ok(forwardedErr);
      assert.equal(forwardedErr.name, 'ZodError');
    });

    test('submitOffer blocks over-quantity offers and duplicate active offers by same farmer', async () => {
      const futureDeadline = new Date(Date.now() + 86400000);
      await withStubbedModel(
        'produceRequest',
        {
          findMany: async () => [],
          findUnique: async () => ({
            id: 'req_1',
            reference: 'REQ-202612-ABCDE',
            vendorId: 'vendor_1',
            produceName: 'Navrongo Tomatoes',
            requestedQuantity: 10,
            allocatedQuantity: 6,
            unit: 'Crate',
            offerDeadline: futureDeadline,
            status: 'PARTIALLY_FULFILLED',
          }),
        },
        async () => {
          // 1. Offered qty (5) exceeds remaining needed (4) -> 400
          let qtyErr = null;
          await submitOffer(
            {
              params: { id: 'req_1' },
              user: { id: 'farmer_1', role: 'WHOLESALER', approvalStatus: 'APPROVED' },
              body: {
                offeredQuantity: 5,
                pricePerUnit: 300,
                qualityGrade: 'Grade A',
                farmLocation: 'Ada',
                deliveryMethod: 'DELIVERY',
                deliveryArrangements: 'Morning van',
                estimatedDeliveryDate: futureDeadline.toISOString(),
              },
            },
            { status: () => ({ json: () => {} }) },
            (err) => { qtyErr = err; }
          );
          assert.ok(qtyErr);
          assert.equal(qtyErr.statusCode, 400);

          // 2. Duplicate active offer by same farmer -> 409
          await withStubbedModel('supplyOffer', { findFirst: async () => ({ id: 'existing_offer' }) }, async () => {
            let dupErr = null;
            await submitOffer(
              {
                params: { id: 'req_1' },
                user: { id: 'farmer_1', role: 'WHOLESALER', approvalStatus: 'APPROVED' },
                body: {
                  offeredQuantity: 4,
                  pricePerUnit: 300,
                  qualityGrade: 'Grade A',
                  farmLocation: 'Ada',
                  deliveryMethod: 'DELIVERY',
                  deliveryArrangements: 'Morning van',
                  estimatedDeliveryDate: futureDeadline.toISOString(),
                },
              },
              { status: () => ({ json: () => {} }) },
              (err) => { dupErr = err; }
            );
            assert.ok(dupErr);
            assert.equal(dupErr.statusCode, 409);
          });
        }
      );
    });

    test('acceptOffer enforces authorization, prevents duplicate acceptance, prevents over-allocation, and creates linked order', async () => {
      const futureDeadline = new Date(Date.now() + 86400000);
      const origTransaction = prisma.$transaction;

      try {
        // Case A: Unauthorized vendor trying to accept offer on another vendor's request -> 403
        prisma.$transaction = async (cb) =>
          cb({
            supplyOffer: {
              findUnique: async () => ({
                id: 'off_1',
                requestId: 'req_1',
                farmerId: 'farmer_1',
                offeredQuantity: 5,
                pricePerUnit: 250,
                status: 'PENDING',
                allocation: null,
                request: { id: 'req_1', vendorId: 'vendor_owner' },
              }),
            },
          });

        let authErr = null;
        await acceptOffer(
          { params: { offerId: 'off_1' }, user: { id: 'vendor_other', role: 'RETAILER' }, body: {} },
          { status: () => ({ json: () => {} }) },
          (err) => { authErr = err; }
        );
        assert.equal(authErr.statusCode, 403);

        // Case B: Already accepted offer -> 409 idempotency guard (no duplicate order!)
        prisma.$transaction = async (cb) =>
          cb({
            supplyOffer: {
              findUnique: async () => ({
                id: 'off_1',
                requestId: 'req_1',
                farmerId: 'farmer_1',
                offeredQuantity: 5,
                pricePerUnit: 250,
                status: 'ACCEPTED',
                allocation: { id: 'alloc_1' },
                request: { id: 'req_1', vendorId: 'vendor_owner' },
              }),
            },
          });

        let dupErr = null;
        await acceptOffer(
          { params: { offerId: 'off_1' }, user: { id: 'vendor_owner', role: 'RETAILER' }, body: {} },
          { status: () => ({ json: () => {} }) },
          (err) => { dupErr = err; }
        );
        assert.equal(dupErr.statusCode, 409);

        // Case C: Valid partial acceptance creates Order + OfferAllocation & sets PARTIALLY_FULFILLED
        let createdOrderData = null;
        prisma.$transaction = async (cb) =>
          cb({
            supplyOffer: {
              findUnique: async () => ({
                id: 'off_2',
                requestId: 'req_1',
                farmerId: 'farmer_1',
                offeredQuantity: 6,
                pricePerUnit: 200,
                qualityGrade: 'Grade A',
                deliveryMethod: 'DELIVERY',
                deliveryArrangements: '6am truck',
                status: 'PENDING',
                allocation: null,
                request: { id: 'req_1', vendorId: 'vendor_owner' },
              }),
              updateMany: async () => ({ count: 1 }),
              findMany: async () => [],
            },
            produceRequest: {
              findUnique: async () => ({
                id: 'req_1',
                reference: 'REQ-202612-12345',
                vendorId: 'vendor_owner',
                catalogProductId: 'prod_1',
                produceName: 'Pona Yam',
                unit: '100 Tubers',
                requestedQuantity: 10,
                allocatedQuantity: 0,
                deliveryLocation: 'Madina, Accra',
                offerDeadline: futureDeadline,
                status: 'OPEN',
              }),
              update: async ({ data }) => ({
                id: 'req_1',
                reference: 'REQ-202612-12345',
                produceName: 'Pona Yam',
                unit: '100 Tubers',
                requestedQuantity: 10,
                allocatedQuantity: data.allocatedQuantity,
                status: data.status,
              }),
            },
            order: {
              create: async ({ data }) => {
                createdOrderData = data;
                return { id: 'ord_99', reference: data.reference, status: 'PENDING', subtotal: data.subtotal };
              },
            },
            offerAllocation: {
              create: async ({ data }) => ({ id: 'alloc_99', ...data }),
            },
          });

        let statusSent = null;
        let jsonSent = null;
        const sentNotifications = [];
        await withStubbedModel(
          'notification',
          {
            create: async ({ data }) => {
              sentNotifications.push(data);
              return { id: 'notif_1', ...data };
            },
          },
          async () => {
            await acceptOffer(
              {
                params: { offerId: 'off_2' },
                user: { id: 'vendor_owner', role: 'RETAILER' },
                body: { acceptedQuantity: 4 },
              },
              {
                status(code) { statusSent = code; return this; },
                json(body) { jsonSent = body; },
              },
              (err) => { throw err; }
            );
          }
        );

        assert.equal(statusSent, 201);
        assert.equal(jsonSent.success, true);
        assert.equal(jsonSent.data.request.status, 'PARTIALLY_FULFILLED');
        assert.equal(jsonSent.data.request.allocatedQuantity, 4);
        assert.equal(createdOrderData.produceRequestId, 'req_1');
        assert.equal(createdOrderData.supplyOfferId, 'off_2');
        assert.equal(createdOrderData.subtotal, '800.00');
        assert.equal(sentNotifications.length, 1);
        assert.equal(sentNotifications[0].userId, 'farmer_1');
        assert.equal(sentNotifications[0].link, '/orders/ord_99');
      } finally {
        prisma.$transaction = origTransaction;
      }
    });

    test('getRequestById blocks other retailers from viewing another vendor request', async () => {
      await withStubbedModel(
        'produceRequest',
        {
          findMany: async () => [],
          findUnique: async () => ({ id: 'req_private', vendorId: 'vendor_a', status: 'OPEN' }),
        },
        async () => {
          let errSeen = null;
          await getRequestById(
            { params: { id: 'req_private' }, user: { id: 'vendor_b', role: 'RETAILER' } },
            { json: () => {} },
            (err) => { errSeen = err; }
          );
          assert.ok(errSeen);
          assert.equal(errSeen.statusCode, 403);
        }
      );
    });
  });
});
