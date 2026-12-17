# TripMate Automated Test Coverage

## Automated Verification Suites
- `tests/financial/financialEngine.test.ts`:
  - Parity verification between backend and frontend `financialEngine.ts`
  - Integer paise conversion and deterministic remainder distribution (`Rs.100 / 3`)
  - Complete Kerala Trip worked example (Steps 1–14: unequal contributions, common fund expenses, selected beneficiaries, restaurant split with tax, personal payment for group, personal loan & partial repayment, custody fund transfer, hotel refund, net participant balances, settlement suggestions, and final settled state)
  - Pending bills, partial bill payments, common fund advances, and personal-only expenses
- `tests/api/api.test.ts` (against live MongoDB 9.0):
  - Single-admin authentication and unauthorized rejection (T01–T03)
  - Team creation, validation, permanent locking against post-creation add/remove (T04–T08)
  - Soft-delete to Trash and restore (T56)
  - Contributions, idempotency deduplication (T09–T11, T49)
  - Pending bills, partial payments, and reversal (T34–T35, T38)
  - Refund validation against refundable payment limit (T32)
  - Optimistic concurrency edit and `/api/sync` conflict reporting (T37, T50)
  - Excel `.xlsx` export download (T54)
