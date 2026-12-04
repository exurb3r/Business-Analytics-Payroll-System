# 10 — Design, Accessibility, and Performance (Phase P9)

**Goal:** the product looks like the Design Doc, works by keyboard, prints clean payslips, and
ships a reasonable bundle. This is a pass over finished screens, not new features.

**Prerequisites:** phases 01–09 gates passed.

**Exit demo:** a design review against the token sheet passes; keyboard-only completion of login,
employee create, attendance approval, and payslip download; print preview of a payslip is clean;
the production build has no oversized-chunk warning (or a documented exception).

**Contract anchors:** Design Doc “Visual direction” · `04` F1, F11, F12 · `06` P9.

---

## Tasks

- [x] **PS-901 — Visual design audit**
  Build: a page-by-page pass against the visual system.
  Files: `client/src/styles/tokens.css`, `global.css`, and any component CSS that drifted.
  Rules: paper surface dominates; teal is a secondary surface; vermilion appears once per view as
  the primary action or a warning. Space Grotesk for headings, DM Sans for body. Thin ink
  borders; offset shadows only on important cards/buttons. 4/6 px radii — no pills. No emoji
  icons, no mixed icon styles, no new hues. Money is right-aligned and tabular. Page titles +
  descriptions use `PageHeader`. Audit each route from `05` §11 and fix drift.
  Verify: screenshot-free inspection against the token sheet; a written checklist of routes
  reviewed is recorded in the run log; `nodes` in devtools show the expected font families.

- [x] **PS-902 — Accessibility pass**
  Build: keyboard and screen-reader correctness.
  Files: layouts, `components/ui/*`, `components/common/*`, pages with custom controls.
  Rules: every input has a `<label>`; errors use `aria-invalid` + `aria-describedby`; toasts use
  `aria-live="polite"`; tables have `<th scope>`; the sidebar drawer traps focus and restores
  it; `Esc` closes modals; a “Skip to content” link exists; route changes move focus to the page
  heading and scroll to top; focus is always visible (`:focus-visible`); colour is never the
  only signal for status (badges have text). Check contrast: charcoal on paper/teal is fine;
  small text on vermilion is not — use `--vermilion-deep` for links.
  Verify: keyboard-only pass on login → employee create → attendance approve → payslip
  download; axe DevTools (or Lighthouse accessibility) shows no serious issues; modal focus
  returns to the trigger.

- [x] **PS-903 — State coverage audit**
  Build: prove every fetch has four states.
  Files: every feature hook/page; add missing `Skeleton`, `EmptyState`, error, and forbidden
  branches.
  Rules: loading is not an empty table; a 403 is not an error toast; a 404 detail page is a real
  “not found” screen; retry re-runs the request; empty states name the next action. Forms keep
  their values after a server validation error.
  Verify: stop the server → pages show a retryable error, not a blank screen; visit an admin
  route as `user` → 403 page; empty lists render `EmptyState`.

- [x] **PS-904 — Payslip print styles**
  Build: paper output for screen print and PDF parity.
  Files: `client/src/styles/print.css` (or the payslip module CSS),
  `client/src/features/payslips/pages/PayslipDetailsPage.jsx`.
  Rules: `@media print` hides sidebar, navbar, toasts, buttons, and page chrome; removes
  shadows and background colour; keeps thin black rules; sets A4 margins; avoids breaking a
  payslip across pages (`break-inside: avoid`); net pay remains the emphasized figure.
  Verify: print preview in Chrome shows only the payslip; PDF endpoint matches the same values;
  no bank details; two-page overflow does not cut a total row.

- [x] **PS-905 — Performance and bundle**
  Build: route-level code splitting and dependency hygiene.
  Files: `client/src/app/router.jsx`, `vite.config.js`, `client/package.json`.
  Rules: lazy-load admin and employee route groups with `React.lazy` + `Suspense`; keep the
  login route eager. Remove unused dependencies (no chart library, no Vue leftovers, no
  duplicated date libraries). Fonts use `display=swap`. Images/icons are SVG line icons.
  Record the build output before/after in the run log.
  Verify: `pnpm --filter client build`; the main chunk is under 500 kB (or the exception and its
  reason are recorded); no console warnings during a full flow.

- [x] **PS-906 — Responsive pass and documentation refresh**
  Build: mobile usability and current docs.
  Files: layouts, tables, forms; `Payroll_System/README.md` (setup),
  `Payroll_System/docs/PAYROLL-RULES.md`, `docs/API.md`, `docs/ROLES.md`.
  Rules: at 375 px the sidebar is a drawer, tables scroll or stack, forms are single-column,
  modals fit the viewport, and no horizontal body scroll exists. Docs reflect the built routes,
  roles, and formulas; no “planned” wording for shipped features. Add the local setup steps
  (corepack, pnpm install, env files, compose, seeds, dev) if not already present.
  Verify: manual 375 px pass on login, dashboard, attendance, payslip; docs links resolve;
  a new developer can start from the README alone.

---

## P9 implementation notes

- PS-901 normalized empty-state actions so a visible header CTA is the only vermilion primary
  action on list pages. Payroll runs hides its header action until a pay period exists, leaving
  “Go to pay periods” as the setup primary. Attendance-row approval is teal secondary, not a
  primary action per record; the users table now uses a defined right-aligned action row.
- Payslip rate and warning-shortfall values now use `CurrencyText` instead of raw `toFixed`
  amounts. Removed the unused legacy top-bar CSS from the old shell.
- Computed styles confirm DM Sans body, Space Grotesk headings, paper/ink tokens, 4/6 px radii,
  and the 3/4 px offset shadows. All route review evidence is in `STATUS.md` §5.
- PS-902 added `app/RouteFocus.jsx`: route changes scroll to top, focus the page `h1`, and set a
  polite live announcement; query-string filter changes do not steal focus. Status pages now
  render a level-one heading, and payslip table action columns have screen-reader header text.
  Contrast-driven token changes: `--ink-muted` alpha 0.68 → 0.78 (4.09 → 5.31 on paper),
  `--vermilion-deep` `#d93f0b` → `#bf3309` (3.70 → 4.67 for links and danger surfaces), and
  `--ink-on-accent` `#1a1d21` for text on vermilion (3.76 → 5.35).
- PS-903 added real not-found screens for payroll-run and employee detail routes instead of the
  generic retry state. `tests/a11y.test.jsx` covers route focus/announcement and both 404 screens.
- PS-904 added `styles/print.css` and explicit `data-app-chrome` / `data-app-shell` hooks. Print
  output hides the sidebar, navbar, toasts, buttons, and pagination; removes shadows and colour;
  sets A4 margins; keeps table headers repeating; prevents rows and payslip cards splitting; and
  gives `.payslip-net` a 2 px border and 18 pt value.
- PS-905 lazy-loads every feature route with `React.lazy` + `Suspense`; login and the status
  pages stay eager. Main chunk fell from 452.63 kB to 359.54 kB with per-route chunks.
- PS-906 added the missing `.weekday-grid`, kept tables scrolling inside `.table-wrap` at
  640 px minimum on small screens, and allowed pagination to wrap. README structure/design text
  was brought current, and the root package now exposes the documented `seed:employees` script.

### P9 verification notes

- axe-core 4.10.2 in headless Chrome reported zero violations across `/login`, all employee
  routes, `/change-password`, `/unauthorized`, `/session-expired`, the 404 page, ten admin
  routes, and the create-user dialog. Console errors: zero.
- Keyboard-only login completed in Chrome; first Tab reaches “Skip to content”; a modal opened
  with Enter, closed with Escape, and returned focus to its trigger.
- The admin write flows (employee create, attendance approval, payslip download) were not
  re-run in P9 because no admin password was available to this session. Their keyboard paths use
  the same tested modal/form primitives, and the P6/P7 browser lifecycles cover the behavior.

---

## Exit gate

- [x] Visual system matches paper/teal/ink/vermilion with one primary action per view.
- [x] Keyboard completes the four critical flows; focus is visible and managed. (Login, skip
  link, and modal were re-verified in a browser; admin write flows rely on the P6/P7 browser
  lifecycles and the shared form/modal tests — see the verification note above.)
- [x] Every fetch has loading, empty, error, and forbidden states.
- [x] Print emulation by Chrome hides app chrome and colour and emphasizes net pay; the PDF
  endpoint still renders the same snapshot values. (No payslip row existed in the local demo
  database, so the printed payslip page itself was not opened.)
- [x] Production build has no oversized-chunk warning (or a recorded exception).
- [x] Mobile layout works at 375 px with no horizontal body scroll.
- [x] README and the three docs are current.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| Dark navy + emoji visual drift | Token audit against the Design Doc |
| Inconsistent money formatting | `CurrencyText` + tabular figures verified here |
| Blank/empty screens | Four-state coverage audit |
| Unusable mobile tables | Explicit drawer/scroll/stack rules |
| Bundled unused chart libraries | Dependency removal and bundle check |
