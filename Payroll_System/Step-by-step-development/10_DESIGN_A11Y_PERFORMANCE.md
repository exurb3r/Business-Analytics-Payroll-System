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

- [ ] **PS-902 — Accessibility pass**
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

- [ ] **PS-903 — State coverage audit**
  Build: prove every fetch has four states.
  Files: every feature hook/page; add missing `Skeleton`, `EmptyState`, error, and forbidden
  branches.
  Rules: loading is not an empty table; a 403 is not an error toast; a 404 detail page is a real
  “not found” screen; retry re-runs the request; empty states name the next action. Forms keep
  their values after a server validation error.
  Verify: stop the server → pages show a retryable error, not a blank screen; visit an admin
  route as `user` → 403 page; empty lists render `EmptyState`.

- [ ] **PS-904 — Payslip print styles**
  Build: paper output for screen print and PDF parity.
  Files: `client/src/styles/print.css` (or the payslip module CSS),
  `client/src/features/payslips/pages/PayslipDetailsPage.jsx`.
  Rules: `@media print` hides sidebar, navbar, toasts, buttons, and page chrome; removes
  shadows and background colour; keeps thin black rules; sets A4 margins; avoids breaking a
  payslip across pages (`break-inside: avoid`); net pay remains the emphasized figure.
  Verify: print preview in Chrome shows only the payslip; PDF endpoint matches the same values;
  no bank details; two-page overflow does not cut a total row.

- [ ] **PS-905 — Performance and bundle**
  Build: route-level code splitting and dependency hygiene.
  Files: `client/src/app/router.jsx`, `vite.config.js`, `client/package.json`.
  Rules: lazy-load admin and employee route groups with `React.lazy` + `Suspense`; keep the
  login route eager. Remove unused dependencies (no chart library, no Vue leftovers, no
  duplicated date libraries). Fonts use `display=swap`. Images/icons are SVG line icons.
  Record the build output before/after in the run log.
  Verify: `pnpm --filter client build`; the main chunk is under 500 kB (or the exception and its
  reason are recorded); no console warnings during a full flow.

- [ ] **PS-906 — Responsive pass and documentation refresh**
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

---

## Exit gate

- [ ] Visual system matches paper/teal/ink/vermilion with one primary action per view.
- [ ] Keyboard completes the four critical flows; focus is visible and managed.
- [ ] Every fetch has loading, empty, error, and forbidden states.
- [ ] Print preview and PDF show only the payslip, with no colour or chrome.
- [ ] Production build has no oversized-chunk warning (or a recorded exception).
- [ ] Mobile layout works at 375 px with no horizontal body scroll.
- [ ] README and the three docs are current.

## Defects prevented by construction

| Prototype defect | Prevention here |
|---|---|
| Dark navy + emoji visual drift | Token audit against the Design Doc |
| Inconsistent money formatting | `CurrencyText` + tabular figures verified here |
| Blank/empty screens | Four-state coverage audit |
| Unusable mobile tables | Explicit drawer/scroll/stack rules |
| Bundled unused chart libraries | Dependency removal and bundle check |
