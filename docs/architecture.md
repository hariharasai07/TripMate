# TripMate Architecture

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, Zustand, IndexedDB (`idb`), Service Worker, `jsPDF` + `jspdf-autotable`, `ExcelJS`.
- **Backend**: Node.js, Express, TypeScript, Mongoose, Zod, `bcryptjs`, `jsonwebtoken`, `ExcelJS`.
- **Financial Engine**: Pure integer-paise calculation engine shared identically between `backend/src/utils/financialEngine.ts` and `frontend/src/utils/financialEngine.ts`.
- **Accounting Invariant**: `Remaining Common Fund + Outstanding Fund Advances - Pending Bills === Sum(Participant Group Balances)`.
- **Offline Sync**: Local IndexedDB stores cached trips/bundles and an ordered `syncQueue` with UUID idempotency keys (`idempotencyKey`) and optimistic concurrency (`expectedVersion`) conflict detection.
