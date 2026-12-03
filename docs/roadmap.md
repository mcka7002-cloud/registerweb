# Roadmap to the full product

Approved by the owner on 2026-12-04. It replaces the delivery order in [ADR 0001 §8](adr/0001-stack-and-architecture.md)
(item 6). Task status lives on Figma page **06 Tasks**; stories, bugs and questions live in the
[RegisterWeb sheet](https://claude.ai/artifact/GN2xLJ3zUq46Ttyr7ooyQM). This file only says **what comes in which
release, and why in that order**. Change it when the order changes, not when a task's status changes.

## Target

One system that runs the whole school at both branches (Little Walk, JAS Green Village): from a child's first trial
class to belt exams, teacher pay and the accounts.

## Releases

| Release | Rounds | The school gets | Must be true before it starts |
|---|---|---|---|
| **1. Safe go-live** | 1A = MVP2.2 (fixes), 1B = launch | The current system in daily use, with records an accountant and a lawyer can rely on | 1A: nothing. 1B: 1A merged, answers 95, 102–106, 110, 111, 113–115 and 128 |
| **2. Classes, exams, pay** | MVP3, MVP4 | Correct booking and make-ups, belt exams, monthly teacher pay | MVP3: answer 72. Exams in MVP4: answer 116. Payroll in MVP4: answers 108, 112, 118–121 |
| **3. Accounts, then shop** | MVP5, MVP6 | The books in one place, then uniforms, promotions and email | Real sales data from Release 1. Answers 107 and 109 |
| **4. Kiosk, club life, website** | MVP7, MVP8 | A stronger iPad, class photos, sparring, competitions, a public site | Parents' photo consent. School domain, texts and photos |
| **5. Reach and automation** | MVP9 | LINE, student login, English, automatic payment checks | Email in use (LINE reuses its messages). LINE Official Account |

Numbers such as "answer 102" are rows of the sheet tab **คำถาม Story**.

### Release 1 · Safe go-live

**1A (MVP2.2): fixes before real money.** Contract: [mvp2.2/contracts.md](mvp2.2/contracts.md).

| Work | Cards | From |
|---|---|---|
| History of every settings change; old and new values on student edits | #85 | B-114, B-115 |
| Seller details stored on each receipt; legal name and Revenue Department branch code per branch | #81 | B-116, answer 96 |
| A second admin approves a cancellation; cancelled receipts leave "received today" | #86 | B-117, B-118 |
| Transfer date on slip payments; monthly sales file for the accountant | #87 | B-119 |
| Separate health consent, consent history, complete privacy notice | #88, #74 | B-120, S-008 |
| Health notes and emergency phone on the class list | #89 | S-009 |
| Alert when the app or the nightly job breaks | #90 | S-010 |
| Button text "เพิ่มนักเรียน" | with #88 | B-012 |

**1B: launch.** Staging and prod (#72), access check (#73), real data and tests (#35), iPads and scanners (#36), import of
old students (#37), training (#38). Follow [go-live-checklist-th.md](mvp2/go-live-checklist-th.md). The workflows
**Prod DB backup** and **Prod health check** are disabled until prod exists: enable both at launch.

**Already on `main`.** The code of these cards was merged with MVP2 (PR #6) or Redesign 09 (PR #12), so 1A can build on it
now: #5, #9, #11, #16, #18, #19, #20, #28, #55, #71. They still show กำลังทำ; only their badge is left, changed to เสร็จแล้ว
after the demo run on staging. Receipts (#27) are on `main` too; what is left of that card is in MVP5.

### Release 2 · Classes, exams, pay

| Round | Work | Cards | From |
|---|---|---|---|
| **MVP3a** | Class types, age groups, the new packages, weekly limits; only Basic classes count toward exams | #91 | answers 55–91 |
| | Import old students with sessions left **and** exam count; QR for the parent | #92 | S-004, answer 126 |
| | Move a student to the other branch | #97 | S-011, Spec v1 (สาขา) |
| | Registration for adults (20+) and a second guardian | #110 | Spec v1, บัญชีลูกค้า |
| **MVP3b** | Parent picks the weekly class; calendar on the parent home page | #93, #94 | S-003, S-001 |
| | Holidays, leave and make-ups | #95, #15 | S-002, answer 72 |
| | Short notices to parents | #96 | S-012, answer 124 |
| | Follow-up list: absent for a while, or package ended and not renewed | #98 | S-013, answer 123 |
| | Injury record | #99 | S-014, answer 125 |
| | Parents change their own phone number | #107 | answer 130 |
| **MVP4a** | Belt exams: pre-test, rounds, fees, results, promotion, retakes; correcting a belt by hand; exam history in the portal | #42, #50, #51, #41 (exam part) | Spec v1, answers 76, 87, 116, 117 |
| **MVP4b** | Payroll: rates, record of who taught, own teaching days, month close, pay, expense row | #22, #23, #24 | Spec v1, answers 118–121 |
| | Payslip, withholding tax, social security | #100 | answer 108 |

Known traps, checked in the code on 2026-12-04:
- `record_checkin` adds 1 to `exam_counter` for **every** class. MVP3a must count Basic only, before MVP4a.
- The CSV import has no exam-count column, so imported students start at 0. Fix in MVP3a, before real exams.
- Nothing writes `attendance_teachers`, so `build_teacher_days` would mark every teacher absent. MVP4b starts there.
- A holiday added after classes are generated does not cancel them, and there is no holiday screen (MVP3b).
- `is_makeup` / `makeup_used` exist as columns, but no function uses them (MVP3b).
- `queue_after` is never set, so a package renewed early does not wait for the old one to finish (MVP3a).
- No function changes a student's belt after approval or import (MVP4a).

MVP4a and MVP4b run side by side after one shared migration. MVP4b waits for the labour-law answer (112).

### Release 3 · Accounts, then shop

| Round | Work | Cards |
|---|---|---|
| **MVP5** | Sales posted to the ledger, month lock, corrections after filing | #101 |
| | Other income and expenses | #29 |
| | End-of-day cash count by a second person | #102 (S-015) |
| | Prepaid lessons report (sold but not yet taught) | #103 |
| | Reports: dashboard (stock joins it in MVP6), income and expense, sales VAT, attendance, Excel export | #30, #31, #32, #33, #34 |
| | PDF and two-language receipts, full tax invoice | #27 |
| | Duplicate-slip warning | #80 |
| | PDPA requests: copy, erase, 5-year retention | #57 |
| **MVP6** | Uniforms and stock, uniform required with the first package | #49 |
| | Promotions and the friend discount | #48 |
| | One bill for several children | #108 |
| | Replacement student card fee | #109 |
| | Email alerts | #46 |

### Release 4 · Kiosk, club life, website

| Round | Work | Cards |
|---|---|---|
| **MVP7** | Teacher mode on the iPad, failed-scan list, live class panel | #77, #78, #79 |
| | Offline check-in | #56 |
| | Class photos, then sparring matches | #104 (S-006), #105 (S-005) |
| **MVP8** | Competitions, and their history in the portal | #52, #41 (competition part) |
| | Income and expense per competition | BL-1 (backlog) |
| | Public site, then news and albums | #53, #54 |

### Release 5 · Reach and automation (MVP9)

LINE alerts and LINE sign-in (#40), student login (#106, S-007), English screens (#44), automatic PromptPay checking
(#43), paper-form scanning (#39, only if the school still uses paper forms).

## Why this order

- **1A before launch:** financial and consent records written wrongly cannot be repaired later.
- **Class types before exams:** exam counting depends on them.
- **Exams before payroll:** payroll waits for legal answers; exams do not.
- **Accounts before shop:** the accountant needs them every month. Until then the monthly sales file (#87) covers it.
- **Stock before competitions:** the agreed rule "first package includes a uniform" needs stock.
- **Teacher mode before class photos:** teachers take the photos on the iPad.
- **PDPA requests before photos and news:** both publish children's pictures.
- **News last in Release 4:** it needs the site, competitions and consent.

## Run through every round

- Unit and SQL tests for every new rule (#21), Thai text, a Thai demo script, local and cloud demo data
  ([CLAUDE.md](../CLAUDE.md), "Every MVP ships with").
- Order inside a round: questions answered in the sheet → Figma screens → contract → build → overall review → demo on
  staging, then prod → release notes and cards closed.
- The order of later releases is checked again after each release, against what the school actually uses.

## Decisions still open

| Decision | Who | Default until answered |
|---|---|---|
| Offline check-in earlier than Release 4 | Owner, after the go-live trial days | Stays in Release 4; move to MVP3 if the internet drops during the trial |
| VAT per item instead of per branch | Accountant (answer 103) | One switch per branch, as now. A "mixed" answer adds work to 1A, before launch |
| LINE sign-in earlier than Release 5 | School (answer 122) | Google only |
| Automatic PromptPay checking | Owner | Needs a contract with a bank or payment provider |
| S-005 and S-006 move from MVP3 (answer 51) to MVP7 | Story owner (answer 131) | Moved. A "no" puts them after MVP3b, and exams and payroll wait |
| Pickup list (who may collect each child) | School (answer 127) | Not planned |
| Parents change their own phone number (#107) | School (answer 130) | Planned in MVP3b; dropped on a no |
| Who may change a student's weekly class (B-014 says admin only, answers 7 and 34 say teachers too) | School (answer 129) | Teachers and admin |

## Not planned

A store app (iOS or Android), in-app chat, points and rewards.
