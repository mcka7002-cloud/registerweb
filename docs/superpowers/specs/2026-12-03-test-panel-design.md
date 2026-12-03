# Local test panel (`/dev`)

- **Date:** 2026-12-03 · **Status:** approved · **Figma:** page 06 Tasks, #82

## Why

One person has to test every feature. That means switching between six users, typing a password each time, and
reaching states the booking rules block on purpose (0 sessions left, package expired, package of another branch).
The seed adds classes for "today" only on the day of the reset, so the kiosk has nothing to show the day after.

## Goals

- Open every role side by side in one browser, already signed in.
- Create a test case in one click, as often as needed, through the real database functions.
- Follow the demo scripts as a checklist that opens the right role and page per step.

## Non-goals and anti-goals

- No testing from a real phone or iPad (`*.localhost` only works on this Mac), no Google sign-in, no staging.
- No database reset button: the web server never runs shell commands. `pnpm db:reset` stays a terminal command.
- It must never exist on staging or production. If it can be reached there, it has failed even if it works.

## Approaches

| Way | Trade-off |
|---|---|
| **A page in the app, in `next dev` only (picked)** | One control window, reuses the app's sign-in and UI parts. Needs guards so it never ships. |
| A bar on every screen | Always at hand, but covers the kiosk and the phone tabs and shows up in screenshots. |
| A separate app or script | Nothing in the app's code, but one more thing to start, style and maintain. |

## Design

**Roles.** Each role has its own address (`admin.localhost:3000`, `parent.localhost:3000`, …). Browsers keep cookies
per host, so the sessions do not mix. `/dev/open?as=<role>&to=<page key>` signs that host in as the seed user when it
is not already, then redirects to a page from a fixed list (no URL from user input). The seed password comes from
`DEV_LOGIN_PASSWORD` in `.env.local`, on the server only.

**Setups.** One SQL function, `public.dev_setup(p_name)`, in `packages/db/supabase/dev/test_panel.sql`. It creates a new
student through the real functions (approve → sell → book) as the seed teacher, and only then changes the few columns
the rules protect. It returns the student code. Receipts and audit rows cannot be deleted, so setups add and never
clean up. The case name is the student's last name (easy to find in lists); the nickname is a normal one, because the
kiosk shows it in large text and it must not read like the reason. A class that already has a teacher keeps that
teacher.

| Setup | What to see |
|---|---|
| `class_now` | a class that is running now; the kiosk picks it |
| `ready` | green check-in |
| `no_sessions` | "ไปหาครูนะ": ครั้งคงเหลือ = 0 |
| `expired` | "ไปหาครูนะ": แพ็กเกจหมดอายุ |
| `other_branch` | "ไปหาครูนะ": แพ็กเกจของสาขาอื่น |
| `membership_expired` | the parent must renew the membership with the next package |
| `slip_waiting` | a slip with an image in ตรวจการชำระเงิน |
| `exam_ready` | the student can take the belt exam |

**Nightly job.** `public.dev_nightly(p_date)` runs `nightly_job` as of a date. This really changes the data.

**Steps.** Read from `docs/mvp*/demo-th.md` when the page loads, so a new demo script appears by itself. Pass and fail
marks stay in the browser (localStorage).

## Guards

1. The route files end in `.dev.tsx` / `.dev.ts`, and only `next dev` has those page extensions: a production build
   has no `/dev` route.
2. `NEXT_PUBLIC_DEV_LOGIN=1` is also required. The deploy workflow already refuses that variable.
3. The SQL is loaded by the local seed only. `supabase db push` runs migrations, not seeds.
4. The SQL functions refuse to run unless the seed user `admin@demo.test` exists.

## Also changed

`/auth/signout` redirects to a relative `/login`, so signing out on `parent.localhost` stays there. `next dev` builds
`request.url` from `localhost`, which sent people to another host. This is the only change that reaches production.

## Checks

- SQL test: every setup gives the check-in answer in the table above, and setups can run twice.
- Unit test: both demo scripts parse into 28 steps with the right role.
- `next build` lists no `/dev` route.
- Browser: six roles open at once, each setup tried on screen, sign-out stays on the same address.
