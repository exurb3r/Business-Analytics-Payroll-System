<div align="center">

# Payroll Management System

**A Business Analytics prototype, a source audit of its defects, and a design-doc-aligned MERN rebuild plan**

![Prototype](https://img.shields.io/badge/prototype-Vue_3_+_Express_+_MongoDB-4FC08D?logo=vuedotjs&logoColor=white)
![Rebuild](https://img.shields.io/badge/rebuild-React_+_Vite_+_Express_5-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-ES_modules-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-replica_set-47A248?logo=mongodb&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-workspace-F69220?logo=pnpm&logoColor=white)
![Status](https://img.shields.io/badge/rebuild-not_started-orange)
![Type](https://img.shields.io/badge/type-academic_project-2e7d32)

</div>

This repository tells the full story of one payroll system: a working prototype, an honest audit of what is wrong with it, and a phased plan to rebuild it correctly.

> [!NOTE]
> **The rebuild application has not been started.** The plan, contracts, and tests are written; `Payroll_System/client` and `Payroll_System/server` are reserved for phase work. The next task is **`PS-001`**, the workspace root and repository hygiene.

> [!IMPORTANT]
> **Do not patch the prototype into a production payroll system.** It is kept as behavioral evidence and a screen reference only. The audit shows why in [Why the system is being rebuilt](#why-the-system-is-being-rebuilt).

---

## Table of Contents

- [At a Glance](#at-a-glance)
- [Overview](#overview)
- [Repository Status](#repository-status)
- [Repository Layout](#repository-layout)
- [The Original Prototype](#the-original-prototype)
- [Why the System Is Being Rebuilt](#why-the-system-is-being-rebuilt)
- [The Rebuild Target](#the-rebuild-target)
- [Documentation Map](#documentation-map)
- [Getting Started](#getting-started)
- [Ground Rules for Contributors](#ground-rules-for-contributors)
- [Troubleshooting](#troubleshooting)
- [What This Project Demonstrates](#what-this-project-demonstrates)
- [Limitations](#limitations)
- [Conclusion](#conclusion)

---

## At a Glance

| | |
|---|---|
| **What it is** | A payroll management system: prototype, audit, corrections package, and rebuild workspace |
| **Origin** | Business Analytics requirement (academic project) |
| **Original prototype** | Vue 3 + Vite, Express 5 (CommonJS), MongoDB + Mongoose, JWT admin login |
| **Rebuild target** | React + Vite (`.jsx`), Express 5 (ES modules), MongoDB + Mongoose |
| **Package manager (rebuild)** | pnpm workspace containing `client` and `server` |
| **Roles** | `admin` and `user` (employee), as string constants |
| **Money** | Integer minor units (centavos), one pure payroll calculator |
| **Payroll flow** | `payPeriods` → `payrollRuns` → immutable `payslips` |
| **Audit finding** | Seven root causes; the prototype cannot be safely patched |
| **Current status** | Plan complete, rebuild not started |
| **Next task** | `PS-001` in [`01_FOUNDATION.md`](./Payroll_System/Step-by-step-development/01_FOUNDATION.md) |
| **Highest-authority doc** | [`mern-project-architecture-and-design.md`](./mern-project-architecture-and-design.md) |

---

## Overview

The project has three parts, built in order:

1. **The original prototype.** A working Vue 3 + Express + MongoDB application built for a Business Analytics requirement. It shows how a full-stack app works: user input becomes an API request, the server applies business logic, MongoDB stores the result, and the client renders it back.
2. **The source audit.** A defect register and flow analysis explaining why the prototype should not be patched into a production payroll system.
3. **The rebuild plan.** A design-doc-aligned MERN blueprint, execution plan, and reference implementation for the next version.

The prototype was an academic project, not a production payroll system. The audit then asked a harder question: **what would it take to make this correct?** The answer is a rebuild against [`mern-project-architecture-and-design.md`](./mern-project-architecture-and-design.md), not a patch on the Vue prototype.

```mermaid
flowchart LR
    A["Original prototype<br/>Vue + Express + MongoDB"] --> B["Source audit<br/>defects and flows"]
    B --> C["Corrections package<br/>contracts and guides"]
    C --> D["Rebuild plan<br/>phases and gates"]
    D --> E["Rebuild application<br/>React + Express 5"]

    style E stroke-dasharray: 5 5
```

The dashed box is not built yet.

---

## Repository Status

| Area | Status |
|---|---|
| Original prototype | Complete; production build passes; backend files pass syntax checks |
| Prototype audit | Complete; findings come from source inspection and build checks |
| Corrections package | Complete; see [`System_Corrections/`](./System_Corrections/README.md) |
| Rebuild execution plan | Complete; see [`Payroll_System/Step-by-step-development/`](./Payroll_System/Step-by-step-development/README.md) |
| Rebuild application | **Not started**; `Payroll_System/client` and `Payroll_System/server` are reserved for phase work |

**Current next task:** `PS-001`, workspace root and repository hygiene.

---

## Repository Layout

```text
Business_Analytics/
├── README.md                          # this file
├── mern-project-architecture-and-design.md   # highest-authority design doc
│
├── Business Analytics Prototype/      # original Vue + CommonJS prototype (evidence only)
│   ├── Admin_Frontend/                #   Vue 3 + Vite
│   └── Backend_and_Database/          #   Express + Mongoose (CommonJS)
│
├── System_Corrections/                # audit, contracts, rebuild guides, reference code
│   ├── 00_design_alignment.md         #   authority order and superseded decisions
│   ├── 01_flow_audit.md               #   target flows
│   ├── 02_defect_register.md / .csv   #   evidence for every finding
│   ├── 03_backend_rebuild_guide.md
│   ├── 04_frontend_rebuild_guide.md
│   ├── 05_canonical_contracts.md      #   schemas, endpoints, formulas, invariants
│   ├── 06_rollout_and_tests.md        #   build order, test matrix, acceptance, rollback
│   ├── 07_reference_fixes/            #   reference code
│   └── archive/                       #   first-draft prototype-patch guides (do not execute)
│
└── Payroll_System/
    ├── client/                        # reserved for the React rebuild
    ├── server/                        # reserved for the Express rebuild
    └── Step-by-step-development/      # phased build plan, STATUS.md, task tracking
```

---

## The Original Prototype

An admin-focused payroll application that supports employee records, payroll records, REST API integration, CRUD operations, MongoDB persistence, and client-server communication.

### Features

- Employee record management
- Payroll record management
- REST API integration and CRUD operations
- MongoDB persistence
- Client-server communication
- Organized backend routing and controllers

### Technologies

| Layer | Original prototype |
|---|---|
| Frontend | Vue 3, Vite, Vue Router, Tailwind CSS |
| Backend | Node.js, Express 5, CommonJS |
| Database | MongoDB + Mongoose |
| Auth | JWT-based admin login |
| Architecture | REST API, client-server |

> [!WARNING]
> **A successful build does not mean the system is correct.** The audit found security, data-integrity, payroll-math, and navigation defects that survive compilation. It also found a fundamental mismatch with the Design Doc: the prototype uses Vue and CommonJS, while the target is React + Vite and ES modules.

---

## Why the System Is Being Rebuilt

The corrections package identifies seven root causes. Each one maps to a decision in the rebuild.

| # | Root cause | What the audit found | Rebuild decision |
|:-:|---|---|---|
| 1 | **Wrong frontend stack** | Vue cannot be reused for the React target | React + Vite, `.jsx`, feature folders |
| 2 | **Wrong auth shape** | Login data lives on employee records; roles are numeric magic values (`765`/`777`/`999`) | Separate `users` and `employees`; roles are `admin` / `user` |
| 3 | **Inconsistent money** | Multiple daily-rate formulas, floating-point totals, overtime and holiday double-counting, partial-month errors, tax calculated before contributions | Integer centavos and one pure payroll calculator |
| 4 | **Two attendance sources of truth** | Separate daily-log collections with no transaction or approval workflow | One attendance collection; only approved rows count toward payroll |
| 5 | **No payroll lifecycle** | No pay periods, runs, approval, locking, or immutable payslip snapshots | `payPeriods` → `payrollRuns` → immutable `payslips` |
| 6 | **Inverted security** | Public admin signup, anonymous payroll-write routes, logged JWT secrets, password hashes returned by APIs | No public signup; httpOnly cookies; rotating refresh tokens; audit log |
| 7 | **Broken admin flows** | Redirects to missing routes, empty shells, double-encoded payroll detail links, blank screens on expired sessions | Target flows defined in the flow audit and covered by the test matrix |

Read the full evidence in [`02_defect_register.md`](./System_Corrections/02_defect_register.md) and the target flows in [`01_flow_audit.md`](./System_Corrections/01_flow_audit.md).

---

## The Rebuild Target

The rebuild is guided by the Design Doc and the canonical contracts, not by the prototype.

| Concern | Target decision |
|---|---|
| Client | React + Vite, `.jsx`, feature folders |
| Server | Node.js + Express 5, ES modules |
| Database | MongoDB + Mongoose |
| Package manager | pnpm workspace containing `client` and `server` |
| Roles | String constants `admin` / `user` |
| Identity | Separate `users` (login, role) and `employees` (HR, pay), linked by `employees.userId` |
| Money | Integer minor units (centavos); one pure payroll calculator |
| Payroll | `payPeriods` → `payrollRuns` → immutable `payslips` |
| Lifecycle | `draft` → `calculated` → `approved` → `paid` |
| Attendance | One collection, `pending` → `approved` / `rejected`; payroll counts approved rows only |
| Auth | httpOnly SameSite cookies, short access token, rotating refresh token, no public signup |
| API | `/api` prefix; `{ success, data, meta }` and `{ success, error }` envelopes |
| Audit | Append-only log for sensitive actions |
| UI direction | Retro/editorial: paper, teal, ink, vermilion |

### Identity and payroll data flow

```mermaid
flowchart LR
    U["users<br/>login + role"] -- "employees.userId" --> E["employees<br/>HR + pay"]
    E --> AT["attendance<br/>approved rows only"]
    AT --> CALC["Payroll calculator<br/>pure functions<br/>integer centavos"]
    TAX["Settings<br/>effective-dated tax and<br/>contribution tables"] --> CALC
    PP["payPeriods"] --> RUN["payrollRuns"]
    CALC --> RUN
    RUN -- "on approval" --> PS["payslips<br/>immutable snapshots"]
    RUN -.-> AUD["Audit log"]
```

### Payroll run lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> calculated: calculate
    calculated --> calculated: recalculate
    calculated --> approved: approve (transaction)
    approved --> paid: mark paid (locked)
    paid --> [*]
```

Approval runs inside a database transaction, which is why MongoDB must run as a replica set in development and CI.

### Roles at a glance

| | `admin` | `user` (employee) |
|---|:---:|:---:|
| Manage users, employees, settings | ✓ | ✗ |
| Approve attendance, run and approve payroll | ✓ | ✗ |
| View own profile, attendance, and payslips | ✓ | ✓ |
| View everyone else's payroll data | ✓ | ✗ |

### Rebuild scope

| In the MVP | Out of scope for now |
|---|---|
| Auth and users | Leave management |
| Employees | Loan ledger |
| Attendance | Advanced overtime rules |
| Pay periods and payroll runs | Reports and exports |
| Payslips and PDF | 13th-month and bonus runs |
| Settings and tax tables | Email delivery and notifications |
| Holidays | Biometric and import integrations |
| Audit log | |
| Admin dashboard | |
| Employee dashboard and profile | |

---

## Documentation Map

Use the documents in this order when resolving a question. Higher entries win.

| Order | Document | Use it for |
|:-:|---|---|
| 1 | [`mern-project-architecture-and-design.md`](./mern-project-architecture-and-design.md) | Architecture, stack, roles, data model, API style, money rules, visual direction |
| 2 | [`System_Corrections/05_canonical_contracts.md`](./System_Corrections/05_canonical_contracts.md) | Schemas, endpoints, formulas, invariants |
| 3 | [`03_backend_rebuild_guide.md`](./System_Corrections/03_backend_rebuild_guide.md) and [`04_frontend_rebuild_guide.md`](./System_Corrections/04_frontend_rebuild_guide.md) | Implementation steps and reference pointers |
| 4 | [`Payroll_System/Step-by-step-development/`](./Payroll_System/Step-by-step-development/README.md) | Execution order, phase gates, task tracking |
| 5 | [`Business Analytics Prototype/`](<./Business Analytics Prototype>) | Behavioral evidence only |

> If two documents disagree, fix the disagreement in the higher-authority document **before** writing code. Do not let code become a third opinion.

---

## Getting Started

Pick the path that matches what you want to do.

| I want to... | Go to |
|---|---|
| See the original prototype running | [Run the original prototype](#run-the-original-prototype) |
| Understand what was wrong | [Read the audit](#read-the-audit-and-corrections) |
| Begin building the new system | [Start the rebuild](#start-the-rebuild) |

### Run the original prototype

**Prerequisites:** Node.js, npm, and a local MongoDB instance.

**Backend** (runs on port `3500`):

```bash
cd "Business Analytics Prototype/Backend_and_Database"
npm install
npm run dev
```

**Frontend:**

```bash
cd "Business Analytics Prototype/Admin_Frontend"
npm install
npm run dev
```

The prototype expects a configured `.env` for MongoDB and JWT secrets. Do not commit real credentials. Treat the prototype as an academic demo, not a secure deployment.

> [!NOTE]
> The prototype still uses npm. The rebuild uses pnpm. Do not mix the two.

### Read the audit and corrections

1. [`00_design_alignment.md`](./System_Corrections/00_design_alignment.md): authority order and superseded decisions.
2. [`05_canonical_contracts.md`](./System_Corrections/05_canonical_contracts.md): the build contract.
3. [`06_rollout_and_tests.md`](./System_Corrections/06_rollout_and_tests.md): build order, test matrix, acceptance, rollback.

The `System_Corrections/archive/` folder preserves the first draft's prototype-patch guides. It is reference only and must not be executed against the rebuild.

### Start the rebuild

1. Open [`STATUS.md`](./Payroll_System/Step-by-step-development/STATUS.md) for the current phase, next task, decisions, and run log.
2. Open [`01_FOUNDATION.md`](./Payroll_System/Step-by-step-development/01_FOUNDATION.md) and start at `PS-001`.

Do not add application code to `Business Analytics Prototype/`. That folder is evidence of what to avoid, not a template.

<details>
<summary><strong>Planned workflow once PS-001 is complete (not yet available)</strong></summary>

The rebuild is intended to be a pnpm workspace. Once the workspace root exists, the expected flow is:

```bash
corepack enable
pnpm install
# copy each app's .env.example to .env, then fill in the secrets
pnpm dev
```

MongoDB must run as a **replica set** (local or Atlas), because payroll approval uses transactions. Treat these commands as a plan until `PS-001` confirms them in `STATUS.md`.

</details>

---

## Ground Rules for Contributors

- **Contracts first.** Build against `05_canonical_contracts.md`; do not reverse-engineer behavior from the prototype.
- **Money is integer centavos.** Never use floating-point arithmetic for amounts, and never calculate pay outside the payroll calculator.
- **Payslips are immutable.** Fix mistakes with an adjustment or reversal, not by editing history.
- **Payroll counts approved attendance only.**
- **Secrets stay out of the repo.** Never commit real credentials, and never log JWT secrets or return password hashes.
- **One authority order.** If documents conflict, resolve it in the higher-authority document first.
- **Prototype is read-only.** No application code goes into `Business Analytics Prototype/`.

---

## Troubleshooting

These apply to running the original prototype.

| Problem | Fix |
|---|---|
| Backend fails to start or cannot connect | Make sure MongoDB is running locally and the connection string in `.env` is correct |
| Frontend cannot reach the API | Confirm the backend is running on port `3500` and the frontend points at it |
| Login fails or tokens are rejected | Check that the JWT secrets are set in the backend `.env` |
| Blank screen after a while | Known prototype defect (expired session); see the defect register |
| Package manager errors in the rebuild | Use pnpm only, once the rebuild workspace exists |

---

## What This Project Demonstrates

- Designing RESTful APIs and organizing an Express backend
- Modeling data with MongoDB and Mongoose
- Connecting a frontend to a backend through API requests
- Reading an existing codebase critically instead of assuming a working build means correct behavior
- Separating authentication concerns from HR and payroll data
- Modeling payroll with integer money, effective-dated tables, and approval lifecycles
- Planning a rebuild with explicit contracts, tests, and phase gates

The most important lesson: **a functional-looking prototype and a trustworthy payroll system are different standards.** The audit exists because payroll data has to be correct, auditable, and permissioned, not merely displayed.

---

## Limitations

- The original prototype is an academic project, not a production payroll system.
- The prototype audit is source-based; runtime flows were not executed because they require a local MongoDB.
- The rebuild plan is complete, but the rebuild application has not been implemented.
- The sample SSS, PhilHealth, HDMF, and tax tables in the plan are **policy placeholders**. Replace them with the employer's current effective-dated tables and obtain sign-off.
- Payroll calculations require a MongoDB replica set in development and CI because approval uses transactions.
- No code in the original prototype was modified as part of the audit.

---

## Conclusion

This repository preserves the original prototype as a learning artifact and turns its weaknesses into a concrete rebuild plan. The prototype showed how a full-stack payroll application can be assembled with Vue, Node.js, Express, MongoDB, and REST APIs. The audit and corrections package explain what must change to meet the Design Doc's standard for security, data integrity, and payroll correctness.

The next step is not another patch. It is the phased rebuild in [`Payroll_System/Step-by-step-development/`](./Payroll_System/Step-by-step-development/README.md), starting at `PS-001`.

---

<div align="center">

**Payroll Management System**
_Prototype, audit, and rebuild plan_

Last updated: 1 December 2026

</div>