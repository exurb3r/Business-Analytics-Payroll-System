# 04 — Frontend Fix Guide (step by step)

Paths are relative to `Business Analytics Prototype/Admin_Frontend/`. Apply after the backend contract in `05` is in place (or keep both old and new endpoints during the transition).

---

## F0 — Environment and one API client (P2-01)

### F0.1 Add `.env`

```dotenv
VITE_API_BASE_URL=http://localhost:3500/api/v1
```

Commit `.env.example` with the same key and a placeholder value. Never hardcode a host in a component again.

### F0.2 Create `src/api/client.js`

```js
const BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3500/api/v1';

export class ApiError extends Error {
  constructor(code, message, details, status) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

let unauthorizedHandler = () => {};
export function onUnauthorized(fn) { unauthorizedHandler = fn; }

async function request(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',                 // cookie-based auth
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    throw new ApiError('NETWORK_ERROR', 'Cannot reach the server', undefined, 0);
  }

  const text = await res.text();
  const payload = text ? JSON.parse(text) : null;

  if (!res.ok) {
    if (res.status === 401) unauthorizedHandler();
    const err = payload?.error || {};
    throw new ApiError(
      err.code || `HTTP_${res.status}`,
      err.message || 'Request failed',
      err.details,
      res.status
    );
  }
  return payload;
}

export const api = {
  get:  (p, o)       => request(p, { ...o, method: 'GET' }),
  post: (p, body, o) => request(p, { ...o, method: 'POST', body }),
  put:  (p, body, o) => request(p, { ...o, method: 'PUT', body }),
  patch:(p, body, o) => request(p, { ...o, method: 'PATCH', body }),
  del:  (p, o)       => request(p, { ...o, method: 'DELETE' }),
};
```

If you keep bearer tokens instead of cookies, add `Authorization` here only — never in individual components — and keep the token in memory or a short-lived cookie.

**Verify:** disable the backend → the UI shows a single "Cannot reach the server" error instead of nine `Failed to fetch` logs.

---

## F1 — Auth store and router

### F1.1 Create `src/stores/auth.js` (P1-25)

The current `src/utils/auth.js` imports `../stores/auth`, which does not exist. Create the store and delete the duplicate auth logic.

```js
import { reactive, computed } from 'vue';
import { api, onUnauthorized } from '../api/client';

const state = reactive({
  user: null,
  ready: false,
});

let restorePromise = null;

async function restore() {
  if (state.ready) return state.user;
  if (!restorePromise) {
    restorePromise = api.get('/auth/me')
      .then((data) => { state.user = data.user; return state.user; })
      .catch(() => { state.user = null; return null; })
      .finally(() => { state.ready = true; });
  }
  return restorePromise;
}

async function login(email, password) {
  const data = await api.post('/auth/login', { email, password });
  state.user = data.user;
  state.ready = true;
  return state.user;
}

async function logout() {
  try { await api.post('/auth/logout'); } catch { /* ignore */ }
  state.user = null;
}

onUnauthorized(() => {
  state.user = null;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  if (!window.location.pathname.startsWith('/login')) {
    window.location.assign(`/login?next=${next}`);
  }
});

export const auth = {
  state,
  isAuthenticated: computed(() => Boolean(state.user)),
  restore,
  login,
  logout,
};
```

If you keep `localStorage` for the interim, store only `user` (non-sensitive) and never the password or a long-lived token.

### F1.2 Rewrite the router (P0-08, P2-22)

```js
import { createRouter, createWebHistory } from 'vue-router';
import { auth } from '../stores/auth';

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/login', name: 'login', component: () => import('../views/Login.vue'), meta: { public: true } },
  {
    path: '/',
    component: () => import('../layout/AppLayout.vue'),
    children: [
      { path: 'dashboard', name: 'dashboard', component: () => import('../views/Dashboard.vue') },
      { path: 'employees', name: 'employees', component: () => import('../views/EmployeesList.vue') },
      { path: 'employees/new', name: 'employee-create', component: () => import('../views/AddEmployee.vue') },
      { path: 'employees/:employeeId/edit', name: 'employee-edit', component: () => import('../views/EditEmployee.vue'), props: true },
      { path: 'employees/:employeeId/payrolls', name: 'payrolls', component: () => import('../views/Middlepage.vue'), props: true },
      { path: 'employees/:employeeId/payrolls/:periodKey', name: 'payroll-detail', component: () => import('../views/PayrollView.vue'), props: true },
      { path: 'attendance', name: 'attendance', component: () => import('../views/Attendance.vue') },
      { path: 'manual-entry', name: 'manual-entry', component: () => import('../views/ManualAttendance.vue'), meta: { devOnly: true } },
      { path: 'calendar', name: 'calendar', component: () => import('../views/Calendar.vue') },
      { path: 'reports', name: 'reports', component: () => import('../views/Reports.vue') },
      { path: 'notifications', name: 'notifications', component: () => import('../views/Notifications.vue') },
      { path: 'settings', name: 'settings', component: () => import('../views/Settings.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFound.vue') },
];

const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async (to) => {
  const user = await auth.restore();

  if (to.meta.public) {
    if (user && to.name === 'login') {
      return { name: 'dashboard' };
    }
    return true;
  }

  if (!user) {
    return { name: 'login', query: { next: to.fullPath } };
  }

  if (to.meta.devOnly && !import.meta.env.DEV) {
    return { name: 'dashboard' };
  }

  return true;
});

export default router;
```

Create `src/views/NotFound.vue` with a link back to `/dashboard`. Add `meta.devOnly` to the manual-entry route and hide the sidebar link outside development.

**Verify:** open `/` → redirects to `/dashboard`; open `/nonsense` → 404 page; log out and open `/employees` → login with `next=/employees`; log in → lands on `/employees`.

---

## F2 — Login page

Replace the raw `fetch` in `Login.vue`:

```js
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { auth } from '../stores/auth';

const router = useRouter();
const route = useRoute();
const email = ref('');
const password = ref('');
const error = ref('');
const loading = ref(false);

async function handleLogin() {
  error.value = '';
  loading.value = true;
  try {
    await auth.login(email.value.trim().toLowerCase(), password.value);
    const next = typeof route.query.next === 'string' ? route.query.next : '/dashboard';
    router.replace(next);
  } catch (err) {
    error.value = err.status === 401 ? 'Invalid email or password.' : err.message;
  } finally {
    loading.value = false;
  }
}
```

Remove the `onMounted` token check — the router guard now owns redirects. Remove `lang="ts"` (or add TS tooling; see F9.2).

**Verify:** wrong credentials → inline error, no navigation; valid → the page in `next`; refresh → still logged in (`/auth/me`).

---

## F3 — Employees list

1. Fetch through the client:

```js
const employees = ref([]);
const loading = ref(false);
const error = ref('');
const page = ref(1);
const total = ref(0);
const limit = 20;

async function fetchEmployees() {
  loading.value = true; error.value = '';
  try {
    const data = await api.get(`/employees?page=${page.value}&limit=${limit}`);
    employees.value = data.items;
    total.value = data.total;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
```

2. Make search null-safe even if the API changes (P1-10):

```js
const q = search.value.trim().toLowerCase();
const row = [
  `${e.firstname ?? ''} ${e.lastname ?? ''}`,
  e.email ?? '',
  e.position ?? '',
].join(' ').toLowerCase();
return row.includes(q);
```

3. Navigate by **id**, not email (P1-09):

```js
const openEdit = (emp) => router.push({ name: 'employee-edit', params: { employeeId: emp._id } });
const openPayroll = (emp) => router.push({ name: 'payrolls', params: { employeeId: emp._id } });
```

4. Add pagination controls bound to `page`/`total`; debounce the search input by 250 ms.

**Verify:** search with an employee missing `position` does not blank the table; Edit and View Payroll open the correct employee after a refresh.

---

## F4 — Add / Edit employee

### F4.1 Shared form validation

```js
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

function validate(form) {
  const errors = [];
  for (const key of ['firstname','lastname','username','email','contactNum','address','position']) {
    if (!String(form[key] ?? '').trim()) errors.push(`${key} is required`);
  }
  if (!(Number(form.basicPay) > 0)) errors.push('basicPay must be greater than 0');
  if (!Array.isArray(form.workingDays) || form.workingDays.length === 0) errors.push('Select at least one working day');
  for (const key of ['timeIn','timeOut','breakStart','breakEnd']) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form[key] ?? '')) errors.push(`${key} must be a valid time`);
  }
  if (form.timeIn >= form.timeOut) errors.push('Time out must be after time in (same-day shift)');
  if (form.breakStart >= form.breakEnd) errors.push('Break end must be after break start');
  return errors;
}
```

Decide once whether `contactPerson`/`contactPersonNum` are optional; mirror the backend. If optional, label them clearly and allow empty.

### F4.2 Fix the redirect (P0-06, P0-07)

In `AddEmployee.vue`:

```js
await api.post('/employees', {
  ...form.value,
  email: form.value.email.trim().toLowerCase(),
  basicPay: Number(form.value.basicPay),
  workingDays: form.value.workingDays,        // strings; the API normalizes
});
router.push({ name: 'employees' });           // was { name: 'Employees' }
```

In `EditEmployee.vue`:

```js
const props = defineProps({ employeeId: { type: String, required: true } });

const { data: employee } = await api.get(`/employees/${props.employeeId}`);
// ...populate form...
await api.patch(`/employees/${props.employeeId}`, payload);
router.push({ name: 'employees' });
```

Remove `email` from the edit payload unless the backend explicitly supports email changes (it currently ignores it, which is a silent no-op).

**Verify:** add an employee → toast + navigation to `/employees` with no Vue Router warning in the console; edit → same; `workingDays: []` → inline error, no request.

---

## F5 — Payroll list and detail

### F5.1 Payroll list (P1-09)

`Middlepage.vue` should take `employeeId` as a prop/param and fetch its own display data:

```js
const props = defineProps({ employeeId: { type: String, required: true } });
const employee = ref(null);
const payrolls = ref([]);

onMounted(async () => {
  try {
    const [emp, list] = await Promise.all([
      api.get(`/employees/${props.employeeId}`),
      api.get(`/employees/${props.employeeId}/payrolls`),
    ]);
    employee.value = emp;
    payrolls.value = list;
  } catch (err) {
    error.value = err.message;
  }
});

const openPayroll = (p) => router.push({
  name: 'payroll-detail',
  params: { employeeId: props.employeeId, periodKey: p.periodKey },
});
```

No `encodeURIComponent`, no name/rate in the query (P0-09).

### F5.2 Payroll detail

```js
const props = defineProps({
  employeeId: { type: String, required: true },
  periodKey: { type: String, required: true },
});

onMounted(async () => {
  try {
    payroll.value = await api.get(`/employees/${props.employeeId}/payrolls/${props.periodKey}`);
  } catch (err) {
    if (err.status === 404) notFound.value = true;
    else error.value = err.message;
  }
});
```

Route: `/employees/:employeeId/payrolls/:periodKey` — `YYYY-MM` needs no encoding, survives refresh, and is copy-paste stable.

### F5.3 Stop recomputing totals in the browser (P1-12)

Delete `totalLess()`, `totalAdd()`, `afterLess()`, `afterAdd()`, `totalDeduct()` from `PayrollView.vue`. Render the server's `grossPay`, `netPay`, and line items directly. If the server does not send a total, fix the server — do not create a second calculator.

Add one shared formatter:

```js
// src/utils/format.js
export const formatCurrency = (value) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
    .format(Number(value || 0));

export const formatPeriod = (periodKey) => {
  const [year, month] = periodKey.split('-').map(Number);
  return new Date(year, month - 1, 1)
    .toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
};
```

**Verify:** copy the payroll detail URL into a new tab → loads; change the URL period to another month → loads the correct record; totals match the API response exactly.

---

## F6 — Dashboard and attendance

### F6.1 Fetch once (P2-19)

`Dashboard.vue` currently fetches `/dashboard` and `DashboardCharts.vue` fetches it again. Fetch once in `Dashboard.vue` and pass props:

```vue
<DashboardCharts :weekly="data.weekly" :today="data.today" />
```

Remove the `onMounted(fetchDashboard)` from `DashboardCharts.vue`.

### F6.2 Fix the donut partition (P1-05)

The dashboard response should give a partition. If the backend is not yet updated, derive it client-side without double counting:

```js
const donut = computed(() => [
  Math.max(0, today.value.present - today.value.late - today.value.overtime - today.value.undertime),
  today.value.late,
  today.value.absent,
  today.value.noRecord ?? 0,
]);
```

The four slices must sum to headcount. Overtime/undertime remain their own counters, not slices.

### F6.3 One status helper (P1-06)

```js
// src/utils/status.js
export function deriveStatus(log) {
  if (log.absent) return { labels: ['Absent'], tone: 'absent' };
  const labels = [];
  if (log.lateMinutes > 0) labels.push('Late');
  if (log.undertimeMinutes > 0) labels.push('Undertime');
  if (log.overtimeMinutes > 0) labels.push('Overtime');
  if (labels.length === 0) labels.push('On time');
  return { labels, tone: labels[0].toLowerCase() };
}
```

Use it in `Dashboard.vue` and `Attendance.vue`; render every label as a badge. Remove the competing `getStatus` implementations.

### F6.4 Money in attendance

Use the stored `grossDayPay` from the API, not a local `basicPay / workingDays` calculation. Remove the `perMin` block.

### F6.5 Filters

Use `dateKey` strings:

```js
const query = dateFilter.value === 'custom' ? `?date=${selectedDate.value}` : '';
const rows = await api.get(`/attendance${query}`);
```

**Verify:** Dashboard and Attendance show the same status badges for the same employee-day; the donut total equals the employee count; the modal's day total equals the payroll day amount.

---

## F7 — Replace Test Data with Manual Attendance (P1-23)

1. Rename `TestData.vue` → `ManualAttendance.vue`.
2. Route: `manual-entry`, `meta.devOnly`, hidden from the sidebar in production.
3. Use the authenticated endpoint and an object body:

```js
await api.post('/attendance', {
  employeeId: form.employeeId,
  date: form.date,
  timeIn: form.absent ? null : form.timeIn,
  timeOut: form.absent ? null : form.timeOut,
  breakStart: form.absent ? null : form.breakStart,
  breakEnd: form.absent ? null : form.breakEnd,
  isAbsent: form.absent,
});
```

4. Add a confirmation dialog: "This will create/overwrite the attendance record for {date} and recompute payroll."
5. Remove `/test/addData` from the frontend entirely.

**Verify:** submitting twice updates instead of duplicating; an anonymous session cannot reach the page (guard) or the endpoint (401).

---

## F8 — Mock pages

Choose one honest behavior per page.

| Page | Current | Do this |
|---|---|---|
| `Reports.vue` | Hardcoded charts and stats | Add `GET /api/v1/reports/attendance?from=&to=` and bind; until then render a persistent `DemoDataBanner` and disable period buttons that do not change real data |
| `Notifications.vue` | In-memory `useNotifications` | Wire to `/notifications`; remove the module-level mock or keep it behind `DEMO=true` |
| `Settings.vue` | Fake `setTimeout` save/password/backup | Implement `PATCH /auth/me`, `POST /auth/password`; disable backup/export with a "Not available" tooltip until implemented |
| `Calendar.vue` | Hardcoded holiday copy | Fetch `/calendar/holidays?year=`; delete the local maps |

**Verify:** no page claims "saved" without a request; a network failure shows an error, not a success toast.

---

## F9 — Cleanup, build, and quality

### F9.1 Tailwind (P2-13)

`src/style.css` mixes v4 and v3:

```css
@import "tailwindcss";
@tailwind base;        /* remove */
@tailwind components;  /* remove */
@tailwind utilities;   /* remove */
```

Keep whichever major `package.json` resolves (currently `tailwindcss@4` + `@tailwindcss/vite@4`).

### F9.2 Source hygiene (P2-14, P2-15)

- Remove the leading ` ```vue ` line from `TopBar.vue:1`.
- Remove `lang="ts"` from `Login.vue`, `SideBar.vue`, `Reports.vue`, `Settings.vue` **or** add `typescript` + `vue-tsc` and real types. Do not leave a half-TS project.
- Delete `SignUp.vue` (broken `<<template>`, dead `/userRegister/addUser`) or rebuild it against `/auth`.
- Delete `src/utils/auth.js` (broken import, unused).

### F9.3 Dead files (P2-16, P2-17)

Delete or implement:

- `src/components/StatCard.vue` (0 B)
- `src/components/SignUp.vue` (broken)
- `src/utils/auth.js` (broken import)
- `src/data/data.json` (unused duplicate holidays)
- backend `system_data/withHoldingTax.js` (0 B) and `routes/system.js` (0 B)

### F9.4 Performance (P2-18)

```bash
npm uninstall chart.js vue-chartjs recharts
```

Only ApexCharts is used. Then lazy-load routes (already in F1.2) and lazy-load the chart component:

```js
const DashboardCharts = defineAsyncComponent(() => import('../components/DashboardCharts.vue'));
```

Target: initial JS below 300 kB gzip; no Vite chunk warning.

### F9.5 Accessibility (P2-20)

- Replace `<div @click>` stat cards with `<button type="button">`.
- Add a shared `Modal.vue`: `role="dialog"`, `aria-modal="true"`, `@keydown.esc`, focus trap, restore focus on close.
- Replace emoji status icons with `lucide-vue-next` (already installed).
- Ensure every input has a `<label for>`.

**Verify:** keyboard-only navigation reaches every stat card and closes modals with Escape; axe DevTools shows no critical violations.

---

## F10 — Frontend verification checklist

- [ ] `npm run build` passes with no Vue Router warnings.
- [ ] `/` → `/dashboard`.
- [ ] Unknown URL → 404 page.
- [ ] Login → dashboard; refresh stays logged in; logout → login.
- [ ] Expired/invalid session on any page → login with `next`, not a blank page.
- [ ] Add Employee → success → list (no `"Employees"` warning).
- [ ] Edit Employee by id → update → list.
- [ ] Search works with missing optional fields.
- [ ] Payroll list → detail → refresh → same record.
- [ ] Payroll detail totals equal the API response (no client recalculation).
- [ ] Dashboard and Attendance agree on status and day pay.
- [ ] Donut slices sum to headcount.
- [ ] Manual entry hidden in production and uses `/attendance`.
- [ ] No hardcoded `localhost:3500` remains: `grep -r "localhost:3500" src`.
- [ ] No `localStorage.setItem("adminToken"` remains (or a documented interim decision).
- [ ] Bundle has no >500 kB warning.
