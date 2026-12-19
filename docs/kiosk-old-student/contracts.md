# Kiosk old students + confirm step (card #117)

Answers: sheet tab คำถาม Story, rows 163–170. Base: `task/mvp3b-3`.

## Rules
- The branch switch `branch_settings.old_student_kiosk_enabled` (default off, set by the owner on the branch page) blocks
  **new** entries and QR reissue only. QR codes already issued keep working until they expire; the list stays readable.
- Kiosk account and staff of the branch add, list and reissue. Only staff (teacher, owner) delete (167).
- A QR ends at the next Bangkok midnight, when used, when replaced, or when the entry is deleted.
- A used entry leaves the list the next day. An unused expired entry stays until deleted.
- The parent signs in first, fills the normal application (names fixed by the entry), confirms, and it joins the normal
  approval queue without a trial (164). `registrations.old_student = true`.
- At approval the teacher enters belt, exam count, membership expiry and the carried-over package (165), checked by the
  same rules as "เพิ่มนักเรียนเก่า". No order, no receipt.
- Every application form (new, old student, teacher's QR claim) shows a confirm step before sending. The form stays
  mounted so "กลับไปแก้ไข" keeps everything, photo included.

## Database (`20261219000001_kiosk_old_students.sql`, test `kiosk_old_student_test.sql`)
| RPC | Who | Errors |
|---|---|---|
| `add_kiosk_student(p_branch, p_first, p_last)` | staff, kiosk | `FORBIDDEN`, `KIOSK_OLD_OFF`, `NAME_REQUIRED` |
| `kiosk_students(p_branch)` → `{enabled, items}` | staff, kiosk | `FORBIDDEN` |
| `renew_kiosk_student(p_invite)` | staff, kiosk | `FORBIDDEN`, `KIOSK_OLD_OFF`, `INVITE_USED` |
| `delete_kiosk_student(p_invite)` | staff | `FORBIDDEN` |
| `kiosk_student_info(p_token)` → `{first_name, last_name, branch_id, branch}` | signed in | `INVITE_INVALID` |
| `submit_kiosk_registration(p_token, p_payload, p_health, p_publish, p_version)` → `{id}` | customer | `FORBIDDEN`, `INVITE_INVALID`, contact and health codes |
| `approve_old_registration(p_registration, p_student, p_carry)` → `{errors}` or `{errors: [], student_id, code}` | staff | as `approve_registration` + `NOT_OLD_STUDENT` |

## Screens
- `/kiosk/students?branch=` : list, add dialog (first, last name), QR dialog, reissue, delete (staff).
  Link from the kiosk footer; hidden when the switch is off and there is nothing to show.
- `/apply/[token]` : parent's application (middleware brings them back after Google sign-in).
- `/staff/registrations/[id]` : no trial booking for an old student; carried-over fields in the approve form.
