# 04 — Frontend Rebuild Guide (design-doc aligned)

**Applies to:** the new `client/` folder described in `../mern-project-architecture-and-design.md`.

**Do not** port `Admin_Frontend` (Vue) or `User_Frontend` into the new app. Use them as screen references only. The prototype-patch version of this guide is in `archive/04_frontend_fix_guide.prototype.md`.

**Reference code:** `07_reference_fixes/client/`.

---

## Conventions

- React + Vite, `.jsx` for components, `.js` for plain modules.
- Plain CSS / CSS Modules. No MUI, shadcn, Tailwind, or component library.
- React Router for routes; one app with admin and employee areas.
- ES modules; `import.meta.env` for configuration.
- One API client. No component calls `fetch`/`axios` directly.
- One money formatter. Components render minor units from the API.
- Visual system: paper, teal, ink, vermilion; Space Grotesk + DM Sans; line icons.

---

## F0 — Scaffold

```text
client/
├── src/
│   ├── app/
│   │   ├── App.jsx
│   │   ├── router.jsx
│   │   └── providers.jsx
│   ├── components/
│   │   ├── ui/            # Button, Input, Select, Modal, Table, Badge, Toast, Spinner, Pagination
│   │   └── common/        # Navbar, Sidebar, PageHeader, ConfirmDialog, CurrencyText, EmptyState, ErrorBoundary
│   ├── features/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── employees/
│   │   ├── attendance/
│   │   ├── payroll/
│   │   ├── payslips/
│   │   ├── profile/
│   │   └── dashboard/
│   ├── hooks/
│   ├── lib/               # apiClient.js
│   ├── utils/             # formatCurrency, formatDate, status
│   ├── config/            # roles.js, navigation.js, env.js
│   ├── styles/            # tokens.css, global.css
│   └── main.jsx
├── .env.example
├── index.html
├── vite.config.js
└── package.json
```

`client/package.json` dependencies:

```json
{
  "dependencies": {
    "axios": "^1.7.0",
    "lucide-react": "^0.500.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.0.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.0",
    "vite": "^6.0.0",
    "vitest": "^3.0.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.0.0",
    "jsdom": "^25.0.0"
  }
}
```

`.env.example`:

```dotenv
VITE_API_BASE_URL=http://localhost:3500/api
```

**Verify:** `npm run dev` renders a shell; `npm run build` passes; no Vue dependency exists anywhere in `client/`.

---

## F1 — Design tokens and global CSS

Create `src/styles/tokens.css` exactly from the Design Doc:

```css
:root {
  --paper: #EFE8DD;
  --teal: #76ABAE;
  --ink: #303841;
  --vermilion: #FF5722;
  --vermilion-deep: #D93F0B;

  --radius-sm: 4px;
  --radius-md: 6px;
  --border: 1px solid var(--ink);
  --shadow-sm: 3px 3px 0 var(--ink);
  --shadow-md: 4px 4px 0 var(--ink);

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px;
  --space-4: 16px; --space-6: 24px; --space-8: 32px;

  --font-display: 'Space Grotesk', system-ui, sans-serif;
  --font-body: 'DM Sans', system-ui, sans-serif;
  --font-accent: Georgia, 'Times New Roman', serif;
}
```

Rules:

- Body background is `--paper`; default text is `--ink`.
- Teal is a secondary surface/selected state; vermilion is the single primary action or alert. Do not use all four colors equally.
- Buttons use `--shadow-sm`; important cards use `--shadow-md`; tables/forms stay flat.
- Money uses `font-variant-numeric: tabular-nums` and right alignment.
- No emoji icons. Use `lucide-react` with one stroke weight.
- Add a visible `:focus-visible` outline; respect `prefers-reduced-motion`.

Create global CSS with:

- reset/box-sizing;
- body font/color/background;
- `h1`–`h3` display font;
- `.card`, `.button-primary`, `.button-secondary`, `.button-ghost`, `.button-danger`;
- `.table` with tabular numbers;
- `.badge-*` using fill style for roles/status;
- `.page`, `.page-header`, `.stack`, `.grid`;
- print styles for payslips (`@media print` hides sidebar/shadows/colors).

**Verify:** a static token page shows all tokens; contrast check passes for body text; keyboard focus is visible on every control.

---

## F2 — API client

Create `src/lib/apiClient.js` using the reference implementation.

Rules:

- `baseURL = import.meta.env.VITE_API_BASE_URL`; fail loudly in dev if missing.
- `withCredentials: true` for httpOnly cookies.
- Response interceptor unwraps `{ success, data, meta }`; throws `ApiError` for failures.
- 401: try refresh **once**, then emit a session-expired event; do not loop.
- 403: throw a typed `ForbiddenError`; render the 403 page, do not log the user out.
- 422: preserve `details` for form fields.
- No component knows the API host or error envelope.

**Verify:** stop the server → one clear network error; expired access cookie → automatic refresh; wrong role → 403 screen; validation → field messages.

---

## F3 — Auth context and guards

Create `src/features/auth/AuthContext.jsx`:

```jsx
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | anonymous

  useEffect(() => {
    let alive = true;
    api.get('/users/me')
      .then((data) => { if (alive) { setUser(data.user); setStatus('ready'); } })
      .catch(() => { if (alive) { setUser(null); setStatus('anonymous'); } });
    return () => { alive = false; };
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setUser(data.user);
    setStatus('ready');
    return data.user;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } finally { setUser(null); setStatus('anonymous'); }
  };

  return <AuthContext.Provider value={{ user, status, login, logout, isAdmin: user?.role === ROLES.ADMIN }}>{children}</AuthContext.Provider>;
}
```

Create guards:

- `ProtectedRoute` — waits for `status`; redirects to `/login?next=...` when anonymous.
- `RoleGuard allow={[ROLES.ADMIN]}` — renders `UnauthorizedPage` (403) when the role is wrong.
- `MustChangePasswordGate` — redirects to `/change-password` when `user.mustChangePassword`.

Rules:

- Guards are convenience only. The server enforces every rule.
- Do not store tokens in `localStorage`.
- Do not trust `role` from a URL or client state for authorization decisions.

**Verify:** anonymous `/admin/employees` → login with `next`; employee `/admin/employees` → 403; must-change-password user cannot reach dashboard.

---

## F4 — Router and layouts

Use the route tree from the Design Doc:

```jsx
<Routes>
  <Route element={<PublicOnly />}>
    <Route path="/login" element={<LoginPage />} />
  </Route>

  <Route element={<ProtectedRoute />}>
    <Route path="/" element={<Navigate to="/dashboard" replace />} />
    <Route path="/dashboard" element={<DashboardRedirect />} />
    <Route path="/change-password" element={<ChangePasswordPage />} />
    <Route path="/profile" element={<ProfilePage />} />

    {/* Employee */}
    <Route path="/attendance" element={<MyAttendancePage />} />
    <Route path="/payslips" element={<MyPayslipsPage />} />
    <Route path="/payslips/:id" element={<PayslipDetailsPage />} />

    {/* Admin */}
    <Route element={<RoleGuard allow={[ROLES.ADMIN]} />}>
      <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
      <Route path="/admin/users" element={<UsersPage />} />
      <Route path="/admin/employees" element={<EmployeesPage />} />
      <Route path="/admin/employees/new" element={<CreateEmployeePage />} />
      <Route path="/admin/employees/:id" element={<EmployeeDetailsPage />} />
      <Route path="/admin/attendance" element={<AttendanceReviewPage />} />
      <Route path="/admin/payroll" element={<PayrollRunsPage />} />
      <Route path="/admin/payroll/:runId" element={<RunDetailsPage />} />
      <Route path="/admin/payslips" element={<AllPayslipsPage />} />
      <Route path="/admin/settings" element={<SettingsPage />} />
      <Route path="/admin/audit" element={<AuditLogPage />} />
    </Route>
  </Route>

  <Route path="/unauthorized" element={<UnauthorizedPage />} />
  <Route path="*" element={<NotFoundPage />} />
</Routes>
```

Layouts:

- `AuthLayout` — centered card on paper; login/change-password.
- `DashboardLayout` — sidebar + topbar + content; role-aware navigation from `config/navigation.js`; mobile drawer.
- `PageHeader` — title + description + one primary action.

Rules:

- `/` redirects; unknown routes render 404; `/unauthorized` is a real page.
- Navigation items and route guards share `config/navigation.js`; do not duplicate allowed roles.
- Direct links and refresh must work for every route.

**Verify:** `/` → dashboard; `/nonsense` → 404; refresh on `/admin/payroll/:runId` works; sidebar hides admin items for `user`.

---

## F5 — Login and session UX

```jsx
const [email, setEmail] = useState('');
const [password, setPassword] = useState('');
const [error, setError] = useState('');
const [loading, setLoading] = useState(false);

async function onSubmit(e) {
  e.preventDefault();
  setError('');
  setLoading(true);
  try {
    const user = await login(email.trim().toLowerCase(), password);
    const next = new URLSearchParams(location.search).get('next') || '/dashboard';
    navigate(user.mustChangePassword ? '/change-password' : next, { replace: true });
  } catch (err) {
    setError(err.code === 'INVALID_CREDENTIALS' ? 'Invalid email or password.' : err.message);
  } finally {
    setLoading(false);
  }
}
```

Rules:

- Inline error, no alert; generic credential error.
- Disable submit while loading; keep the button width stable.
- No `onMounted` token check; `AuthProvider` owns session restore.
- Session-expired screen explains what happened and links to login with `next`.

**Verify:** wrong credentials → inline error; valid → `next` page; refresh → still logged in; logout → login.

---

## F6 — Admin employees

Feature files:

```text
features/employees/
├── api/employee.api.js
├── hooks/useEmployees.js
├── components/EmployeeTable.jsx
├── components/EmployeeForm.jsx
├── pages/EmployeesPage.jsx
├── pages/CreateEmployeePage.jsx
├── pages/EmployeeDetailsPage.jsx
└── index.js
```

Rules:

- Fetch through `employee.api.js`; no direct axios in pages.
- Server-side pagination/search; debounce search 250 ms.
- Create/update forms validate on the client, then map server `422 details` to fields.
- Salary input is displayed in pesos but converted **once** to minor units before POST; display uses `CurrencyText`.
- Do not send `role` in employee payloads.
- Bank details are masked by default; reveal is an explicit audited action.
- After create/edit, navigate to `/admin/employees` (or the detail page) using route helpers, not string guesses.

**Verify:** create with empty `workDays` → inline error, no request; duplicate employee number → field error; list search with missing fields does not crash; refresh on detail works; no password/bank in list payload.

---

## F7 — Admin attendance

```text
features/attendance/
├── api/attendance.api.js
├── hooks/useAttendance.js
├── components/AttendanceTable.jsx
├── components/AttendanceForm.jsx
├── components/ApprovalDialog.jsx
└── pages/AttendanceReviewPage.jsx
```

Rules:

- Filter by `dateKey`/range, employee, status.
- Use named fields (`date`, `timeIn`, `timeOut`, `breakMinutes`), never positional arrays.
- Show `pending`, `approved`, `rejected` badges; approval is a `ConfirmDialog`.
- Display minutes for late/UT/OT/night diff. Do not compute money in the component.
- If a period is locked, hide/disable edit and explain why (`409 PAYROLL_LOCKED`).
- Use the status helper (`utils/status.js`) so badges match dashboards.

**Verify:** submit twice → one record; approve → badge changes; locked period → disabled edit; mobile table scrolls or stacks.

---

## F8 — Admin payroll runs

```text
features/payroll/
├── api/payroll.api.js
├── hooks/usePayrollRuns.js
├── components/PayrollRunTable.jsx
├── components/RunStatusBadge.jsx
├── components/RunTotalsCard.jsx
├── components/PayslipTable.jsx
├── pages/PayrollRunsPage.jsx
├── pages/RunDetailsPage.jsx
└── index.js
```

Rules:

- Runs are keyed by `runId`, never by a month label.
- Show status badges `draft`, `calculated`, `approved`, `paid`.
- Actions follow the lifecycle:
  - `draft` → Calculate
  - `calculated` → Approve (confirm dialog with totals + employee count)
  - `approved` → Mark paid
  - `approved`/`paid` → read-only; corrections are future adjustments
- Render server totals (`grossMinor`, `deductionsMinor`, `netMinor`, `employeeCount`). Do not sum line items in the browser.
- Before approve, show a summary: period, employee count, gross, deductions, net.
- After approve, refresh the run; do not optimistically flip the badge without server confirmation.

**Verify:** copy `/admin/payroll/:runId` into a new tab → loads; approve twice → error; approved run has no edit controls; totals equal the API.

---

## F9 — Payslips (employee and admin)

```text
features/payslips/
├── api/payslip.api.js
├── components/PayslipCard.jsx
├── components/PayslipBreakdown.jsx
├── pages/MyPayslipsPage.jsx
├── pages/PayslipDetailsPage.jsx
├── pages/AllPayslipsPage.jsx
└── index.js
```

Rules:

- Employee sees only `/api/payslips/me`; admin can filter by run/employee.
- Payslip detail shows earnings, deductions, gross, net, period, status, and a download button.
- Use `CurrencyText` for every amount; right-align and use tabular numbers.
- Style like a printed slip: paper surface, thin charcoal rules, net pay as the single emphasized figure.
- Add print CSS; the PDF endpoint is the canonical download.
- Never show bank details.
- Cross-employee links must not be guessable; the server returns 404/403.

**Verify:** employee A cannot open B's payslip; PDF matches the snapshot after a salary change; print preview has no sidebar/shadow/colors.

---

## F10 — Employee dashboard and self-service

```text
features/dashboard/pages/EmployeeDashboardPage.jsx
features/attendance/pages/MyAttendancePage.jsx
features/payslips/pages/MyPayslipsPage.jsx
features/profile/pages/ProfilePage.jsx
```

Rules:

- `DashboardRedirect` sends `admin` → `/admin/dashboard`, `user` → `/dashboard` (employee view) or a single `/dashboard` that renders by role.
- Employee dashboard: latest payslip, attendance summary, pending items.
- Own attendance: submit pending record; cannot approve.
- Profile: edit contact details only; salary/position/bank are read-only with a “request change” note.
- No admin-only route is reachable by URL.

**Verify:** employee sees no admin nav; direct `/admin/payroll` → 403; own attendance/payslip only.

---

## F11 — Shared components and feedback

Build these once:

| Component | Rule |
|---|---|
| `Button` | variants `primary`, `secondary`, `ghost`, `danger`; loading/disabled; one primary per view |
| `Input`, `Select`, `DatePicker` | label, hint, error, `aria-describedby` |
| `Modal` / `ConfirmDialog` | `role="dialog"`, `aria-modal`, focus trap, `Esc`, restore focus |
| `Table` | responsive scroll, `tabular-nums`, right-aligned money |
| `Badge` | role/status fill styles; no extra hues |
| `CurrencyText` | takes minor units; uses one formatter; never formats in pages |
| `EmptyState` | explains what to do next, not just “No data” |
| `Skeleton` / `Spinner` | loading states for every fetch |
| `Toast` | success/error; no fake success |
| `ErrorBoundary` | catches render errors; offers reload |

Rules:

- Loading, empty, error, and forbidden are **separate** states. Do not render an empty table for a 401/403.
- Forms show inline field errors; toasts are for outcomes, not validation.
- Destructive actions always use `ConfirmDialog` with a summary.

**Verify:** keyboard-only pass on login, employee form, approve run, delete/deactivate; screen reader labels exist; no layout shift on load.

---

## F12 — Design polish, performance, and cleanup

- Apply the Design Doc's retro/editorial direction on every page. The prototype's dark navy/emoji UI is not the target.
- Use the layout rhythm: page title + description, strong alignment, varied card importance, occasional dividers/asymmetry.
- Lazy-load admin routes (`React.lazy` + `Suspense`) to keep the initial bundle small.
- Remove unused chart libraries; if charts are used, pick one.
- Add `index.html` title/description/favicon consistent with the product.
- Add `README.md` with setup, env, scripts, roles, and the design link.
- Add Vitest + Testing Library tests for guards, money formatting, and one feature hook.

**Verify:** production build has no >500 kB warning (or a documented exception); no console errors; Lighthouse accessibility pass for key pages; print payslip is clean.

---

## F13 — Frontend verification checklist

- [ ] `client/` is React + Vite; no Vue files, Vue Router, or Vue dependencies.
- [ ] One API client; no hardcoded hosts; `withCredentials` works.
- [ ] 401 refreshes once then redirects; 403 renders 403; 422 maps to fields.
- [ ] `/` redirects; unknown route renders 404; refresh works on every route.
- [ ] Admin and employee areas both exist; role guards match the server matrix.
- [ ] Employee cannot open another employee's payslip/attendance.
- [ ] Money is rendered from minor units only; no client-side payroll math.
- [ ] Payroll run status/actions follow `draft → calculated → approved → paid`.
- [ ] Attendance approval is explicit; locked periods are read-only.
- [ ] Every fetch has loading/empty/error/forbidden states.
- [ ] Modals trap focus, close on `Esc`, and restore focus.
- [ ] UI uses paper/teal/ink/vermilion, Space Grotesk/DM Sans, line icons, tabular money.
- [ ] Payslip print/PDF is clean and uses the stored snapshot.
- [ ] `npm run build` and tests pass.
