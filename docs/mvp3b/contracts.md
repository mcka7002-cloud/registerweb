# MVP3b contracts (Release 2: parents pick classes, calendar, notices, follow-up list, injuries, phone numbers)

Every sub-agent builds against this file. Change it only through the lead, never inside a workstream.
Cards **#93, #94, #96, #98, #99, #107** on Figma page 06. Why this round comes now: [roadmap](../roadmap.md).
**Not in this round:** holidays, leave and make-ups (#95, #15); they wait for answer 72.
Rules: sheet tab **คำถาม Story** 7, 8, 10, 12, 33–35, 56, 57, 61, 69, 73, 74, 86, 88, 123–125, 129, 130 and 141–147; stories
**S-001, S-003, S-012, S-013, S-014**; bugs **B-013, B-014** (tab MVP1 Review, rows 13 and 14).
Screens: Figma page 09, section **MVP3b** (node 344:1852): M2c, M2d, M9, M9b, M9c, M10, M11, T1e, T5, D3e, D3f, D11, D11b,
D12, D12b.

Architecture rules from [ADR 0001](../adr/0001-stack-and-architecture.md) and the conventions of [MVP3a](../mvp3a/contracts.md)
still apply (actions → zod → `requireRole` → `callRpc`; reads through RLS or a read RPC; Thai text through next-intl; no
business rule only in TypeScript; design tokens only; touch targets at least 44 px).

Integration branch: `task/mvp3b`. Each sub-agent first runs `git merge --no-edit task/mvp3b`.
Build plan: [2026-12-05-mvp3b.md](../superpowers/plans/2026-12-05-mvp3b.md).

## Demo script (definition of done)

The lead writes the Thai version in `docs/mvp3b/demo-th.md` and adds the steps to the `/dev` test panel.

1. **Weekly classes (#93):** ภูมิ's parent pays for Basic 8 sessions → home shows "ภูมิยังไม่ได้เลือกวันเรียน" (M2c) → picks
   Monday and Wednesday and the first day (M9) → sees the 8 dates and the last day of the package (M9b) → confirms → home
   shows "ทุกวันจันทร์และพุธ" and the 8 classes in the calendar. Picking one day, two classes on one weekday, or a class
   outside the child's age is refused or not offered. A class the child already had as a regular class is offered even if the
   age no longer fits (answer 86). A full class can be picked; the teacher's class list shows it over capacity.
2. **One at a time (#93):** ณัท's parent books morning-run classes one by one (M9c); the count goes down; a sixth is refused;
   there is no cancel button. An unlimited Athletes package refuses a sixth class in one week.
3. **Teacher books instead (#93, answer 35):** for a paid package nobody picked, the teacher books with the existing dialog →
   the parent's "ยังไม่ได้เลือกวันเรียน" card goes away.
4. **Calendar (#94):** the parent home shows the month with booked, attended and absent days and "วันนี้"; a day opens its
   class; the previous and next month can be opened.
5. **Change the regular class (#93, answer 129):** a teacher opens "เปลี่ยนคาบประจำ" (D3f), picks Wednesday and Friday from a
   date → bookings from that date move, past ones stay, Friday shows "เต็มแล้ว", a Saturday 4–8 class shows "อายุไม่ตรงช่วง"
   but can be picked → the parent's calendar shows the new days at once; the student page says who changed it and when.
6. **Notices (#96):** the manager of สาขาหลัก posts a notice with an end date (D12b, with preview) → a สาขาหลัก parent sees it at
   once (M2d), a สาขาสอง parent does not. The admin posts one for every branch. The manager cannot take that one down; the
   admin can. After its end date it is gone. The list says who posted and who took down. (MVP3b.1, answer 145) The manager
   edits the text or the end date of a notice that still shows ("แก้ไข", D12c): parents see the new text at once, the list
   says "แก้ไขแล้ว N ครั้ง · ล่าสุดโดย …" and "ดูประวัติการแก้" shows every earlier text. A taken-down or ended notice
   cannot be edited; the manager cannot edit the all-branch one.
7. **Follow-up list (#98):** a child with no class for 14 days and a child whose package ended 7 days ago are on the list of
   their branch (D11), oldest first; the menu shows the count. The teacher logs "ไม่รับสาย", then "คุยแล้ว" with a note (D11b)
   → both stay. "แจ้งว่าเลิกเรียน" takes the child off. A check-in or a new package takes a child off by itself. A สาขาหลัก
   teacher does not see สาขาสอง children.
8. **Injury (#99):** from the class list (T1e) the teacher opens "บันทึกการบาดเจ็บ" (T5), picks the child from the class, presses
   the call button (the time fills in) and saves → the manager sees it on the student page (D3e) and edits it → "แก้ไข 1 ครั้ง"
   with the history. The parent sees the record in the history page (M11) only; since MVP3b.1 (answer 146) the parent's home
   has no injury card. Nobody can delete it. A teacher of the other branch cannot see it.
9. **Phone numbers (#107):** the parent adds a second number and saves (M10) → the teacher sees it on the student page with
   "ผู้ปกครองเพิ่มเบอร์ … เอง เมื่อ …" and the history, and the class list uses it. A fourth number, an empty list and a bad
   number are refused in Thai.
10. **B-013:** the portal no longer says "ครูเป็นผู้จองคลาสให้…".

**Out of this round:** holidays, leave and make-ups (#95, #15); parents cancelling a booking (answer 142); email or LINE
messages for notices and injuries; pictures in notices; an adult student's own number on M10 (staff edit it).

Known and left for #95: a booking that ends as "ขาด" does not use up a session (`sessions_used` counts check-ins), so a weekly
package can end with a session nobody booked. The teacher books it with the existing dialog until #95 adds make-ups.

## Defaults while the answers are open

Blank answers in the sheet mean the recommendation stands; these are built now.

| Answer | Default built | If answered differently |
|---|---|---|
| 129 who changes the regular class | Teachers, managers and admin of the branch (B-014 closes) | Restrict `change_regular_classes` to admin |
| 130 parents change their phone | Parents change their own numbers; staff see the history | Drop `update_my_phones` and the M10 page |
| 141 unlimited packages | Parent books one class at a time, like the morning run | Staff book them; hide the portal button |
| 142 parents cancel | Not in this round | Add a cancel RPC with a cut-off time |
| 143 "แจ้งว่าเลิกเรียน" | Takes the child off the list until a later check-in or package | Keep on the list with a tag |
| 144 #96 and #98 before #95 | Built now; leave counts as absence until #95 | Move #96 and #98 after #95 |
| 145 notices | **Answered (MVP3b.1):** the text and end date can be edited while the notice shows, with history. Built as: same people as take-down (admin any, a manager only their branch's), parents see the latest text with no tag, staff see the history. Admin takes down any, a manager only their branch's; end date at most 90 days ahead; parents see every live notice, newest first | Who may edit waits for answer 152: change the role check in `edit_notice` (and `list_notices.can_edit`) |
| 146 injury card on the parent home | **Answered (MVP3b.1): no card on the home page.** The parent reads injuries in the history page only (M11); no card and no 7-day window | n/a |
| 147 injury record and health consent (lawyer) | Recorded for every child; the privacy notice says why. Must have a real answer before go-live | Refuse in `record_injury` without `health_consent_at` |

## Database contract (lead, one migration `20261207000001_mvp3b.sql`, tests `mvp3b_test.sql`)

### How a package is booked
`_package_mode(student_packages)` (internal):
- **weekly**: has a session count, a weekly limit, and no `run` type (answers 7, 8, 12). The parent picks `weekly_limit`
  different weekdays once; the system books them every week.
- **single**: unlimited, or a `run` package (answers 88, 141). The parent books one class at a time.
- **staff**: a session count without a weekly limit (sold before MVP3a). Only staff book, as now.

### Schema changes
- `student_packages`: `regular_schedules uuid[]` (null = not chosen), `regular_set_by uuid references profiles`,
  `regular_set_at timestamptz`.
- `notices`: `id`, `branch_id` (null = every branch), `body text` (1–200 characters after trimming), `show_until date`,
  `created_by`, `created_at`, `taken_down_by`, `taken_down_at`. RLS select: a customer sees live notices (not taken down,
  `show_until >= bkk_today()`) of the branches of their students and the all-branch ones; staff see every notice of their
  branches and the all-branch ones. No write policies.
- `follow_up_calls`: `id`, `student_id`, `branch_id`, `result follow_up_result` (`'talked' | 'no_answer' | 'quit'`), `note text`
  (0–300), `called_by`, `called_at`. RLS select: `staff_sees_student(student_id)`.
- `injury_reports`: `id`, `student_id`, `branch_id`, `class_session_id` (nullable), `occurred_at timestamptz`, `what_happened`,
  `care_given` (each 1–1,000), `helpers text` (0–200, teachers who helped, as typed), `parent_informed_at timestamptz`
  (nullable), `created_by`, `created_at`, `updated_by`, `updated_at`, `edit_count int not null default 0`.
  `injury_report_edits`: `id`, `report_id`, `edited_by`, `edited_at`, `before jsonb` (the fields before the edit).
  RLS select on both: `staff_sees_student`; parents read through `student_injuries` only. No write or delete policies.
- `guardian_phone_changes`: `id`, `guardian_id`, `student_id`, `before text[]`, `after text[]`, `changed_by`, `changed_at`.
  RLS select: `staff_sees_student(student_id)`.
- Audit labels for every new action (`features/control/audit*`).
- Guardian link (found while building): `approve_registration` never set `guardians.account_id`, so no parent who
  signed up through the form could use `update_my_phones`. A trigger on `registrations` links the first guardian
  (`sort_order` 1) to the applying customer account when the application is approved; approved students are back-filled.
  Accounts linked later by email (`link_parent`) still have no guardian row of their own and see the branch note on M10.

### RPC functions (security definer, role check first, granted to `authenticated` unless stated)

| Function | Who | Does | Returns | Error codes |
|---|---|---|---|---|
| `_book_sessions(pk, ids)` (internal) | — | The checks and inserts of `book_sessions` without the role check | `{booked}` | as `book_sessions` |
| `book_sessions` (changed) | staff of branch | Role check, then `_book_sessions` | existing | existing |
| `_ensure_sessions(p_schedule, p_from, p_to)` (internal) | — | Creates the schedule's missing sessions in the range, skipping holidays, like `generate_class_sessions` | count | — |
| `generate_class_sessions` (changed) | admin, manager of branch | Role check, then a role-free `_generate_sessions` | existing | existing |
| `nightly_job` (changed) | cron | Also runs `_generate_sessions(branch, today, today + 27)` for every branch | — | — |
| `regular_class_options(p_package uuid)` | linked parent, staff of branch | What M9 and D3f list | see below | `FORBIDDEN`, `NOT_WEEKLY` |
| `choose_regular_classes(p_package uuid, p_schedules uuid[], p_first date, p_commit boolean)` | linked parent, staff of branch | Picks the weekly classes once and books them (`p_commit = false` = M9b preview, books nothing) | see below | see below |
| `change_regular_classes(p_package uuid, p_schedules uuid[], p_from date, p_commit boolean)` | staff of branch (answer 129) | Moves the weekly classes from a date (D3f); `false` = preview | see below | see below |
| `bookable_sessions(p_package uuid)` | linked parent, staff of branch | M9c list: sessions from today to the package's last bookable day (at most today + 27) of its types, fitting the child's age | `{left, booked, last_day, sessions: [{id, class_date, starts_at, ends_at, class_type, age_min, age_max, mine, full}]}` | `FORBIDDEN`, `NOT_SINGLE`, `PACKAGE_EXPIRED` |
| `portal_book_session(p_package uuid, p_session uuid)` | linked parent | Books one class of a single-mode package: age check, then `_book_sessions` | `{booked: 1}` | `FORBIDDEN`, `NOT_SINGLE`, `AGE_MISMATCH` + those of `book_sessions` |
| `post_notice(p_branch uuid, p_body text, p_show_until date)` | admin (any branch or null); manager (own branch, not null) | Posts at once | `{id}` | `FORBIDDEN`, `BODY_REQUIRED`, `BODY_TOO_LONG`, `BAD_DATE` |
| `edit_notice(p_notice uuid, p_body text, p_show_until date)` (MVP3b.1) | same as `take_down_notice` | Changes the text and end date of a notice that still shows; keeps the old values in `notice_edits`; counts `edit_count` | `{}` | `FORBIDDEN`, `ALREADY_DOWN`, `NOTICE_ENDED`, `BODY_REQUIRED`, `BODY_TOO_LONG`, `BAD_DATE`, `NO_CHANGE` |
| `take_down_notice(p_notice uuid)` | admin; manager for their own branch's notices (not all-branch) | Sets `taken_down_*` | `{}` | `FORBIDDEN`, `ALREADY_DOWN` |
| `list_notices()` | staff | D12 rows of their branches and all-branch ones, newest first, with names (a manager cannot read an admin's profile) | `{id, branch_id, branch_name, body, show_until, created_at, created_by_name, taken_down_at, taken_down_by_name, status: live/ended/down, can_take_down}` | — |
| `follow_up_list(p_branch uuid)` | staff; null = every branch they have | D11 rows, see below | rows | `FORBIDDEN` |
| `follow_up_count()` | staff | Number of rows for the menu badge | int | — |
| `log_follow_up_call(p_student uuid, p_result follow_up_result, p_note text)` | staff who see the student | One call row | `{id}` | `FORBIDDEN`, `NOTE_TOO_LONG` |
| `record_injury(p_student uuid, p_session uuid, p_fields jsonb)` | staff who see the student | T5. With a session, the student must be booked or checked in there | `{id}` | `FORBIDDEN`, `NOT_IN_CLASS`, `FIELDS_REQUIRED`, `TOO_LONG`, `BAD_TIME` |
| `edit_injury(p_report uuid, p_fields jsonb)` | the writer, a manager of the branch, admin | Saves the old fields in `injury_report_edits`, `edit_count + 1` | `{}` | `FORBIDDEN`, `FIELDS_REQUIRED`, `TOO_LONG`, `BAD_TIME`, `NO_CHANGE` |
| `student_injuries(p_student uuid, p_recent boolean)` | linked parent, staff who see the student | Records newest first with the writer's and last editor's names and the class; staff also get `created_by`, `can_edit` and `edits: [{edited_at, edited_by_name, before}]`; `p_recent` = only the last 7 days (the home card) | jsonb array | `FORBIDDEN` |
| `update_my_phones(p_phones text[])` | role `customer` | Sets the numbers on every guardian row of this account, first = main; one `guardian_phone_changes` row per changed guardian row | `{updated}` | `FORBIDDEN`, `NO_GUARDIAN`, `PHONES_REQUIRED`, `TOO_MANY_PHONES`, `BAD_PHONE`, `DUPLICATE_PHONE` |

`p_fields` of the injury functions: `{occurred_at, what_happened, care_given, helpers, parent_informed_at}`. `BAD_TIME`:
`occurred_at` later than now or more than 7 days ago, or `parent_informed_at` before `occurred_at`.

**Phone rule** (same as the import): digits only after removing everything else, 9 or 10 digits; stored as typed digits.
At most 3 numbers, no repeats.

**`regular_class_options`** returns `{mode, days_to_pick, first_from, first_to, queued, age, schedules: [{id, weekday, starts_at, ends_at,
class_type, age_min, age_max, capacity, age_fits, was_regular}]}`: active schedules of the package's branch whose type the
package can use, by weekday and time. `age` is the child's age on `first_from` (answer 73). For a parent, only schedules with
`age_fits` or `was_regular` (answer 86: a regular schedule of the student's earlier packages, or a schedule whose class the
student attended in the last 60 days, which covers imported students); staff get every one, marked.
`first_from` = today, or the day after the last day of an older package that blocks this one (`package_blocked_by`);
`first_to` = `must_start_by` or today + 27, whichever is first. When the older package has no last day yet (nothing booked),
`queued` is true, there are no dates, and the screen says the days can be picked once the earlier package is used up.

**`portal_book_session`** age: the child's age on the package's first class day (its first booked or attended day, or this
session's day when there is none), answer 73.

**`choose_regular_classes`** checks, in this order: `FORBIDDEN`; `PACKAGE_EXPIRED`; `NOT_WEEKLY`; `ALREADY_CHOSEN` (a choice
exists or a booking that is not cancelled); `WRONG_DAY_COUNT` (not exactly `weekly_limit`); `SAME_WEEKDAY`;
`SCHEDULE_UNAVAILABLE` (inactive or another branch); `CLASS_TYPE_MISMATCH`; `AGE_MISMATCH` (parents only, as in the options);
`FIRST_DATE` (outside `first_from`..`first_to`, or not on a chosen weekday). Then it walks week by week from `p_first`, taking
each chosen schedule's date in time order, skipping holidays and cancelled sessions, until the sessions left are filled or the
day passes `p_first + duration_days − 1`. A date blocked by an older package gives `PACKAGE_QUEUED`. With `p_commit` it creates
the missing sessions (`_ensure_sessions`), books through `_book_sessions`, stores `regular_*`, and writes one `audit_logs` row.
Returns `{dates: [{date, starts_at, ends_at, schedule_id, booked_count, capacity}], last_day, short_by}`; `short_by` > 0 means
the window ran out (holidays), and the screen says the teacher books the rest.

**`change_regular_classes`** (weekly packages only): `FORBIDDEN`, `PACKAGE_EXPIRED`, `NOT_WEEKLY`, `WRONG_DAY_COUNT`,
`SAME_WEEKDAY`, `SCHEDULE_UNAVAILABLE`, `CLASS_TYPE_MISMATCH`, `FROM_DATE` (before today or after the package's last day). Age
is never checked (answer 74). It cancels the package's bookings from `p_from` on that are `booked` and not make-ups, then books
the sessions left on the new weekdays from `p_from` the same way as above. Works also when nothing was chosen before (the
teacher booked by hand). Returns `{cancelled, dates, last_day, short_by}`; one `audit_logs` row with old and new schedules.

**`follow_up_list`** (answer 123, 143) returns `{student_id, name, nickname, branch, reason, since, days, last_attended,
contact_relation, phone, last_call: {result, note, at, by_name, count}}` (`count` = calls since `since`), longest first, for students who are not anonymized. A package is
**running** when `status = 'active'`, it is not past `expires_on` (or `must_start_by` before it starts), and it is unlimited
or has a session not yet checked in (booked or not).
- `absent`: has a running package, and the later of its last check-in (not voided, not a trial) and the oldest running
  package's `paid_on` is 14 or more days ago. (A child who paid and never came shows 14 days after paying.)
- `not_renewed`: no running package and no order waiting, and the latest package ended 7 or more days ago
  (ended = `expires_on`, or the day of the check-in that used its last session).
- Not listed when a `quit` call is newer than the last check-in and the newest package.
- Contact: the first guardian (`sort_order` 1) and their main number; for an adult, the student's own `phone`.

**`student_injuries`** for a parent leaves out staff ids, `can_edit` and the edit history; parents cannot read
`injury_reports` or `injury_report_edits` directly.

**Bookings by parents** keep `created_by` = the parent; the class list and history show them like staff bookings.

### SQL tests (at least)
Every refusal above and its nearest accepted case; a weekly pick of 8 sessions that crosses a holiday (skipped, `short_by` 1 at
the window's end); a pick of 12 / 90 days at one day a week; the preview books nothing; the second pick is refused; staff may
pick a class outside the age, parents may not, except the earlier regular class; a full class is booked; `change_regular_classes`
keeps past and make-up bookings and refuses a date after the last day; a single package refuses the weekly functions and the
weekly package refuses `portal_book_session`; a parent of another child gets `FORBIDDEN` everywhere; Athletes unlimited sixth
class in a week; nightly creates sessions once (run twice); notices seen by the right parents and staff, expired and taken down
gone, manager cannot touch another branch or an all-branch notice; follow-up list boundaries at 13/14 and 6/7 days, a quit call
hides the child until a later check-in, a teacher sees only their branch; injury edit keeps the old values and cannot be
deleted (as `authenticated`); a parent sees only their child's records and no ids; phone updates touch every guardian row of
the account and no one else's, with history rows.

### Existing callers the lead updates in the same change
`seed.sql`, `demo/cloud_demo.sql` and `dev/test_panel.sql`: a paid Basic 8 package with no choice yet (ภูมิ), a run package at
สาขาสอง (ณัท), children who match each follow-up reason at both branches, one notice per branch and one for all, one injury
record, and a guardian with two numbers. The test panel's folder pattern accepts `mvp3b`.

## Shared code (lead, before the workstreams start)

- `apps/web/src/lib/class-label.ts`: `weekdaysText(t, weekdays)` ("ทุกวันจันทร์และพุธ") and `timeRange(start, end)`
  ("17:00–18:00 น."). Nothing else builds these strings.
- `common.json`: every new error code, `weekday.*`, nav labels `followUp` ("ติดตาม") and `notices` ("ประกาศ"); `lib/utils.ts`
  `ERROR_CODES`.
- Menu (`nav-config.ts`, `features/shell/queries.ts`): "ติดตาม" with the `follow_up_count()` badge for every staff role;
  "ประกาศ" for admin and managers. Both in the daily group (D3e).
- Class list (`features/attendance`): the "บันทึกการบาดเจ็บ" button of T1e, linking to `/staff/sessions/<id>/injury`.
- Portal: remove the B-013 hint from `portal.json` and its use.
- Privacy notice (`docs/privacy`, the `/privacy` page): the injury record, why it is kept and for how long (answers 114, 147).
- Stubs that the workstreams own afterwards, already placed on their pages:
  - `features/notices/components/parent-notices.tsx` (portal home, above the student card)
  - `features/injury/components/injury-history.tsx` (portal history page, M11; the home card was removed in MVP3b.1, answer 146)
  - `features/injury/components/student-injuries.tsx` (staff student page, D3e)
  - `features/contact/components/phone-history-note.tsx` (staff student page, guardian block)
  - `features/booking/components/regular-class-card.tsx` (staff student page, D3e)
- Message files `notices.json`, `followup.json`, `injury.json`, `contact.json` (empty objects, registered in `i18n`).

## Workstreams and file ownership

A workstream edits **only** the paths it owns. Anything else goes in its final report as a request.

| WS | Owns |
|---|---|
| **Lead** | `packages/**`, `docs/**`, `apps/web/src/lib/**`, `src/components/**`, `src/i18n/**`, `src/app/page.tsx`, `features/{admin,sales,payments,trial,control,devtools,belts,attendance,shell,claim,move,import,checkin,register,students}/**`, all pages not listed below, `messages/th/` files not listed below |
| **WS-A classes and calendar** (#93, #94) | `features/portal/**`, `features/booking/**`, `(app)/portal/**` except `(app)/portal/contact/**`, `messages/th/{portal,booking}.json` |
| **WS-B notices and follow-up** (#96, #98) | `features/notices/**`, `features/followup/**`, `(app)/staff/notices/**`, `(app)/staff/follow-up/**`, `messages/th/{notices,followup}.json` |
| **WS-C injuries and phone numbers** (#99, #107) | `features/injury/**`, `features/contact/**`, `(app)/staff/sessions/[id]/injury/**`, `(app)/portal/contact/**`, `messages/th/{injury,contact}.json` |

They touch no common file and run at the same time, after the lead's part is on the integration branch. WS-A keeps the stubs
the lead placed on portal pages where they are.

### WS-A notes (Figma M2c, M2d, M9, M9b, M9c, D3e, D3f)
- Home: the M2c card when the current package is weekly with no choice and no booking; the buy button turns secondary while it
  shows. The weekly line, the month calendar (M2d) from the student's bookings by RLS, legend, "วันนี้", the selected day's
  class, previous and next month. Link "ข้อมูลติดต่อของฉัน (เบอร์โทร)" to `/portal/contact`.
- `/portal/schedule/[packageId]` (M9 → M9b): days from `regular_class_options`, the first-day select lists dates on the chosen
  weekdays between `first_from` and `first_to`; step 2 shows the preview; confirm commits and returns home.
- `/portal/book/[packageId]` (M9c): `bookable_sessions`; as in Figma the parent ticks classes (at most what is left) and
  presses "จอง N ครั้ง", which calls `portal_book_session` per class in date order and stops at the first refusal (the ones
  before it stay booked, both are said); the count updates; no cancel.
- Staff student page: `regular-class-card.tsx` (D3e "คาบประจำ": weekdays, time, package, booked until, who chose and when)
  and the D3f dialog from it, with pills คาบเดิม / เต็มแล้ว N คน / อายุไม่ตรงช่วง and the preview line before confirming.

### WS-B notes (Figma D11, D11b, D12, D12b, M2d notice)
- `/staff/follow-up` (D11): tabs ทั้งหมด / ไม่มาเรียน / แพ็กหมดไม่ต่อ with counts, the table, the footnote on who sees what; a
  branch filter for admins. The row opens the call dialog (D11b) with the three results, note, and what each result does.
  The phone is a `tel:` link.
- `/staff/notices` (D12, D12b): the list with status (live, ended, taken down) and who did what; "ลงประกาศ" dialog with the
  200-character counter, branch (admins also "ทุกสาขา"), end date, and the parent preview. Teachers do not see the menu and
  get the not-allowed page.
- `parent-notices.tsx`: live notices for the selected student's branch, newest first, as in M2d.

### WS-C notes (Figma T5, T1e, M2d injury card, M11, D3e, M10)
- The common texts of `FIELDS_REQUIRED` and `TOO_LONG` speak about other forms: show the injury and phone errors with
  `injury.json` / `contact.json` texts next to their fields, and use `common` only for the rest.
- `/staff/sessions/[id]/injury` (T5): student select from that class's list (booked or checked in), time, what happened, care,
  helpers, the call button (a `tel:` link to the main number that also fills "แจ้งผู้ปกครองเวลา" with now; an adult without a
  guardian: the emergency contact, as on the class list), the note on who sees it, save. Phone width 360 px.
- `student-injuries.tsx` (D3e): records with "แก้ไข N ครั้ง ล่าสุด …", "ดูประวัติการแก้" (old values), and "แก้ไข" for the
  writer, managers and admins.
- ~~`parent-injury-card.tsx` (M2d)~~ removed in MVP3b.1 (answer 146); `injury-history.tsx` (M11) shows the full records
  without the edit history.
- `/portal/contact` (M10): up to 3 numbers, the first is "เบอร์หลัก", remove, "เพิ่มเบอร์", save; errors next to the field;
  the note that the emergency contact is changed at the branch. An account with no guardian row sees that note only.
- `phone-history-note.tsx` (D3e guardian block): "ผู้ปกครองเพิ่มเบอร์ … เอง เมื่อ …" for the last change by a parent, and
  "ดูประวัติ" with every change.

## Verification
- Each workstream: typecheck, lint, test and build; its pages per role against local Supabase; no English on screen; a report
  of files, commands with results, and anything not done.
- Lead: `pnpm db:test`, `packages/db/scripts/check-security.sh`, `pnpm test`, build, the ADR 0001 data access rules, the MVP3a demo where booking
  changed, then the demo above on phone, iPad and laptop sizes, on a separate local database.
- Staging: only after the owner's OK.

## MVP3b.1 (answers 145 and 146)

Small change after the round was answered. Migration `20261212000001_notice_edit.sql`, tests `mvp3b_1_test.sql`.
- **Answer 145, notices can be edited with a history:** `notices` gets `updated_by`, `updated_at`, `edit_count`; new table
  `notice_edits` (`notice_id`, `edited_by`, `edited_at`, `before = {body, show_until}`; RLS: staff who see the notice, nobody
  writes directly); `edit_notice` (above); `list_notices()` is recreated with `updated_at`, `updated_by_name`, `edit_count`,
  `can_edit`, `edits` (newest first). Web: `features/notices` D12c "แก้ไข" dialog (`edit-notice-dialog.tsx`) and "ดูประวัติการแก้"
  (`notice-history-dialog.tsx`); error code `NOTICE_ENDED`.
- **Answer 146, no injury card on the parent home:** the card and its messages are gone; `student_injuries(p_recent)` stays in
  the database (nobody passes `true`).
- **Still open (sheet round 12, answers 148–154):** stacking packages of one type (135), the follow-up list on the day of a
  missed class (123), who posts and edits notices (124, 145), the second admin for voiding receipts (128), the buffet cap (141).
  Nothing for those was changed. Answer 147 (lawyer) is still needed before go-live.

## MVP3b.2 (the manager role is merged into the teacher; answers 155 and 156)

The owner asked to merge the role "ผู้จัดการสาขา" (`branch_manager`) into "ครู". Migration `20261212000002_teacher_is_manager.sql`,
tests `mvp3b_2_test.sql`. This supersedes every "manager" row in the contracts above: read them as "teacher of the branch".
- **Data:** every `branch_manager` profile becomes `teacher` (branches kept, one `audit_logs` row each in the format of the
  settings history). The enum value stays (an enum value cannot be dropped without a new type) but the check
  `profiles_role_no_manager` stops anyone from having it. The admin's user dialog no longer offers it.
- **Helpers:** `is_staff()` and `is_manager()` both mean admin or teacher. `is_manager()` keeps its name because RLS policies
  and several functions call it.
- **What every teacher can do now, in their own branch:** read payments and stock movements; edit the class timetable and
  create classes ahead (`generate_class_sessions`); set the teachers of a class (`set_session_teachers`); check in for any
  class of the branch (`staff_checkin`, before: only the classes they teach); import students; post, edit and take down
  notices (`post_notice`, `edit_notice`, `take_down_notice`, `list_notices`); edit injury records of other teachers.
  Web: notices and import in the teacher's menu, `requireRole("admin", "teacher")` on those pages, the payments tab shows the
  whole branch to everybody.
- **Still admin only:** voiding a check-in, the school's accounts (`transactions`), settings, user roles, the two-admin rule when
  voiding a receipt, and notices for every branch.
- **Not changed:** the designs on Figma page 09 and the sheet's Spec rows still say "ผู้จัดการสาขา" (design owner to decide);
  `.claude/agents/persona-branch-manager.md` is a reviewer persona for desktop screens, not a role.
- **Test panel:** the `manager` user is gone from `/dev`, `seed.sql` and the step map; the demo steps that a manager did are done by
  the teacher (`teacher@demo.test`).

## MVP3b.3 (three rights back to the owner, the parents' notification tab, injury records removed, admin reads "เจ้าของ")

The owner's order (14 Dec 2026; it answers story question 155 with "no" for three items). Migrations `20261214000001`–`3`,
tests `mvp3b_3_test.sql`. It supersedes the MVP3b.2 list and every injury row above.

- **Owner only again:** the branch's payments (`payments_read`; a teacher still reads what they received themselves through
  `payments_received`), stock movements, writing `class_schedules` and `class_sessions`, `generate_class_sessions`,
  `import_students`, and other teachers' day claims (`day_claims_self`: since MVP3b.2 every teacher could read all of them).
- **Teachers keep:** selling and slip review, adding one old student at a time, `set_session_teachers`, check-in for any class
  of the branch, notices of their own branch.
- **Important notice:** `notices.important`. `post_notice(…, p_important default false)` and `edit_notice(…, p_important default
  null = keep)` refuse with `IMPORTANT_EXISTS` when another live important notice shows to the same parents (same branch, or
  one of the two is for every branch), under an advisory lock. Whoever may post or edit a notice may mark it. The history
  keeps `before_important`.
- **Parents:** a fourth tab "แจ้งเตือน" (`/portal/notices`, not drawn in Figma) lists every live notice of their children's
  branches and of the school, the important one first. The home page shows only the important one. Payment, pick-days and
  waiting cards stay on the home page: they ask the parent to act.
- **Injury records:** tables, functions, screens, texts and the three lines of the privacy notice are removed; the data is
  deleted. `audit_logs` rows stay, with their labels. Health notes given at registration (`students.medical_notes`) are not
  injury records and stay. Question 147 (lawyer) no longer applies.
- **Words:** the role `admin` reads "เจ้าของ" on screen. The enum, the code and the consent texts are unchanged ("ครูและผู้ดูแล
  ของสาขา" in the health consent is a versioned text).

## MVP3b.4 (booking calendar; sheet answers 171–175)

Migration `20261219000003_booking_multi_slot.sql`, tests `mvp3b_4_test.sql`. It replaces the rules "one class a day"
(`SAME_DAY`) and "regular classes on different weekdays" (`SAME_WEEKDAY`) everywhere above.
Design: `docs/superpowers/specs/2026-12-19-booking-calendar-design.md`.

- **Several classes a day** for every package, regular classes included. One class = one session; the weekly limit still
  counts classes.
- **No overlap:** a student cannot hold two classes whose times overlap on one day, across packages (`TIME_OVERLAP`).
  Back to back (17–18 and 18–19) is allowed. A cancelled booking or a cancelled class does not block.
- **`bookable_sessions`** adds `clash` per session. **`portal_book_sessions(p_package, p_sessions)`** (linked parent) books
  in date order in one call and stops at the first refusal: `{booked, stopped_by}`.
- **Unchanged:** parents cannot cancel; a weekly package picks its regular classes once, and only staff book single days
  for it; a basic check-in adds 1 to the exam counter each time (question 175 open).

## MVP3b.5 (sheet answers 174 and 182: weekly packages can be booked day by day)

Migration `20261229090000_parent_day_booking.sql`, tests `mvp3b_5_test.sql`.

- `bookable_sessions` and `portal_book_session` accept `_package_mode` `weekly` as well as `single`; `staff` still raises
  `NOT_SINGLE`. Weekly cap, sessions left, overlap, package window and queueing stay in `_book_sessions`.
- Internal `_own_regular(package, schedule)`: on a weekly package, a class of the child's own regular schedule can be
  booked although the age does not fit (answer 86).
- `bookable_sessions` also lists every class already booked with the package, whatever the age.
- A day booking closes the parent's choice of regular days (`ALREADY_CHOSEN`, unchanged). A teacher can still set them;
  `change_regular_classes` then replaces bookings from the chosen date, day bookings included.
- Screens: M2c has "จองทีละวัน", M2d a button per package (`canBookByDay`), M9c warns before the first day booking,
  M9 says the days were booked one by one.
- MVP3c (`docs/mvp3c/contracts.md`) changes `bookable_sessions` too: date its migration after this one and start from
  this version of the function.
