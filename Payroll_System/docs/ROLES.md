# Roles and permissions

Two roles exist: `admin` and `user` (employee). Roles are strings from
`shared/constants/roles.js`; there is no `superadmin` and no numeric role.

Client guards are **convenience only**. The server route guard and service checks are the
security boundary.

| Action | Admin | User | Enforced by |
|---|:---:|:---:|---|
| Log in, refresh, log out | ✓ | ✓ | `/api/auth/*`; `authenticate` on logout |
| Change own password | ✓ | ✓ | `PATCH /api/users/me/password` → `auth.service.changePassword` |
| View own identity/profile | ✓ | ✓ | `GET /api/users/me` → `authenticate`; no `:id` parameter |
| Edit own contact details | ✓ (if linked) | ✓ | `PATCH /api/employees/me`; contact fields only |
| View all users | ✓ | ✗ | `user.routes.js` admin guard |
| Create accounts, change roles/status | ✓ | ✗ | `user.routes.js`; `lastActiveAdmin` check in `user.service.js` |
| Create/edit/deactivate employees | ✓ | ✗ | Phase 03 employee router (`authorize(admin)`) |
| Edit salary, position, bank | ✓ | ✗ | Phase 03 employee service; salary/bank audit |
| Submit own attendance | ✓ (if linked) | ✓ | Phase 04 `/attendance/me`; `employeeId` from `req.user` |
| Approve/reject/override attendance | ✓ | ✗ | Phase 04 admin attendance router |
| View all attendance | ✓ | own only | Phase 04 admin router; employee routes filter by `req.user.employeeId` |
| Create/close pay periods | ✓ | ✗ | Phase 05 admin router |
| Create/calculate/approve/pay runs | ✓ | ✗ | Phase 05 admin router; lifecycle service |
| View all payslips | ✓ | own only | Phase 05 admin router; employee routes filter by ownership |
| Download own payslip | ✓ | ✓ | Phase 05 payslip route; ownership check |
| Manage settings/tax/contributions | ✓ | ✗ | Phase 04 settings router |
| View audit logs | ✓ | ✗ | Phase 08/09 audit router |
| Admin dashboard | ✓ | ✗ | Phase 09 dashboard route |
| Employee dashboard | ✓ (own) | ✓ (own) | Phase 09 dashboard service |

## Enforcement rules

1. Every protected router calls `authenticate` before `authorize(...roles)`.
2. Ownership is checked in the service. Cross-employee access returns `404` rather than
   revealing that a record exists.
3. Employee routes derive `employeeId` from `req.user`, never from a body or query value.
4. `role` is never accepted from a self-service payload; only an admin can change it.
5. The last active admin cannot be demoted or deactivated (`409 LAST_ADMIN`).
6. The client hides navigation and renders 403 pages, but never replaces server checks.
