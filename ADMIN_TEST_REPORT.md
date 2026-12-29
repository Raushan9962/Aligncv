# AlignCV – Super Admin Dashboard Test Report

## 1. Test Coverage Overview
- **Automated RBAC & Admin API Suite (`test_super_admin_100plus.mjs`):** **105 / 105 PASS**
- **Browser UI Verification (`audit_admin_browser.mjs`):** **PASS** (All **22** sidebar views rendered, navigated, dark mode toggled, mobile `390x844` responsive check passed, `0` console errors, `0` HTTP errors)

## 2. Verified Admin Modules & Roles
1. **Role Matrix Verified:**
   - `super_admin` (`*`): Full access (Admin Management, Provider Config, Platform Settings, User Deletion, CSV Exports, Support Resume Inspection).
   - `admin`: Overview, Live Users, User Mgmt (status/plans/credits/notify), Plans, Payments, Reports; strictly blocked (`403`) from Admins role changes, Platform Settings, Provider mutations, and User deletion.
   - `support_admin`: User detail inspection, credit resets, direct notifications, audited resume inspection (blocked from `payments`, `expenses`, `plans`, user status mutations).
   - `analytics_admin`: Read-only Overview, Live Users, Expenses, API Usage, CSV exports (blocked from mutating users/plans or inspecting private resumes).
   - `user`: Blocked (`403`) from all `/api/admin/*` endpoints.
2. **Real Telemetry Verification:** Overview metrics (`totalUsers`, `idleRegisteredUsers`, `onlineUsers`, `totalResumes`, `totalJobsDiscovered`, `totalApplications`, `totalRevenueUsd`) asserted against exact SQLite table queries.
3. **Privacy & Audit Enforcement:** API keys masked on `/api/admin/providers`; SMTP credentials and email bodies omitted from `/api/admin/emails`; inspecting private resume text via `/api/admin/resumes/:id/inspect` requires a 5+ character audit reason and writes to `admin_audit_logs`.
4. **Online Timeout:** Sessions inactive for >15 minutes drop cleanly from `onlineUsers` on `/api/admin/live` and `/api/admin/overview`.
