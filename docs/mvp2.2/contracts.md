# MVP2.2 contracts (Release 1A: fixes before real money)

Every sub-agent builds against this file. Change it only through the lead, never inside a workstream.
Why this round exists and what comes after it: [roadmap](../roadmap.md). Cards: **#81, #85–#90, #74** on Figma page 06.
Bugs **B-114 to B-120, B-012** and stories **S-008, S-009, S-010** in the RegisterWeb sheet.

Architecture rules from [ADR 0001](../adr/0001-stack-and-architecture.md) and the conventions of
[MVP1](../mvp1/contracts.md) / [MVP2](../mvp2/contracts.md) still apply (actions → zod → `requireRole` → `callRpc`;
Thai text through next-intl; no business rule re-implemented in TypeScript; design tokens only, no raw colours).

Integration branch: `task/mvp2.2`. Each sub-agent first runs `git merge --no-edit task/mvp2.2`.

Build plan, approved on 2026-12-04: [2026-12-04-mvp2.2-safe-go-live.md](../superpowers/plans/2026-12-04-mvp2.2-safe-go-live.md).

## What was found (2026-12-04, `main` at f13c2b3)

B-114, B-115 and B-117 to B-119 were reproduced on a throwaway Postgres; B-116 and B-120 come from reading the schema and
the code.

| Bug | Found |
|---|---|
| B-114 | An admin changed a package price, the PromptPay number, VAT, the membership price, a user's role and branch: **0** rows in `audit_logs` |
| B-115 | `update_student` logs only the new values, and logs `medical_notes` in clear text |
| B-116 | `documents` has no seller columns; the receipt page reads name, address and tax ID from `branches` as they are today |
| B-117 | One admin called `request_void_document` and then `review_void_document(approve)` on the same receipt: accepted |
| B-118 | The cancelled receipt's payment still counts in "รับเงินวันนี้" (`getTodayTakings` does not read `documents.status`) |
| B-119 | A slip sent on 29 Nov and approved on 4 Dec got `payments.paid_at` = 4 Dec; the transfer date is stored nowhere |
| B-120 | One tick covers all data use; health data has no consent of its own; the accepted text version is not stored; the notice leaves out health data, height, weight, gender, Google email, retention periods, some rights and ages 10–19 |

## Demo script (definition of done)

The lead writes the Thai version in `docs/mvp2.2/demo-th.md`, and adds the steps to the `/dev` test panel.

1. **Settings history (#85):** the admin changes a package price, the PromptPay number and a teacher's role →
   "ประวัติการแก้ไข" shows three rows with who, old value and new value, all in Thai.
2. **Student edit (#85):** a teacher changes a nickname and the health note → the log shows the old and new nickname,
   and only "แก้ไขข้อควรระวังสุขภาพ" for the note.
3. **Receipt keeps its seller (#81):** sell a package, then change the branch address and legal name → the old receipt
   still shows the old details; a new receipt shows the new ones and the branch code (สำนักงานใหญ่ / สาขาที่ 00001).
4. **Second admin (#86):** admin A asks to cancel a receipt → A sees "ต้องให้ผู้ดูแลระบบอีกคนอนุมัติ" and cannot approve →
   admin B approves.
5. **Takings (#86):** the cancelled sale leaves the total of "รับเงินวันนี้" and appears under "ยกเลิกแล้ววันนี้".
6. **Transfer date (#87):** a parent sends a slip and picks yesterday → the teacher sees the date, corrects it if the slip
   says otherwise, and approves → the receipt shows วันที่ชำระ and วันที่ออก.
7. **Monthly sales file (#87):** the admin opens "ยอดขายรายเดือน", picks a month and branch, checks the totals and downloads
   the CSV → it opens in Excel with Thai text intact, every receipt number in the series is there, cancelled ones are
   marked, and the download is in the edit history.
8. **Health consent (#88):** a parent types a health note without ticking the health consent → a Thai error. With the tick
   it is sent, and the teacher sees both consents with date and version.
9. **Withdraw (#88):** the parent turns the health consent off in the portal → the note is deleted, and the history shows it.
10. **Privacy notice (#74):** `/privacy` opens without signing in, lists all data, periods, rights and contact, and has no
    `[ ]` placeholder left.
11. **Class list (#89):** a teacher opens a class on a phone → a child with a health note has a mark; one tap shows the note
    and a phone link to the parent. The kiosk and other branches never see it.
12. **Alert (#90):** five test errors within an hour → `/api/health` answers 503 and the health workflow fails, which emails
    the repo owner. When the nightly job has not run for 26 hours, the same happens.

**Out of this round:** month lock and corrections after filing (#101), ledger (#101), cash count (#102), PDF and full tax
invoice (#27), PDPA request page and automatic deletion (#57), VAT per item (only if answer 103 asks for it).

## Defaults while the answers are open

| Answer | Default built | If answered differently |
|---|---|---|
| 95, 104 document name and short-form invoice | Title as now | Change the title text; a full invoice stays with #27 |
| 102, 103 VAT | One switch per branch | "Mixed" needs VAT per item type: stop, the lead updates this file before launch |
| 105 tax month | Month of the transfer date | Change the month column used by `sales_month` |
| 106 file format | CSV with the columns below | Change columns and headers |
| 113 consent text, 114 periods, 115 contact | Draft text; the contact placeholder blocks launch, not the build | Replace text, raise `CONSENT_VERSION` |
| 128 second admin | Required | Keep the rule, drop nothing: the school names a second admin before launch |

## Database contract (lead, one migration `<date>_mvp2_2.sql`, tests `mvp2_2_test.sql`)

### Schema changes
- `branches`: `legal_name text`, `tax_branch_code text` with `check (tax_branch_code ~ '^[0-9]{5}$')` (`00000` = head office).
- `documents`: `seller_name`, `seller_branch`, `seller_branch_code`, `seller_address`, `seller_tax_id` (text) and
  `paid_on date not null` (the day the money was received: transfer date for slips, today at the counter). `paid_on` lives on
  the receipt because parents cannot read `payments`. Existing rows are filled from their branch and the Bangkok date of
  their payment. New trigger `documents_locked`: an issued document may change only its void columns and
  `status`; anything else raises `DOCUMENT_LOCKED`.
- `orders.vat_rate`, `orders.vat_inclusive`: the branch's VAT when the amounts were worked out (trigger `orders_vat`). The receipt
  takes them from the order, so switching VAT while a slip waits cannot print a rate that does not match the amount.
- `orders.transferred_on date` (slip orders). `payments.paid_at` keeps its meaning (when staff confirmed).
- `registrations`: `health_consent boolean not null default false`, `consent_version text`.
- `students.health_consent_at timestamptz`.
- `profiles.email`: the account holder can no longer change it (trigger `protect_own_role`), because `link_parent` finds the
  parent by it. Found in the review of this round; the hole is older.
- `consent_log`: `id`, `registration_id`, `student_id`, `kind` (`pdpa` / `health` / `publish`), `granted boolean`,
  `version text`, `note text`, `given_by uuid`, `created_at`. No delete, no update except filling an empty `student_id`.
  Read: the linked parent and staff of the branch. No direct writes.
- `app_errors` (`id`, `place`, `code`, `digest`, `created_at`) and `job_runs` (`job`, `ran_at`): RLS on, no policies, so
  only the functions below reach them. They hold no names, ids of people or input values. The migration adds one `job_runs`
  row so a new project does not start as broken.
- `audit_logs`: the migration removes `medical_notes`, `emergency_name` and `emergency_phone` values from existing
  `students` rows.

### History of direct writes (B-114)
One trigger function `audit_direct_write()` on every table a signed-in user can write without an RPC, with
`when (current_user = 'authenticated')`. Writes made inside a security definer function are skipped, because that function
logs itself (checked on Postgres 16: a direct update logged 1 row, the same update through an RPC logged none).

- **Trigger on 24 tables:** belt_ranks, branch_settings, branches, class_schedules, class_sessions, competition_results,
  competitions, exam_rounds, exam_topics, holidays, package_templates, payroll_runs, posts, price_settings,
  product_variants, products, profile_branches, profiles, promotions, review_queue, teacher_days, teachers, transactions,
  uniform_sizes.
- **Policy dropped:** `guardians_staff_write` (the app never uses it).
- **No trigger:** data_requests, registrations, teacher_day_claims (a person adds their own row; the row is the record).
- **Row written:** `action` = `create_setting` / `update_setting` / `delete_setting`, `entity` = table name, `data` =
  `{"changes": {"price": [1800, 999]}}`, `{"new": {…}}` or `{"old": {…}}`. An update that changes nothing (or only
  `updated_at`) writes nothing.
  - `entity_id` is a uuid: the row's `id`, or `branch_id` (branch_settings) or `profile_id` (teachers, profile_branches).
    `belt_ranks` and `uniform_sizes` have no uuid key: `entity_id` stays null and the key goes in `data.key`.
  - `branch_id`: the row's own `branch_id`; for `branches` its `id`; otherwise null (all branches).
  - `profiles`: `full_name`, `email` and `line_user_id` are logged as `true`, without values; `role` keeps both values.
- **Not covered:** changes made in the Supabase SQL Editor run as the database owner and are not logged. Who may open the
  Supabase project is checked in #73.
- **Guard test:** `mvp2_2_test.sql` lists the directly writable tables from `pg_policies` and fails if one has neither the
  trigger nor a place on the three-table list above. A new table cannot slip through later.

### RPC functions (security definer, role check first, granted to `authenticated` unless stated)

| Function | Who | Does | Returns | Error codes |
|---|---|---|---|---|
| `update_student(p_student, p_fields)` (changed) | staff of branch | Logs `{"changes": {field: [old, new]}}` for fields that really changed; `medical_notes`, `emergency_name`, `emergency_phone` are logged as `true` without values. A new health note needs `health_consent_at` | `{}` | existing + `HEALTH_CONSENT_REQUIRED` |
| `request_package_purchase(…, p_transferred_on date default null)` (changed) | linked parent | Stores the transfer date; null = today, so the web version that is live during a deploy keeps working; not in the future, not older than 30 days | existing | existing + `BAD_TRANSFER_DATE` |
| `review_order(p_order, p_approve, p_reason, p_transferred_on date default null)` (changed) | staff of branch | Null keeps the parent's date (or the day the slip was sent, for orders from before this round). A corrected date may not be later than the day the slip was sent, nor more than 30 days before it, and is logged with the old one | existing | existing + `BAD_TRANSFER_DATE` |
| `_fulfill_order` (changed, internal) | — | Sets `documents.paid_on`; membership start, renewal and the package's `paid_on` / `must_start_by` count from it (Spec v1: from the day of payment); copies the seller details to the document | existing | — |
| `review_void_document` (changed) | admin | Approving needs a different person from `void_requested_by`. Rejecting one's own request is allowed | existing | existing + `SAME_PERSON` |
| `reject_registration` (changed) | staff of branch | Also deletes the health note from the application: without a student the parent has no page to withdraw on | existing | existing |
| `approve_registration` (changed) | staff of branch | Copies the health consent to `students.health_consent_at`, fills `consent_log.student_id`. Without the consent the note is deleted from the application too | existing | existing + `HEALTH_CONSENT_REQUIRED` |
| `set_consent(p_student uuid, p_kind text, p_granted boolean, p_version text, p_note text)` | linked parent; staff of branch for a paper form (`p_note` required) | Kinds `health` and `publish`. Writes `consent_log` and the student's current state. Turning health off clears `medical_notes`, also in the `payload` of the child's registration | `{}` | `FORBIDDEN`, `BAD_INPUT`, `REASON_REQUIRED` |
| `sales_month(p_month date, p_branch uuid, p_log boolean)` | admin | Receipts paid in the month (`documents.paid_on`) plus older receipts cancelled in it; null branch = all. `p_log` writes `export_sales` to `audit_logs` | rows, see below | `FORBIDDEN`, `BAD_INPUT` |
| `log_app_error(p_place text, p_code text, p_digest text)` | `anon`, `authenticated` | Cuts each text to 80 characters; does nothing above 100 rows an hour; never raises | — | — |
| `app_health()` | `anon`, `authenticated` | `ok` = fewer than 5 errors in the last hour and `nightly_job` ran in the last 26 hours | `{ok, errors_1h, nightly_ok}` | — |
| `nightly_job` (changed) | cron | Also writes `job_runs` | — | — |

A `registrations` trigger refuses a non-empty `medical_notes` without `health_consent` (`HEALTH_CONSENT_REQUIRED`) and writes
the `pdpa`, `health` and `publish` rows of `consent_log`. Old function signatures are dropped, not kept beside the new ones.

### Existing callers the lead updates in the same change
- SQL: `tests/mvp2_test.sql`, `tests/review_fixes_test.sql`, `seed.sql`, `demo/cloud_demo.sql`, `dev/test_panel.sql` (new
  parameters, a second admin, health consent where a health note is set). Rules they already test stay tested.
- App: every caller goes through `features/payments/actions.ts`, `features/control/actions.ts` and
  `features/students/actions.ts`; each workstream updates the one it owns, after `database.types.ts` is regenerated.
- Docs: `docs/mvp2/demo-th.md` step 7.2 has one admin ask and approve; it now needs the second admin.
- Test panel: `features/devtools` finds only `docs/mvp<number>/`; its folder pattern must accept `mvp2.2`, and it gets the
  user `admin2@demo.test`.

### Monthly sales file
UTF-8 with BOM, one row per receipt, ordered by branch and receipt number. Thai headers: วันที่ชำระ, วันที่ออก, เลขที่, สาขา,
รหัสสาขา (สรรพากร), ชื่อผู้ประกอบการ, เลขประจำตัวผู้เสียภาษี, ลูกค้า, รายการ, วิธีชำระ, ยอดก่อน VAT, VAT, รวม, สถานะ (ออกแล้ว /
ยกเลิกแล้ว), วันที่ยกเลิก, เหตุผลที่ยกเลิก, หมายเหตุ ("ยกเลิกในเดือนนี้ ขายเดือนก่อน" when it applies). Totals are on the page, not
in the file, and leave cancelled receipts out. A cell that starts with `=`, `+`, `-` or `@` gets a leading `'`.

### SQL tests (at least)
Each bug above as a failing-before test; a price change logs old and new; an RPC write is not logged twice; a teacher, a
parent and anon cannot read `audit_logs`, `app_errors`, `job_runs` or another child's `consent_log`; a document's total or
seller cannot be updated; same-person approve refused and a second admin accepted; transfer date in the future and 31 days
old refused; a slip sent on the last day of a month and approved in the next lands in the first month; a renewal counts
from the transfer date; a receipt sold in one month and cancelled in the next appears in both months' files with the right
note; a health note without consent refused on register, approve and edit; withdrawal clears the note; `app_health` flips
at 5 errors and at 26 hours.

## Workstreams and file ownership

A workstream edits **only** the paths it owns. Anything else goes in its final report as a request. The lead first creates
the migration, types, the empty `accounting` namespace, all error codes in `common.json` and `ERROR_CODES`, the nav item
"ยอดขายรายเดือน" (`/admin/sales`) and the Figma screens each workstream follows.

| WS | Owns |
|---|---|
| **Lead** (#90 and shared) | `packages/db/**`, `apps/web/src/lib/**`, `src/components/**`, `src/i18n/**`, `src/features/devtools/**`, `messages/th/common.json`, `src/instrumentation.ts` (new), `src/app/api/health/route.ts` (new), `.github/workflows/health.yml`, `docs/**` |
| **WS1 control** (#81 #85 #86) | `features/control/**`, `features/admin/**`, `features/sales/**`, `(app)/admin/{audit,queue,branches}/**`, `(app)/receipts/**`, `messages/th/{control,admin,receipt,sales}.json` |
| **WS2 money** (#86 takings, #87) | `features/payments/**`, `features/accounting/**` (new), `(app)/admin/sales/**` (new), `(app)/portal/buy/**`, `(app)/staff/payments/**`, `messages/th/{payments,cashier,accounting}.json` |
| **WS3 consent and care** (#74 #88 #89, B-012) | `features/register/**`, `features/portal/**`, `features/students/**`, `features/attendance/**`, `(app)/register/**`, `(app)/portal/page.tsx`, `(app)/portal/history/**`, `app/privacy/**`, `(app)/staff/{registrations,students,sessions}/**`, `messages/th/{register,portal,privacy,students,attendance}.json` |

The three workstreams touch no common file and run at the same time, after the lead's part is merged into the
integration branch.

### WS1 notes
- `/admin/audit`: labels for the three new actions, `export_sales`, `set_consent` and every table above. Columns of tables
  that have a screen today (branches, branch_settings, package_templates, price_settings, class_schedules, profiles,
  profile_branches) get a Thai label and show "เดิม → ใหม่"; the rest show the table name and the number of changed fields.
- `/admin/branches/[id]`: legal name and Revenue Department branch code (Figma 09, D7). The existing tax-ID warning also
  covers these two when VAT is on. A missing value warns; it does not block a sale.
- Receipt: seller from the document, never from `branches`. Shows วันที่ชำระ (`documents.paid_on`) and วันที่ออก.
- `/admin/queue` and the receipt page: the requester sees the reason instead of an approve button.

### WS2 notes
- Purchase step 3 (แนบสลิป): "วันที่โอน" date field, default today, limits as in the RPC.
- Review: the date next to the amount, editable before "ยืนยันรับเงิน"; the checklist line about the date stays.
- `getTodayTakings` and `getReviewedToday` leave cancelled receipts out of every total and list them separately.
- `/admin/sales`: month and branch pickers, totals (count, net, VAT, total, cancelled), table, "ดาวน์โหลด CSV"
  (route handler, `requireRole("admin")`, `sales_month(..., p_log = true)`).

### WS3 notes
- `features/register/consent.ts`: `CONSENT_VERSION = "2026-12"`. Each version's full Thai text is kept in
  `docs/privacy/consent-<version>-th.md` (the lead adds it) so an old consent can always be read.
- Registration form: a third consent box for health data, shown with the health note. Optional; required only when the note
  has text. Button text "เพิ่มนักเรียน" (B-012).
- Portal receipt list: วันที่ชำระ comes from `documents.paid_on`.
- Applications sent before this round can hold a health note without a health consent. The approve form then sends an empty
  note and says so; staff record a paper consent on the student page and add the note again.
- Portal: "ความยินยอม" section per child with the health and publish switches, date and version, confirm before turning off.
- Staff: registration and student pages show each consent with date and version; "บันทึกความยินยอมจากเอกสาร" records a paper form.
- `/privacy`: all data items in B-120, periods, full list of rights including complaint to the PDPC, ages 10–19, contact.
- Class list: the mark and the sheet with note and phone (first guardian, or the emergency contact for adults). Read only on
  the staff roster page. Never added to a kiosk query.

### Lead notes (#90)
- `lib/report-error.ts` calls `log_app_error`; used by `callRpc` for `UNKNOWN`, by `putFile` and the registration insert when
  they fail, and by `onRequestError` in
  `src/instrumentation.ts`. First prove on a preview build that OpenNext runs `onRequestError`; if it does not, report from
  an `app/error.tsx` boundary instead (the app has none today).
- `/api/health` is public (add it to the signed-out paths in `lib/supabase/middleware.ts`), returns only `{ok}` with 200 or
  503, and is never cached.
- `health.yml`: check `/api/health` too, every 30 minutes. The workflow stays disabled until prod exists (see the roadmap).

## Verification
- Each workstream: typecheck, lint, test and build; smoke test of its pages per role against local Supabase; no English on
  screen; report of files, commands with results, anything not done.
- Lead: `pnpm db:test`, `packages/db/scripts/check-security.sh`, `pnpm test`, the CI and Security runs, the ADR 0001 data
  access rules, the MVP1 and MVP2 demo scripts again (the RPC changes touch both), then the demo above on phone, iPad and
  laptop sizes.
- Before launch, on staging: the migration on a copy with existing receipts and pending slips.
- `seed.sql` and `cloud_demo.sql` gain: a second admin, legal name and branch code, a child with a health note and consent,
  a pending slip from last month, a receipt cancelled in the month after its sale.
- `docs/mvp2/go-live-checklist-th.md` gains: two admins, legal name and branch code, first monthly file checked by the
  accountant, contact details on `/privacy`, the leak procedure (who decides, 72 hours).
