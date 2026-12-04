# MVP3a contracts (Release 2: class types, old students, branch moves, adult sign-up)

Every sub-agent builds against this file. Change it only through the lead, never inside a workstream.
Cards **#91, #92, #97, #110** on Figma page 06. Why this round comes now: [roadmap](../roadmap.md).
Rules: sheet tab **แพ็กเกจและคลาส** (table "ตกลงแล้ว"), **คำถาม Story** 13–17, 36–37, 45–46, 50, 52, 55–91, 126, 132–140,
stories **S-004** and **S-011**, and Spec v1 (บัญชีลูกค้า, สาขา, ฟอร์มสมัคร). Screens: Figma page 09, section **MVP3a**.

Architecture rules from [ADR 0001](../adr/0001-stack-and-architecture.md) and the conventions of
[MVP1](../mvp1/contracts.md), [MVP2](../mvp2/contracts.md) and [MVP2.2](../mvp2.2/contracts.md) still apply (actions → zod →
`requireRole` → `callRpc`; Thai text through next-intl; no business rule only in TypeScript; design tokens only, no raw
colours; touch targets at least 44 px).

Integration branch: `task/mvp3a`. Each sub-agent first runs `git merge --no-edit task/mvp3a`.
Build plan: [2026-12-05-mvp3a.md](../superpowers/plans/2026-12-05-mvp3a.md).

## Demo script (definition of done)

The lead writes the Thai version in `docs/mvp3a/demo-th.md` and adds the steps to the `/dev` test panel.

1. **Timetable (#91):** the admin adds an Athletes class and a "4–8 ปี" Basic class at สาขาสอง, and creates the next 4 weeks.
2. **Packages (#91):** the packages page groups by class type and shows where each one sells. The admin changes a weekly
   limit and a regular price → both are in the edit history, old → new.
3. **Branch rule (#91):** a parent at สาขาหลัก sees only Basic packages; at สาขาสอง also Athletes, Poomsae and the combined one.
   The 3-month packages show the regular price crossed out.
4. **Booking (#91):** the teacher books a Basic 8-session package: only Basic classes are listed, a class outside the child's
   age has a mark but can be picked, a third class in one week and a second class on one day are refused in Thai.
5. **Exam count (#91):** check in to a Basic class → the exam count goes up by 1. Check in to an Athletes class → it does not.
   Cancelling the Athletes check-in does not lower it.
6. **Renewal (#91):** sell the same kind of package again while the first has sessions left → the new one says it waits, and
   booking it before the first is used up is refused. An Athletes package can be booked at once.
7. **Import (#92):** the manager imports the CSV with sessions left and exam count → the student has the package with the
   right sessions and expiry, no receipt, and the sales file of the month does not change.
8. **One old student (#92):** the teacher adds a child with name and birth date → the QR is on the teacher's screen and on the
   iPad within seconds → a parent who has no child yet scans it, signs in, fills in the rest → the child is on the parent's
   home page. The same QR opened again says it cannot be used.
9. **Wrong person (#92):** the teacher unlinks the account as "สแกนผิดคน" with a reason → that account no longer sees the
   child, what it filled in is gone, and a new QR can be opened.
10. **Branch move (#97):** the admin moves a child who has sessions left: refused until "ย้ายแพ็กเกจไปด้วย" is ticked → booked
    classes are cancelled, belt, membership, history and card code stay, the old branch's teacher no longer finds the child,
    and the history says who, when and why. Moving an Athletes package to สาขาหลัก is refused with the reason.
11. **Adult (#110):** a person of 20 or older applies without a guardian, with their own number and an emergency contact.
12. **Second guardian (#110):** a parent adds a second guardian → the teacher sees both, also after approval.

**Out of this round:** parents choosing classes and weekly repeat (#93), calendar (#94), leave, make-ups and holidays (#95,
#15), uniform with the first package (#49), friend discount (#48), exams (MVP4a), teacher mode on the iPad (#77), changing a
guardian's phone (#107), a setting that closes the old-student page after launch.

Known and left for #95: a booking that ends as "ขาด" still does not use up a session (`sessions_used` counts check-ins), so
staff can book that session again in another week.

## Defaults while the answers are open

| Answer | Default built | If answered differently |
|---|---|---|
| 132 which branch sells what | A branch sells a package only if its active weekly timetable has every class type in it | Set `package_templates.branch_id` per row; drop the check in `branch_templates` |
| 133 week | Monday to Sunday, Bangkok | Change `date_trunc('week', …)` in `book_sessions` and `weekStart` in `packages/domain` |
| 134 packages sold before | Basic, no weekly limit | Update `student_packages.weekly_limit` in a later migration |
| 135 renewal | Waits only behind an older package that shares a class type | Remove the overlap condition in `package_blocked_by` |
| 136 QR | Staff page opens it, iPad shows it | Teacher mode (#77) adds a button on the iPad |
| 137 wrong scan | Staff of the branch unlink, with a reason | Change the role check of `unlink_parent` to admin |
| 138 who enters carried-over sessions | Teachers too; every one is in the edit history | Refuse the package fields for teachers in `add_old_student` |
| 139 moving a package the new branch cannot teach | Refused | Drop the check in `move_student` |
| 140 names on screen | เบสิค, นักกีฬา, พุมเซ่, วิ่งเช้า; 4–8 ปี, 9 ปีขึ้นไป, ทุกวัย | Change `classType.*` and `ageGroup.*` in `common.json` |

## Database contract (lead, one migration `20261206000001_mvp3a.sql`, tests `mvp3a_test.sql`)

### Schema changes
- `create type class_type as enum ('basic', 'athletes', 'poomsae', 'run')`.
- `class_schedules`, `class_sessions`: `class_type not null default 'basic'`, `age_min smallint`, `age_max smallint` (null = no
  limit, 0–99, min ≤ max). Sessions copy all three from their schedule.
- `package_templates`: `class_types class_type[] not null default '{basic}'` (at least one, no repeats), `weekly_limit int`
  (null = none), `list_price numeric(10,2)` (null = none; must be above `price`).
- `student_packages`: snapshot of `class_types` and `weekly_limit`; `carried_over boolean not null default false` and
  `opening_expires_on date` for sessions brought from the old system (no order item, price 0, no receipt). `queue_after` is
  dropped: nothing ever wrote it, and what a package waits for is worked out (`package_blocked_by`).
- `attendances.counts_for_exam boolean not null default true`.
- `students`: `first_name_en` and `last_name_en` may be null (the parent fills them in from the QR); `phone text`, the
  student's own number, used for adults.
- `student_claims`: `id`, `student_id`, `token text unique`, `created_by`, `created_at`, `expires_at` (7 days), `show_until`
  (on the iPad until), `used_at`, `used_by`, `filled text[]` (student columns the parent filled in). RLS on, no policies.
- Templates: the four existing ones become Basic with limits 1, 2, 3 and none; the rest of the poster is added with
  `branch_id` null (prices from the sheet tab; 90-day packages hold 3× the sessions and allow 3 make-ups).
- `bookings_read`, `attendances_read`: staff of the row's own branch may also read it, so an old class list keeps its numbers
  after a student moves away.

### RPC functions (security definer, role check first, granted to `authenticated` unless stated)

| Function | Who | Does | Returns | Error codes |
|---|---|---|---|---|
| `branch_teaches(p_branch, p_types)` | internal, also `authenticated` | Every type is in the branch's active weekly timetable | boolean | — |
| `branch_templates(p_branch)` | signed in | Active templates the branch can sell, by `sort_order`, `price`. Screens use this, never `package_templates` directly (the admin page excepted) | rows of `package_templates` | — |
| `purchase_options(p_student)` (changed) | linked parent, staff | Templates from `branch_templates`, each with `class_types`, `weekly_limit`, `list_price` | existing + fields | existing |
| `_create_package_order` (changed, internal) | — | Refuses a package the branch cannot teach | existing | existing + `CLASS_TYPE_UNAVAILABLE` |
| `_fulfill_order` (changed, internal) | — | Copies `class_types` and `weekly_limit` to the student's package | existing | — |
| `generate_class_sessions` (changed) | admin, manager of branch | Copies type and ages | existing | existing |
| `class_schedules` trigger | — | Changing type, ages or capacity updates the schedule's sessions from today on. A `class_sessions` trigger refuses a type that a student booked there cannot use | — | `SCHEDULE_BOOKED` |
| `package_blocked_by(p_package, p_date)` | internal, also `authenticated` | The older package of the same student and branch that shares a class type and can still be used for a class on that date; null if none | uuid | — |
| `book_sessions(p_package, p_sessions)` (changed) | staff of branch | Also checks, in this order: class type; one class a day for packages with a session count; weekly limit (bookings not cancelled and not make-ups, Monday to Sunday); older package first. Age is never checked: staff may cross age groups | existing | existing + `CLASS_TYPE_MISMATCH`, `SAME_DAY`, `WEEKLY_LIMIT`, `PACKAGE_QUEUED` |
| `record_checkin` (changed) | existing | Only a Basic class adds to `exam_counter`; the attendance remembers it | existing | existing |
| `void_attendance` (changed) | admin | Takes 1 off `exam_counter` only if the attendance counted. A carried-over package goes back to its opening dates | existing | existing |
| `import_students` (changed) | admin, manager of branch | New columns, see below. English names may be empty | existing | existing + row codes |
| `add_old_student(p_branch uuid, p_row jsonb)` | staff of branch | One row with the same checks as the import | `{errors, student_id, code}` | `FORBIDDEN` |
| `open_student_claim(p_student uuid)` | staff of branch | Returns the student's unused QR, or makes one; shows it on the iPad for 10 minutes | `{token, expires_at, show_until}` | `FORBIDDEN`, `ACCOUNT_LIMIT` |
| `hide_student_claim(p_student uuid)` | staff and kiosk of branch | Takes it off the iPad; the QR still works | `{}` | `FORBIDDEN` |
| `kiosk_claim(p_branch uuid)` | staff and kiosk of branch | The QR to show now | `{student_id, token, name, show_until}` or null | `FORBIDDEN` |
| `claim_info(p_token text)` | signed in | What the parent sees before confirming. No birth date, no health data | `{name, nickname, branch, belt_rank_id, adult, needs_names, needs_consent}` | `CLAIM_INVALID` |
| `claim_student(p_token text, p_details jsonb)` | role `customer` | Links the account, fills only empty student fields, adds the guardian, records the consents, uses up the QR | `{student_id}` | `FORBIDDEN`, `CLAIM_INVALID`, `ALREADY_LINKED`, `ACCOUNT_LIMIT`, `PDPA_REQUIRED`, `HEALTH_CONSENT_REQUIRED`, `GUARDIAN_REQUIRED`, `EMERGENCY_REQUIRED`, `FIELDS_REQUIRED` |
| `unlink_parent(p_student uuid, p_account uuid, p_wrong_person boolean, p_reason text)` | staff of branch | Removes the link. Wrong person: also withdraws the consents that account gave, clears the health note, and removes what it filled in and its guardian row | `{}` | `FORBIDDEN`, `REASON_REQUIRED`, `NOT_LINKED` |
| `move_student(p_student uuid, p_branch uuid, p_with_packages boolean, p_reason text)` | admin | See below | `{cancelled, packages}` | `FORBIDDEN`, `REASON_REQUIRED`, `SAME_BRANCH`, `ORDER_PENDING`, `PACKAGE_ACTIVE`, `CLASS_TYPE_UNAVAILABLE` |
| `approve_registration` (changed) | staff of branch | Also stores `phone`. Otherwise as before (it already takes two guardians) | existing | existing |
| `update_student` (changed) | staff of branch | Also `phone`, logged as `true` without the value | existing | existing |

`claim_student` details: `{first_name_en, last_name_en, nickname, gender, height_cm, phone, emergency_name, emergency_phone,
medical_notes, guardian: {full_name, relation, phones: []}, pdpa: true, health: bool, publish: bool, version}`.

**Who must be reachable.** `_check_contacts(birth_date, details)`: a child needs at least one guardian with a name, relation
and phone (`GUARDIAN_REQUIRED`); a student who is 20 or older needs `phone`, `emergency_name` and `emergency_phone`
(`EMERGENCY_REQUIRED`). Used by `claim_student` and by a trigger on `registrations` for inserts made by the app
(`current_user = 'authenticated'`).

**`package_blocked_by`.** An older package blocks a class on day *d* when it is active, shares a class type, still has a
session that is neither used nor booked (or is unlimited), and *d* is not after its last day. The last day is `expires_on`,
or the first booked day + duration − 1 when it has not started, or open-ended when nothing is booked yet (then it blocks
until `must_start_by`).

**`move_student`.** Active packages with something left need `p_with_packages`; then each must be teachable at the new branch
and moves with its sessions and dates. Bookings from today on that are still `booked` are cancelled. Membership, belt, exam
count, history and card code are not touched. A slip waiting for review blocks the move. One `audit_logs` row with from, to,
reason, number of cancelled bookings and packages.

**Import columns** (after the existing 13; all optional): `exam_count` (whole number 0–999), `package` (the package's name as
on the packages page, for example `8 ครั้ง / 30 วัน`), `sessions_left`, `package_expires_on`.
- `package` empty → the other two must be empty (`REQUIRED` on `package`). Unknown or not sold at the branch → `BAD_PACKAGE`.
- A package with a session count needs `sessions_left` from 1 to its total (`BAD_NUMBER`); an unlimited one must leave it
  empty (`BAD_NUMBER`).
- `package_expires_on`: from today to today + the package's days − 1 (`BAD_DATE`). Empty means not started, which is only
  allowed when all sessions are left (`REQUIRED`).

### SQL tests (at least)
Every refusal above and its nearest accepted case; Monday/Sunday boundary of the week; cancelled bookings free the day and
the week; unlimited packages take two classes a day; Athletes limit of 5; combined package books Basic and Athletes but not
Poomsae; exam count for Basic only, both ways; a renewal waits, stops waiting when the first is used up, expired or voided,
and Athletes beside Basic never waits; schedule edit moves future sessions, not past ones, and is refused when booked;
import of each new column, good and bad; a carried-over package has no document and does not show in `sales_month`; voiding
the first check-in of a carried-over package keeps its expiry; QR: second use, expired, third account, staff account,
another branch's teacher, anon; consent and filled fields after a claim and after a wrong-person unlink; a second parent's
claim leaves the first one's consents alone; move with each refusal; teacher and manager cannot move; a child without a
guardian and an adult without an emergency contact are refused on insert as `authenticated`.

### Existing callers the lead updates in the same change
Tests and seeds that book two classes a day or more classes a week than the package allows, or sell at a branch without a
timetable; `seed.sql`, `demo/cloud_demo.sql` and `dev/test_panel.sql` get a second branch **สาขาสอง** (`TWO`) with Basic,
Athletes, Poomsae and morning-run classes, a teacher there (`teacher2@demo.test`, local only), and a student with an Athletes
package. The test panel's folder pattern accepts `mvp3a`.

## Shared code (lead, before the workstreams start)

- `packages/domain/src/classes.ts`: `CLASS_TYPES`, `weekStart(date)`, `ageOn(birth, date)`, `ageFits(age, min, max)`, with tests.
- `apps/web/src/lib/class-label.ts`: `classTypesText`, `ageGroupText`, `sessionKind` ("เบสิค · 4–8 ปี") and `packageLabel`
  ("แพ็กเกจเบสิค 8 ครั้ง / 30 วัน"). Every screen uses these; nothing else builds a package name.
- `common.json`: `classType.*`, `ageGroup.*`, `package.*`, all new error codes; `lib/utils.ts` `ERROR_CODES`.
- Middleware: a signed-out visitor of `/claim/<32 hex>` gets the cookie `rw_claim` (15 minutes, httpOnly, lax) and goes to
  `/login`; `/` sends a signed-in user with that cookie to the claim page. The claim page clears it.
- Stubs that the workstreams own afterwards: `features/claim/components/parent-accounts.tsx`,
  `features/move/components/move-branch-button.tsx`, both already placed on the student page; `claim.json`, `move.json`.
- Edit-history labels for every new action and column (`features/control/audit*`).

## Workstreams and file ownership

A workstream edits **only** the paths it owns. Anything else goes in its final report as a request.

| WS | Owns |
|---|---|
| **Lead** (shared and #91) | `packages/**`, `docs/**`, `apps/web/src/lib/**`, `src/components/**`, `src/i18n/**`, `src/app/page.tsx`, `features/{admin,sales,booking,payments,trial,control,devtools,portal,belts}/**`, `features/attendance/**` until the workstreams start, all other pages, `messages/th/{common,admin,sales,booking,payments,trial,portal,control}.json` |
| **WS-A old students** (#92) | `features/import/**`, `features/claim/**`, `features/checkin/**`, `app/claim/**`, `app/kiosk/**`, `(app)/admin/import/**`, `(app)/staff/students/new/**`, `public/templates/**`, `messages/th/{import,claim,checkin}.json` |
| **WS-B branch move** (#97) | `features/move/**`, `features/attendance/**`, `(app)/staff/sessions/**`, `messages/th/{move,attendance}.json` |
| **WS-C sign-up** (#110) | `features/register/**`, `features/students/**`, `(app)/register/**`, `(app)/staff/registrations/**`, `messages/th/{register,students}.json` |

They touch no common file and run at the same time, after the lead's part is on the integration branch.

### WS-A notes (Figma D10, D10b, K7, M8, M8b)
- `/staff/students/new` ("เพิ่มนักเรียนเก่า", staff): the form of D10, errors next to their fields from `add_old_student`, then
  the QR view of D10b. The lead adds the button on `/staff/students`.
- QR content: `<origin>/claim/<token>`. Reuse the QR code drawing the app already has (`features/card`, `features/payments/qr.ts`).
- Student page card "บัญชีผู้ปกครอง" (`parent-accounts.tsx`): linked accounts with name and email, "เปิด QR ให้ผู้ปกครอง", the
  existing "เชื่อมด้วยอีเมล" dialog, and "ยกเลิกการเชื่อม" with the choice "สแกนผิดคน" / "เหตุผลอื่น" and a reason.
- Kiosk: ask `kiosk_claim` every 5 seconds from the browser client while the page is visible, not through a server action
  (it would use a Worker request each time). Show K7 over the scan area. A card scanned meanwhile still checks in.
- Claim page: works on a phone at 360 px; a staff account sees why it cannot claim; `CLAIM_INVALID` shows M8b. Consent texts
  and `CONSENT_VERSION` come from `features/register/consent.ts`, read only.

### WS-B notes (Figma D3d)
- `move-branch-button.tsx`: admins only; shows the active packages and the number of classes that will be cancelled before
  confirming; after the move it stays on the student page.
- Class list of the old branch: a check-in or booking whose student the teacher may no longer read shows
  "นักเรียนที่ย้ายสาขาแล้ว" and still counts.

### WS-C notes (Figma M6e, M6f)
- The form switches when the birth date makes the student 20 or older: no guardian block, own phone, emergency contact, and
  consent text in the first person. Typed guardian text is kept if the date is changed back.
- "เพิ่มผู้ปกครองคนที่ 2" opens the second block; an empty second block is not sent, a half-filled one is an error.
- Application page, approve form and student page show `phone`, the emergency contact and both guardians.
- If the adult consent wording differs from the stored text, add it to `docs/privacy/consent-2026-12-th.md` through the lead.

## Verification
- Each workstream: typecheck, lint, test and build; its pages per role against local Supabase; no English on screen; a report
  of files, commands with results, and anything not done.
- Lead: `pnpm db:test`, `check-security.sh`, `pnpm test`, build, the ADR 0001 data access rules, the demo scripts of MVP1, MVP2
  and MVP2.2 where a rule changed, then the demo above on phone, iPad and laptop sizes, on a separate local database.
- Staging: only after the owner's OK.
