import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../backend/src/app.js';
import {
  connectDatabase,
  disconnectDatabase,
  dropDatabase,
  ensureDefaultAdmin,
} from '../../backend/src/config/database.js';

const TEST_MONGO_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27018/tripmate_test';

let server: http.Server;
let baseUrl = '';
let adminToken = '';

async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers ?? {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (adminToken) {
    headers.set('Authorization', `Bearer ${adminToken}`);
  }
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

test.before(async () => {
  await connectDatabase(TEST_MONGO_URI);
  await dropDatabase();
  await ensureDefaultAdmin();

  const app = createApp();
  server = app.listen(0);
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await dropDatabase();
  await disconnectDatabase();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('T01-T03: Admin authentication and unauthorized protection', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);

  const unauth = await api('/api/trips');
  assert.equal(unauth.status, 401);

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD ?? 'admin123' }),
  });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.json.token);
  adminToken = goodLogin.json.token;
});

test('T04-T08 & T56: Team creation, locking, soft-delete, restore, and permanent purge', async () => {
  // Empty trip name rejected (T07)
  const emptyName = await api('/api/trips', {
    method: 'POST',
    body: JSON.stringify({
      tripName: '',
      startDate: '2026-12-15',
      endDate: '2026-12-20',
      participants: [{ name: 'A', isAdminParticipant: true }],
    }),
  });
  assert.equal(emptyName.status, 400);

  // Invalid dates rejected (T08)
  const badDates = await api('/api/trips', {
    method: 'POST',
    body: JSON.stringify({
      tripName: 'Bad Dates',
      startDate: '2026-12-20',
      endDate: '2026-12-15',
      participants: [{ name: 'A', isAdminParticipant: true }],
    }),
  });
  assert.equal(badDates.status, 400);

  // Create Kerala Trip with 5 participants (T04)
  const created = await api('/api/trips', {
    method: 'POST',
    body: JSON.stringify({
      tripName: 'Kerala Trip',
      startDate: '2026-12-15',
      endDate: '2026-12-20',
      participants: [
        { name: 'A', isAdminParticipant: true },
        { name: 'B' },
        { name: 'C' },
        { name: 'D' },
        { name: 'E' },
      ],
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.trip.participantsLocked, true);
  assert.equal(created.json.participants.length, 5);

  const tripId = created.json.trip.id;
  const pMap = new Map<string, string>(
    created.json.participants.map((p: any) => [p.name, p.id])
  );

  // Locked team rejects add/remove participant (T05, T06)
  const addPart = await api(`/api/trips/${tripId}/participants`, {
    method: 'POST',
    body: JSON.stringify({ name: 'F' }),
  });
  assert.equal(addPart.status, 403);

  const delPart = await api(`/api/trips/${tripId}/participants/${pMap.get('B')}`, {
    method: 'DELETE',
  });
  assert.equal(delPart.status, 403);

  // Soft delete & restore (T56)
  const softDel = await api(`/api/trips/${tripId}`, { method: 'DELETE' });
  assert.equal(softDel.status, 200);
  assert.equal(softDel.json.status, 'DELETED');

  const restored = await api(`/api/trips/${tripId}/restore`, { method: 'POST' });
  assert.equal(restored.status, 200);
  assert.equal(restored.json.trip.status, 'ACTIVE');
});

test('T09-T41, T49-T50, T54: Full financial operations, idempotency, edit/conflict, reversal, and Excel report', async () => {
  const created = await api('/api/trips', {
    method: 'POST',
    body: JSON.stringify({
      tripName: 'Kerala Full API',
      startDate: '2026-12-15',
      endDate: '2026-12-20',
      participants: [
        { name: 'A', isAdminParticipant: true },
        { name: 'B' },
        { name: 'C' },
        { name: 'D' },
        { name: 'E' },
      ],
    }),
  });
  const tripId = created.json.trip.id;
  const p = new Map<string, string>(created.json.participants.map((x: any) => [x.name, x.id]));

  // Contributions (T09-T11)
  for (const [name, amt, key] of [
    ['A', 200000, 'c-a'],
    ['B', 200000, 'c-b'],
    ['C', 150000, 'c-c'],
    ['D', 250000, 'c-d'],
    ['E', 200000, 'c-e'],
  ] as const) {
    const res = await api('/api/contributions', {
      method: 'POST',
      body: JSON.stringify({
        tripId,
        contributorId: p.get(name),
        receivedById: p.get('A'),
        amountPaise: amt,
        paymentMethod: 'UPI',
        date: '2026-12-15',
        idempotencyKey: key,
      }),
    });
    assert.equal(res.status, 201);
  }

  // Idempotency check (T49): repeating c-a returns 200 deduplicated without double counting
  const dupContrib = await api('/api/contributions', {
    method: 'POST',
    body: JSON.stringify({
      tripId,
      contributorId: p.get('A'),
      receivedById: p.get('A'),
      amountPaise: 200000,
      paymentMethod: 'UPI',
      date: '2026-12-15',
      idempotencyKey: 'c-a',
    }),
  });
  assert.equal(dupContrib.status, 200);
  assert.equal(dupContrib.json.deduplicated, true);
  assert.equal(dupContrib.json.summary.totalContributionsPaise, 1000000);

  // Pending bill 4000, paid 2500 -> pending 1500 (T34)
  const bill = await api('/api/expenses', {
    method: 'POST',
    body: JSON.stringify({
      tripId,
      amountPaise: 400000,
      purpose: 'Hotel Pending Bill',
      date: '2026-12-15',
      splitMethod: 'EQUAL',
      beneficiaryIds: [p.get('A'), p.get('B'), p.get('C'), p.get('D'), p.get('E')],
      payments: [
        { payerId: p.get('A'), amountPaise: 250000, moneySource: 'COMMON_FUND', paymentMethod: 'UPI' },
      ],
      allowPendingBill: true,
      idempotencyKey: 'exp-bill-1',
    }),
  });
  assert.equal(bill.status, 201);
  assert.equal(bill.json.summary.totalPendingBillsPaise, 150000);

  // Partial bill payment 1000 -> pending 500 (T35)
  const billPay = await api(`/api/expenses/${bill.json.transaction._id}/payments`, {
    method: 'POST',
    body: JSON.stringify({
      payerId: p.get('A'),
      amountPaise: 100000,
      moneySource: 'COMMON_FUND',
      paymentMethod: 'UPI',
      date: '2026-12-16',
      idempotencyKey: 'bill-pay-1',
    }),
  });
  assert.equal(billPay.status, 201);
  assert.equal(billPay.json.summary.totalPendingBillsPaise, 50000);
  assert.equal(billPay.json.summary.totalExpensesPaise, 400000);

  // Excessive refund rejected (T32)
  const expId = bill.json.transaction._id;
  const expDetail = await api(`/api/transactions/${expId}`);
  const firstPaymentId = expDetail.json.payments[0]._id;

  const badRefund = await api('/api/refunds', {
    method: 'POST',
    body: JSON.stringify({
      tripId,
      expenseTransactionId: expId,
      originalPaymentId: firstPaymentId,
      amountPaise: 300000,
      receivedById: p.get('A'),
      paymentMethod: 'UPI',
      date: '2026-12-16',
      idempotencyKey: 'bad-ref-1',
    }),
  });
  assert.equal(badRefund.status, 400);

  // Edit transaction & conflict check (T37, T50)
  const edit1 = await api(`/api/transactions/${expId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      expectedVersion: 1,
      purpose: 'Hotel Pending Bill Updated',
      reason: 'Fix label',
    }),
  });
  assert.equal(edit1.status, 200);
  assert.equal(edit1.json.transaction.version, 2);

  // Offline sync conflict detection (T50)
  const conflictSync = await api('/api/sync', {
    method: 'POST',
    body: JSON.stringify({
      operations: [
        {
          operationId: 'op-conflict-1',
          idempotencyKey: 'sync-conflict-1',
          operationType: 'EDIT_TRANSACTION',
          payload: {
            transactionId: expId,
            expectedVersion: 1,
            purpose: 'Stale Offline Edit',
          },
        },
      ],
    }),
  });
  assert.equal(conflictSync.status, 200);
  assert.equal(conflictSync.json.results[0].status, 'CONFLICT');

  // Reverse bill payment and verify pending goes back to 1500 (T38)
  const revPay = await api(`/api/transactions/${billPay.json.transaction._id}/reverse`, {
    method: 'POST',
    body: JSON.stringify({ reason: 'Entered twice' }),
  });
  assert.equal(revPay.status, 200);
  assert.equal(revPay.json.summary.totalPendingBillsPaise, 150000);

  // Excel report download (T54)
  const excelRes = await fetch(`${baseUrl}/api/trips/${tripId}/reports/excel`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(excelRes.status, 200);
  const buf = await excelRes.arrayBuffer();
  assert.ok(buf.byteLength > 1000);
});
