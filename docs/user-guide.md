# TripMate User & Admin Quick Guide

1. **Login**: Open TripMate and sign in with the single administrator credentials (`ADMIN_USERNAME` / `ADMIN_PASSWORD` in `backend/.env`; change before production).
2. **Create Team**: Click **CREATE NEW TRIP**, add trip dates and all participants, select who is the Admin participant, and confirm creation. Membership is locked immediately after creation.
3. **Add Record**: Use **+ ADD RECORD** and choose from the 6 primary types: **Expense**, **Contribution**, **Loan**, **Repayment**, **Fund Transfer**, or **Refund**.
4. **Additional Expense Options**: Expand **Additional Options** on the Expense form for **Multiple Payers**, **Pending / Partially Paid Bills**, **Restaurant Bill Details** (base food + split extra charges), or **Notes**.
5. **Participant Perspective**: Open **View Participants** → **View Details** to inspect any participant's contributions, personal payments, expense share breakdown, group receive/pay balance, and separate personal loans/advances.
6. **Settlement & Reports**: Use **Settlement** to review suggested group payouts and separate personal loan settlements, then record confirmed settlements. Use **Reports** to export PDF or Excel reports.
7. **Team Deletion & Recovery**: Deleting a team from **Trip Settings** moves it to **Trash** (after offering a JSON backup export) and can be restored from **Profile → Trash**, or permanently purged with exact name confirmation.
