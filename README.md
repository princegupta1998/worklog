<div align="center">

# 🗂️ WorkLog

**A private work-record and credential vault for developers who juggle many client websites.**

Log every task per website, track time, store logins encrypted, keep an audit trail of who you shared them with, and export everything to Excel.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_+_Auth-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![CI](https://github.com/princegupta1998/worklog/actions/workflows/ci.yml/badge.svg)](https://github.com/princegupta1998/worklog/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Features](#-features) · [Tech stack](#-tech-stack) · [Architecture](#-architecture) · [Security](#-security) · [Getting started](#-getting-started) · [Deploy](#-deploy-to-vercel)

<!-- Replace with a real screenshot: docs/screenshots/dashboard.png -->
<img src="docs/screenshots/dashboard.png" alt="WorkLog dashboard" width="900" />

</div>

---

## 💡 Why I built this

I work on 100+ client websites. Months later, when someone asks *"what did you do on that site?"* or *"who has the admin login?"*, the answer is spread across chat threads, notes and memory.

WorkLog is the one place for it:

- a **searchable record** of every task, per website, with dates and time spent
- a **vault** for site credentials, encrypted so the database never sees a plain password
- a **share log** showing exactly who got access, when, how and why
- **one-click Excel export** for appraisals, invoices or interviews

## ✨ Features

### 📋 Tasks & time tracking
- Tasks with website, status, priority, category, source (Job/Freelance), tags, start time, due date and estimate
- Inline status changes; `completed_at` is set automatically by a Postgres trigger
- Time entries in natural formats: `2h`, `1h 30m`, `1:30`, `90`, with progress against the estimate
- Search plus filters for status, website, priority, category, source, tag and date range, with sorting and pagination
- **Filters live in the URL**, so views are bookmarkable and the Excel export matches what you see
- Per-task history timeline, duplicate task, overdue highlighting

### 🌐 Websites
- URL, client, platform, hosting, status and notes
- Each site has its own page with its tasks, total time logged and saved credentials

### 🔐 Credential vault
- WP Admin, hosting, cPanel, FTP/SSH, database, DNS, API keys and more
- **AES-256-GCM encryption** on the server; decrypted only when you click reveal or copy
- Revealed passwords hide again after 30 seconds, and **every reveal is written to the audit log**

### 🤝 Share log
- Record who received a credential, their contact, the channel (Slack, WhatsApp, Email…), the date and the purpose
- Mark access as revoked; WorkLog **warns you when a revoked share's password hasn't been changed since**

### 📊 Dashboard, audit trail & export
- Dashboard with open, in-progress and done counts, hours logged, a 14-day chart, tasks due soon and recent activity
- Append-only activity log covering creates, edits, status changes, password views, shares and exports
- Excel export (ExcelJS) of tasks, time log, websites, credentials, share log, activity, or the **full work record** as one workbook. Headers are styled, frozen and filterable, and totals are formulas
- Passwords are excluded from exports unless you explicitly opt in and confirm, and that export is logged

## 🧰 Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 15** (App Router) | Server Components for reads, Server Actions for writes, no separate API layer |
| Language | **TypeScript** (strict) | Shared types from DB rows to UI |
| Styling | **Tailwind CSS v4** + Radix primitives | Accessible dialogs, small bundle |
| Database & Auth | **Supabase** (Postgres, Auth, RLS) | Row Level Security enforces data ownership at the database level |
| Validation | **Zod** | Every Server Action validates its input |
| Excel | **ExcelJS** | Real `.xlsx` with formats, filters and formulas |
| Hosting | **Vercel** | Zero-config Next.js deploys |

## 🏗️ Architecture

```mermaid
flowchart LR
    B[Browser] -->|RSC request / Server Action| N[Next.js on Vercel]
    N -->|middleware: refresh session| A[(Supabase Auth)]
    N -->|queries as the signed-in user| P[(Postgres + RLS)]
    N -->|AES-256-GCM encrypt / decrypt| K{{CREDENTIALS_ENCRYPTION_KEY<br/>Vercel env only}}
    N -->|/api/export| X[[.xlsx via ExcelJS]]
```

- **The browser never talks to the database.** Reads happen in Server Components and writes in zod-validated Server Actions.
- **One filter parser** (`parseTaskFilters`) feeds both the tasks table and the Excel export, so they can't drift apart.
- **Time-zone aware.** Vercel runs in UTC. Date pickers send ISO strings from the browser, and the UI and Excel render in `APP_TIMEZONE`.

<details>
<summary><b>Project structure</b></summary>

```
supabase/schema.sql          Tables, enums, triggers, RLS policies
src/middleware.ts            Session refresh + route protection
src/lib/
  crypto.ts                  AES-256-GCM encrypt/decrypt (server-only)
  queries.ts                 Shared task filters (list page + export)
  supabase/server.ts         Supabase server client + requireUser()
  activity.ts                Audit-log writer
src/actions/                 Server Actions: tasks, websites, credentials, auth
src/app/(app)/               Dashboard, tasks, websites, vault, shares, activity, export
src/app/api/export/route.ts  Excel generation
src/components/              UI primitives, dialogs/forms, credential card, sidebar
```
</details>

## 🔒 Security

| Concern | How it's handled |
|---|---|
| Who can sign in | Supabase email/password; public sign-ups disabled |
| Data isolation | RLS on every table (`user_id = auth.uid()`), plus ownership checks on foreign keys |
| Stored passwords | AES-256-GCM with a random IV per secret; the key exists only in server env vars |
| Database leak | A DB dump contains only ciphertext and is useless without the key |
| Tampering | GCM auth tags make modified ciphertext fail to decrypt |
| Accountability | Append-only audit log: RLS allows select and insert, never update or delete |
| Browser | Security headers: no framing, nosniff, HSTS, noindex |

## 🚀 Getting started

**Prerequisites:** Node.js 20+, a free [Supabase](https://supabase.com) project

```bash
git clone https://github.com/princegupta1998/worklog.git
cd worklog
npm install
cp .env.example .env.local
```

**1. Set up the database.** In Supabase, open **SQL Editor**, paste [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.

**2. Create your user.** Go to **Authentication → Users → Add user**, tick *Auto Confirm*. Then go to **Authentication → Providers → Email** and turn **off** *Allow new users to sign up*.

**3. Fill in `.env.local`:**

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (anon/publishable key) |
| `CREDENTIALS_ENCRYPTION_KEY` | `openssl rand -base64 32` |
| `APP_TIMEZONE` / `NEXT_PUBLIC_APP_TIMEZONE` | e.g. `Asia/Kolkata` |

> ⚠️ **Back up `CREDENTIALS_ENCRYPTION_KEY`** in a password manager. If you lose it, the saved passwords can't be decrypted. Never change it after you've stored credentials.

**4. Run it:**

```bash
npm run dev     # http://localhost:3000
```

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |

## ▲ Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fprincegupta1998%2Fworklog&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,CREDENTIALS_ENCRYPTION_KEY,APP_TIMEZONE,NEXT_PUBLIC_APP_TIMEZONE)

1. Import the repo in Vercel. The framework is detected automatically.
2. Add the five environment variables above.
3. Deploy. Then, in Supabase, open **Authentication → URL Configuration** and set the Site URL to your Vercel domain.

## 🗺️ Roadmap

- [ ] Running timer (start/stop) on tasks
- [ ] Attachments (screenshots, invoices) via Supabase Storage
- [ ] Weekly summary email
- [ ] CSV import from existing spreadsheets
- [ ] Dark mode

## 📄 License

[MIT](LICENSE) © [Prince Gupta](https://devoprince.com)

<div align="center">
<sub>Built by <a href="https://github.com/princegupta1998">@princegupta1998</a> · <a href="https://linkedin.com/in/prince-gupta-devoprince">LinkedIn</a></sub>
</div>
