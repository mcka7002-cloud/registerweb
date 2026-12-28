# RegisterWeb: index for AI readers

Read this first. It says where things are, which rule wins when two files disagree, and what does not exist yet.
Every path is from the repo root. It holds no task status: that changes daily and lives in `docs/tasks.md`.
Facts were checked against the repo on 2026-12-06. If a path here is gone, trust the repo and fix this file.

## 1. What this is

A Taekwondo school system: registration and trial class, yearly membership, packages, class booking, check-in on an
iPad kiosk, teachers and pay, belt exams, competitions, accounts with VAT, and a public site. Built in rounds
(MVP1 → MVP3b merged; order of what comes next is in `docs/roadmap.md`). The repo is **public**.

- **Roles** (`app_role` enum in `packages/db/supabase/migrations/20261105000001_init.sql`): `admin` (all branches; shown on
  screen as "เจ้าของ"), `teacher` (their branches; since MVP3b.2 also notices, class teachers and check-in for any class of the
  branch; since MVP3b.3 the class timetable, the CSV import and the branch's payments are the owner's again. `is_manager()`
  means admin or teacher), `customer` (a parent; sees only linked students), `kiosk`
  (calls check-in for its branch). A student login does not exist yet (roadmap #106).
- **UI language:** Thai only, no locale in the URL. English screens come in MVP9 (roadmap #44).
- **Language of files:** code comments and SQL comments are mostly Thai; `contracts.md`, `roadmap.md` and the ADRs are
  English; demo scripts, test runs and guides are Thai (`*-th.md`).

## 2. Where the truth lives

| Question | Source |
|---|---|
| Business rules | Spec v1 and the Grill Session, in [RegisterWeb Team Workspace](https://claude.ai/artifact/X1NSbhgBvcEg6USkZdoD47) and [Grill Session](https://claude.ai/artifact/3LroTe8FRVgj3n1sJwFdSW). A rule changes in this order: Grill question → Spec → code. |
| Task status and owner | `docs/tasks.md`, row `#<number>`. `CLAUDE.md` says how to update it. |
| Stories, bugs, release notes, open questions | [RegisterWeb sheet](https://claude.ai/artifact/GN2xLJ3zUq46Ttyr7ooyQM). Questions live in tab **คำถาม Story**; "answer 72" means row 72. |
| Screens | Canvas `docs/project-doc/index.html`: built screens in `screens/` (captured from the app by `tools/capture.mjs`), drafts in `drafts/` (`tools/draft.mjs`). Older ones: the overview image `docs/project-doc/assets/09-redesign.webp`; readable originals only on Figma page **09**, where codes such as M9, D3e, T5 in the contracts are frames. |
| Which release holds what, and why | `docs/roadmap.md` |
| Architecture and data-access rules | `docs/adr/0001-stack-and-architecture.md` (§2 and §3 still apply), `docs/adr/0002-hosting-cloudflare.md` |
| What one round builds and its definition of done | `docs/mvp<N>/contracts.md` |
| Deploy and operate | `docs/deploy-th.md` |
| How to work here | `CLAUDE.md` (plan first and wait for OK; local files, not Figma; sheet; what every MVP ships with) |

## 3. Repo map

| Path | What |
|---|---|
| `apps/web` | Next.js (App Router): back office, parent portal, kiosk. Port 3000. Runs on Cloudflare Workers via OpenNext (`apps/web/wrangler.jsonc`). |
| `apps/site` | Next.js: public site. Port 3001. **Only a home page so far** (see §8). |
| `packages/db` | Supabase: `supabase/migrations`, `supabase/tests`, seed and demo SQL, scripts. |
| `packages/domain` | Pure TypeScript helpers with vitest tests. Never writes data. |
| `docs/` | Roadmap, ADRs, one folder per round, guides. See §6. |
| `.github/workflows` | CI, security gate, deploy, backup, health. See §7. |
| `.claude/agents` | Six read-only reviewers `persona-admin`, `persona-branch-manager`, `persona-kiosk-student`, `persona-parent`, `persona-student`, `persona-teacher`. They were written to review Figma screens. |
| `.claude/launch.json` | Dev servers: `web` (3000) and `web-worker` (8787, Workers preview). |

### Inside `apps/web/src`

- `app/(app)/`: signed-in screens. `admin/*`, `staff/*`, `portal/*`, `register`, `receipts/[id]`.
- `app/`: also `login`, `auth/{callback,signout}`, `claim/[token]`, `kiosk`, `privacy`, `files`, `api/health`.
  `/dev` is `page.dev.tsx` and `route.dev.ts`: it exists only under `next dev` with `NEXT_PUBLIC_DEV_LOGIN=1`.
- `features/<name>/`: the unit of ownership. `actions.ts` (server actions), `queries.ts` (reads), `components/`.
  Its Thai texts are `apps/web/messages/th/<name>.json`, registered in `apps/web/src/i18n/request.ts`
  (`FEATURE_NAMESPACES`).
- `lib/`: `rpc.ts` (`callRpc`), `auth/index.ts` (`requireRole`, `homePathFor`), `supabase/`, `files/` (R2 storage),
  `database.types.ts` (**generated**, `pnpm db:types`), `report-error.ts` (feeds `/api/health`).
- `components/ui` (shadcn), `components/app-shell/nav-config.ts` (the menu and tabs per role), `middleware.ts`
  (session refresh through `lib/supabase/middleware.ts`).

| Feature folder | Does | RPCs it calls |
|---|---|---|
| `students`, `register` | Registration, approval, student edit, consent | `approve_registration` `reject_registration` `update_student` `set_consent` |
| `trial` | Trial class booking and assessment | `book_trial` `record_trial` |
| `sales`, `payments` | Selling packages, parent purchase by slip, review of orders | `sell_package` `purchase_options` `request_package_purchase` `review_order` |
| `booking` | Weekly (regular) classes and one-off bookings | `choose_regular_classes` `change_regular_classes` `regular_class_options` `book_sessions` `portal_book_session` `cancel_booking` |
| `attendance`, `checkin` | Teacher class list and check-in; kiosk scanner and keypad | `staff_checkin` `void_attendance` `set_session_teachers` `record_checkin` |
| `claim` | Parent links a child by QR; old-student form | `claim_info` `claim_student` `open_student_claim` `hide_student_claim` `unlink_parent` `add_old_student` |
| `import`, `move` | CSV import; move a student to another branch | `import_students` `link_parent` `move_student` `branch_teaches` |
| `notices`, `followup`, `contact` | Notices (parents' tab and the one important notice on their home), follow-up calls, parents' phone numbers | `post_notice` `edit_notice` `take_down_notice` `log_follow_up_call` `update_my_phones` |
| `control` | Audit log, receipts, void requests | `request_void_document` `review_void_document` |
| `admin` | Branches, class calendar, holidays, packages and prices, users | `add_class_schedule` `set_class_schedule_active` `override_class_session` `revert_class_session` `preview_holidays` `add_holidays` `remove_holiday`. It also writes `branches`, `branch_settings`, `class_schedules` (kind only) and `package_templates` directly, which only admin's RLS allows. |
| `accounting`, `belts`, `card`, `portal`, `shell` | Monthly sales file, belt icons, student card, parent home and calendar | none (reads and UI) |
| `devtools` | Local `/dev` test panel | `dev_setup` `dev_nightly` |

The RPC column lists names passed to `callRpc` as a literal string. A feature can also read through RLS or a read RPC.

## 4. Rules to follow when changing code

1. **Every state-changing rule lives in a SQL `security definer` function.** The UI shows its result and its error
   code. Flow: server action → zod → `requireRole(...)` → `callRpc(name, args)`. `callRpc` returns
   `{ ok: true, data }` or `{ ok: false, code }`; a function signals a rule break with `raise exception 'UPPER_SNAKE'`.
   Any other error is logged, counted for `/api/health`, and returned as `UNKNOWN`.
2. **Reads go through RLS** with the user's session client. Non-admin roles have no direct INSERT, UPDATE or DELETE
   on important tables. The service-role key is for server jobs only, never for a user's write.
3. **Every function starts with a role and branch check; a function that changes data writes `audit_logs`.** Every table
   has RLS on and every `security definer` function pins `search_path`: `packages/db/scripts/check-security.sh`
   fails CI otherwise.
4. **Migrations only grow.** Add a new file with a timestamp after the latest (`20261212000002_teacher_is_manager.sql`); never edit
   one that has been deployed. A later `create or replace function` supersedes an earlier one, so the live body of a
   function is its **last** definition: `grep -l "function public.<name>" packages/db/supabase/migrations/*.sql` and
   read the newest. (`record_checkin` is defined in three files; `20261206000001_mvp3a.sql` is current.)
5. **Every new rule gets a case** in `packages/db/supabase/tests/<round>_test.sql`, or a vitest file next to the code.
6. **Thai text only through next-intl**: `apps/web/messages/th/<feature>.json` and a new name in `FEATURE_NAMESPACES`.
   No leftover English on screen. Design tokens only; touch targets at least 44 px (MVP3b contract).
7. **Shared rules:** VAT exists twice, `packages/domain/src/vat.ts` and `public.compute_vat`, and must give equal results.
8. **Every MVP ships** `docs/mvp<N>/demo-th.md`, updated `packages/db/supabase/seed.sql` and
   `packages/db/supabase/demo/cloud_demo.sql`, and Thai texts. "Done" means the demo script ran end to end.
9. **The repo is public.** `seed.sql` holds test passwords for local use and must never run on a cloud database. The
   security workflow runs gitleaks over the full history, so keep secret-looking strings out of tests and seeds.
10. **Process** (`CLAUDE.md`): show a plan and wait for OK before any change. Branch from `main` as
    `task/<number>-<short>`, open a PR for review. Big tasks: write the contract first, then sub-agents in worktrees.
    Worktrees start from `main`, so each sub-agent first merges the integration branch.

## 5. Database

| Migration (`packages/db/supabase/migrations/`) | Adds | Test (`packages/db/supabase/tests/`) |
|---|---|---|
| `20261105000001_init.sql` | Schema from Spec v1 (enums, tables, audit) | `rules_test.sql` |
| `20261105000002_rls.sql` | Row Level Security per role | `rules_test.sql` |
| `20261105000003_functions.sql` | First server functions (membership, check-in) | `rules_test.sql` |
| `20261113000001_mvp1_fixes.sql` | Fixes from the first review | `mvp1_test.sql` |
| `20261113000002_mvp1_functions.sql` | MVP1 RPCs, VAT | `mvp1_test.sql` |
| `20261115000001_mvp1_review_fixes.sql` | Parent buys by slip, teacher reviews, student photo | `review_fixes_test.sql` |
| `20261116000001_purchase_options_pending_items.sql` | Pending order lines in `purchase_options` | none of its own |
| `20261117000001_mvp2.sql` | Teacher check-in, trials, void requests, CSV import, parent link, nightly job | `mvp2_test.sql` |
| `20261205000001_mvp2_2.sql` | Settings history, seller on receipts, second admin, transfer date, consent, health | `mvp2_2_test.sql` |
| `20261206000001_mvp3a.sql` | Class types, new packages, old students and QR, branch move, adults | `mvp3a_test.sql` |
| `20261207000001_mvp3b.sql` | Regular classes, notices, follow-up list, injuries (removed in MVP3b.3), parent phones | `mvp3b_test.sql` |
| `20261212000001_notice_edit.sql` | Edit a notice with history (MVP3b.1; answer 145) | `mvp3b_1_test.sql` |
| `20261212000002_teacher_is_manager.sql` | Manager role merged into teacher (MVP3b.2; answers 155, 156): managers become teachers, `profiles_role_no_manager` check | `mvp3b_2_test.sql` |
| `20261214000001_teacher_rights_to_owner.sql` | Payments, stock, class timetable and CSV import are the owner's again (MVP3b.3; answer 155) | `mvp3b_3_test.sql` |
| `20261214000002_important_notices.sql` | `notices.important`, at most one live for the same parents (MVP3b.3) | `mvp3b_3_test.sql` |
| `20261214000003_remove_injury.sql` | Drops the injury records, their history and functions (MVP3b.3) | `mvp3b_3_test.sql` |
| `20261219000001_kiosk_old_students.sql` | Kiosk "นักเรียนเดิม": QR application by name, branch switch, carried-over data at approval | `kiosk_old_student_test.sql` |
| `20270101000001_schedule_calendar.sql` | Classes 3 months ahead, one-day overrides, per-parent class alerts (#133) | `schedule_calendar_test.sql` |
| `20270101000002_holidays.sql` | Holidays added and removed through RPCs; classes and bookings follow (#95) | `holidays_test.sql` |

Also: `tests/auth_stub.sql` (fake Supabase auth for plain Postgres), `tests/dev_panel_test.sql`,
`supabase/seed.sql` (local only, users `*@demo.test`), `supabase/demo/cloud_demo.sql` (cloud demo data tied to real
Google accounts, safe to rerun), `supabase/dev/test_panel.sql` (not a migration), `scripts/test-sql.sh`,
`scripts/check-security.sh`, `scripts/staging-up.sh`. More in `packages/db/README.md`.

## 6. Docs by round

| Round | Contract | Demo script (Thai) | Test run (Thai) | Build plan |
|---|---|---|---|---|
| MVP1 | `docs/mvp1/contracts.md` | `docs/mvp1/demo-th.md` | | |
| MVP2 | `docs/mvp2/contracts.md` | `docs/mvp2/demo-th.md` | | |
| MVP2.2 | `docs/mvp2.2/contracts.md` | `docs/mvp2.2/demo-th.md` | | `docs/superpowers/plans/2026-12-04-mvp2.2-safe-go-live.md` |
| Redesign 09 | `docs/redesign-09/contracts.md` | | | |
| MVP3a | `docs/mvp3a/contracts.md` | `docs/mvp3a/demo-th.md` | `docs/mvp3a/test-run-th.md` | `docs/superpowers/plans/2026-12-05-mvp3a.md` |
| MVP3b | `docs/mvp3b/contracts.md` | `docs/mvp3b/demo-th.md` | `docs/mvp3b/test-run-th.md` | `docs/superpowers/plans/2026-12-05-mvp3b.md` |

Other: `docs/mvp2/go-live-checklist-th.md`, `docs/mvp2/ipad-scanner-th.md`, `docs/mvp2/teacher-guide-th.md`,
`docs/privacy/consent-2026-12-th.md` (consent text), `docs/superpowers/specs/2026-12-03-test-panel-design.md` (the `/dev`
panel). A round with no folder yet (MVP4a, MVP4b, …) has no contract: write the contract first.

## 7. Commands, CI, deploy

`pnpm` is pinned to 9.15.0. If it is not on PATH, use `npx -y pnpm@9.15.0 <command>` (what `.claude/launch.json` does).
Node 20 or newer (`.nvmrc`). Run from the repo root.

| Command | Does |
|---|---|
| `pnpm dev` / `pnpm dev:web` / `pnpm dev:site` | Dev servers (3000 and 3001) |
| `pnpm test` / `pnpm typecheck` / `pnpm lint` / `pnpm build` | Checks across the repo through Turborepo |
| `pnpm db:start` / `pnpm db:reset` | Local Supabase (needs Docker); reset reruns migrations and `seed.sql` |
| `pnpm db:test` | Migrations and all `*_test.sql` on empty Postgres (needs `psql` and `DATABASE_URL`) |
| `pnpm db:types` | Regenerates `apps/web/src/lib/database.types.ts` |

Env variable **names** (values come from `apps/web/.env.example` and `apps/site/.env.example`; never commit values):
web: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_DEV_LOGIN`, `DEV_LOGIN_PASSWORD`. site: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_REGISTER_URL`, `NEXT_PUBLIC_APP_URL`.

| Workflow (`.github/workflows/`) | Runs |
|---|---|
| `ci.yml` | Lint, typecheck, tests, build, a guard that `/dev` is not in the build; migrations and SQL tests on Postgres 15 |
| `security.yml` | gitleaks (full history), `pnpm audit` (prod, high), CodeQL (fails at severity 7.0 or more), SQL tests and `check-security.sh` |
| `deploy.yml`, `deploy-env.yml` | Manual run deploys staging; a `v*` tag deploys production. `deploy-env.yml` is the shared steps. |
| `backup.yml`, `health.yml` | Nightly prod DB dump; prod health check every 30 minutes. Disabled until prod exists; enable both at launch (roadmap). |

Hosting (ADR 0002): Cloudflare Workers through OpenNext, one Worker per app per environment (`staging`, `production`),
Supabase in Singapore, uploaded files in the R2 bucket bound as `FILES` (`apps/web/src/lib/files/`).

## 8. Known conflicts and gaps

Where files disagree, the winner is named. Do not "fix" these silently: they are decisions for the owner.

1. **Languages.** `README.md` says two languages and `.github/pull_request_template.md` asks for Thai and English text.
   The code is Thai only. **`CLAUDE.md` and the roadmap win:** Thai only until MVP9.
2. **`apps/site` is a stub.** `README.md` lists branches, prices, news and results. `apps/site/src/app/page.tsx` is a
   heading and a privacy link; it reads no data yet. The public site is MVP8 (#53).
3. **ADR 0001 is only partly followed.** §4 (merge `apps/site` into `apps/web`) was not done; ADR 0002 deploys them as
   two Workers. Vercel in §1, §6 and §7 is replaced by Cloudflare. Both ADRs still say "Proposed". **ADR 0002 wins on
   hosting; ADR 0001 §2 and §3 (where rules live, data access) still apply.**
4. **`packages/domain` has dead code.** `booking.ts` and `checkin.ts` (`validateBookings`, `checkMakeup`,
   `evaluateCheckIn`, `checkInMessages`) are per-day, nothing in `apps/` imports them, and the header of `checkin.ts`
   names `public.check_in`, which does not exist (the function is `public.record_checkin`). ADR 0001 §2 says to remove
   them. The apps use `dates`, `vat`, `belts` and `classes` only. Do not build on the unused ones.
5. **`README.md` "สิ่งที่ยังรอ" is old.** The class-schedule item predates MVP3a, which added class type and age range
   to `class_schedules` and `class_sessions`. The domain item is still true.

**Not built yet** (do not assume it exists; from `docs/roadmap.md` "Known traps" and a check of the code):
- A make-up right from a holiday (#95, #15; `docs/mvp3c/contracts.md`). Holidays (`/admin/holidays`) cancel classes and
  return the booked session to the package; leave and make-up rights exist (MVP3c rounds 1-2).
- Belt exams and promotion (MVP4a). Only `public.exam_eligible` exists; no function changes a belt after approval.
- Payroll (MVP4b). Nothing writes `attendance_teachers`.
- Offline kiosk (MVP7). There is no service worker and no scan queue (`serwist` is a dependency but no code uses it).
  `/kiosk` is only installable (`apps/web/public/manifest.webmanifest`); with no network it shows an "offline, see the
  teacher" result screen.
- Accounts ledger, month lock, stock, promotions, competitions, LINE, student login (MVP5 to MVP9).

## 9. Reading order for a task

1. `CLAUDE.md`: plan first; which `docs/tasks.md` row; which sheet tab.
2. The round's row in `docs/roadmap.md`, then `docs/mvp<N>/contracts.md` (screens, rules, demo script).
3. The feature folder in `apps/web/src/features/<name>/`, and `apps/web/src/components/app-shell/nav-config.ts` for menus.
4. For a rule: the newest definition of its function in the migrations (§4 item 4) and its test.
5. The texts in `apps/web/messages/th/<name>.json`.
6. The round's `demo-th.md`: this is the check you run before saying "done".
