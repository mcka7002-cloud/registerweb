# Booking Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** จองคลาสด้วยปฏิทิน (ผู้ปกครองและครู) ซ้ำทุกสัปดาห์ได้ วันละหลายเวลาได้ และเห็นจำนวนครั้งที่เหลือ

**Architecture:** migration ใหม่เปลี่ยนกฎ "วันละ 1 คลาส" เป็น "เวลาไม่ทับกัน" · ตรรกะการเลือกเป็นฟังก์ชันบริสุทธิ์ใน
`features/booking/pick.ts` · คอมโพเนนต์ `BookingCalendar` ตัวเดียวใช้ทั้ง M9b, M9c, D3c, D3f

**Tech Stack:** Next.js, next-intl, Tailwind/shadcn, Postgres (Supabase), vitest. ไม่เพิ่ม dependency

**Spec:** `docs/superpowers/specs/2026-12-19-booking-calendar-design.md`

## Global Constraints
- เริ่มจาก `origin/main` (`90b3c19`) เท่านั้น โฟลเดอร์หลักอยู่บน `docs/ai-index` ซึ่งเก่ากว่า
- กฎอยู่ใน SQL `security definer` และตรวจซ้ำเสมอ หน้าจอแค่ช่วยกันเลือกผิด
- migration ใหม่เท่านั้น ห้ามแก้ไฟล์เดิม · `create or replace` ต้องคัดจากนิยามล่าสุดบน `origin/main` และคง `search_path`, grant
- ภาษาไทยผ่าน next-intl ทั้งหมด · ปุ่ม/ช่องแตะ ≥ 44 px · ใช้ design token · ใช้ได้ที่ 360 px
- เวลาทับกัน = `a.starts_at < b.ends_at and b.starts_at < a.ends_at` ในวันเดียวกัน
- ไม่ push ไม่เปิด PR ไม่ deploy จนกว่าผู้สั่งงานบอก

## Review Focus
1. สองคาบวันเดียวกัน: ข้อความคาบประจำต้องไม่ขึ้น "เสาร์และเสาร์" (เทสต์ใน Task 3)
2. ทำซ้ำแล้วชนเพดานสัปดาห์หรือครั้งหมดกลางทาง: เลือกเท่าที่ได้และบอกจำนวนที่ข้าม (Task 3)
3. เวลาทับกับคลาสที่จองไว้ด้วยอีกแพ็ก: ช่องเป็นสีเทาพร้อมเหตุผล ไม่ใช่กดแล้วค่อย error (Task 2, 3)
4. จองหลายคลาสแล้วถูกปฏิเสธกลางทาง (ผู้ปกครอง จองทีละคลาส): บอกว่าจองได้กี่ครั้งและเพราะอะไร (Task 5)
5. คาบประจำเก่าที่ยังเป็นคนละวันต้องแสดงและเปลี่ยนได้เหมือนเดิม (เทสต์เดิมของ Task 2)

---

### Task 0: Workspace and baseline
- [ ] `git worktree add .claude/worktrees/booking-calendar -b task/<n>-booking-calendar origin/main` (`<n>` = เลขการ์ดใหม่จาก Figma 06 Tasks)
- [ ] ย้าย spec และ plan นี้เข้า branch ใหม่ แล้ว commit เป็น commit แรก
- [ ] Figma: สร้างการ์ด `#<n>` ตั้งเจ้าของ badge "กำลังทำ" (สีตาม `CLAUDE.md`)
- [ ] `npx -y pnpm@9.15.0 install` แล้วรัน `db:test`, `test`, `typecheck` บนโค้ดเดิม จดจำนวน check และข้อที่ fail อยู่ก่อน (มีข้อใน `mvp3b_test` ที่ขึ้นกับวันที่)

### Task 1: Record the rule change
- [ ] ชีต RegisterWeb แท็บ เพิ่ม Story-Feature: แถวใหม่สำหรับงานนี้
- [ ] แท็บ คำถาม Story: รอบใหม่ (พื้นเหลือง) บันทึกกติกา 4 ข้อใน spec ว่าตกลงแล้ว และคำถามตัวนับสอบสาย คำแนะนำ "นับทุกคลาส"
- [ ] `docs/mvp3b/contracts.md`: เพิ่มหัวข้อ `## MVP3b.4 (booking calendar)` ตามรูปแบบ MVP3b.1–3 ระบุว่าแทนกฎ SAME_DAY / SAME_WEEKDAY

### Task 2: Database rule
**Files:** Create `packages/db/supabase/migrations/20261219000003_booking_multi_slot.sql`, `packages/db/supabase/tests/mvp3b_4_test.sql`;
Modify `packages/db/supabase/tests/mvp3a_test.sql`, `mvp3b_test.sql`, `apps/web/src/lib/database.types.ts` (generated)

**Interfaces (Produces):**
- `portal_book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb` → `{booked, stopped_by}`; grant ให้ `authenticated` เท่านั้น
- error `TIME_OVERLAP` จาก `_book_sessions` และ `_check_regular_schedules` · `SAME_DAY`, `SAME_WEEKDAY` เลิกใช้
- `bookable_sessions` เพิ่ม `sessions[].clash: boolean` = นักเรียนมีการจองที่ไม่ยกเลิก (แพ็กใดก็ได้) ของคลาสอื่นที่เวลาทับ

- [ ] เขียนเทสต์ก่อน (คัด helper `pg_temp.*` จาก `mvp3b_test.sql` และ `sess`/`book` จาก `mvp3a_test.sql`, อยู่ใน `begin; … rollback;`):
  - แพ็ก 8 ครั้ง จอง 17:00–18:00 และ 18:00–19:00 วันเดียว → `booked = 2`
  - 17:00–18:00 กับ 17:30–18:30 ในคำขอเดียว → `TIME_OVERLAP`; จองทีละคำขอ → `TIME_OVERLAP`; ข้ามแพ็ก → `TIME_OVERLAP`
  - คลาสที่ยกเลิกการจองแล้วไม่นับว่าทับ
  - แพ็กเพดาน 2: สองเวลาวันจันทร์แล้วจองวันพุธสัปดาห์เดียวกัน → `WEEKLY_LIMIT`
  - `choose_regular_classes` เลือกจันทร์ 17:00 + จันทร์ 18:15 → แผนมีสองแถวต่อสัปดาห์ นับ 8 ครั้ง = 4 สัปดาห์; สองคาบทับกัน → `TIME_OVERLAP`
  - เช็คชื่อสองคลาสวันเดียว (`record_checkin` ด้วย client uuid คนละตัว) → `sessions_used` เพิ่ม 2
  - `bookable_sessions` ให้ `clash = true` เฉพาะคลาสที่ทับ
  - `portal_book_sessions`: ชนเพดานกลางทาง → ได้ `booked` เท่าที่ผ่าน, `stopped_by = 'WEEKLY_LIMIT'` และของก่อนหน้ายังอยู่; ผู้ปกครองคนอื่น → `FORBIDDEN`
- [ ] รัน `db:test` → ข้อใหม่ fail
- [ ] เขียน migration: `create or replace` 4 ฟังก์ชัน และเพิ่ม `portal_book_sessions`
  - `_book_sessions`: แทนบล็อก `SAME_DAY` ด้วย (ใช้กับทุกแพ็ก รวมไม่จำกัด: ย้ายเฉพาะคำสั่ง `SAME_DAY` ออกจาก `if pk.sessions_total is not null` ส่วน `TOO_MANY` อยู่ที่เดิม)
    ```sql
    if exists (
      select 1 from public.class_sessions n
        join public.class_sessions o on o.id <> n.id and o.class_date = n.class_date
             and not o.cancelled and n.starts_at < o.ends_at and o.starts_at < n.ends_at
       where n.id = any (v_ids)
         and (o.id = any (v_ids) or exists (select 1 from public.bookings b where b.class_session_id = o.id
                and b.student_id = pk.student_id and b.status <> 'cancelled'))
    ) then raise exception 'TIME_OVERLAP'; end if;
    ```
  - `_check_regular_schedules`: แทน `SAME_WEEKDAY` ด้วยตรวจคู่คาบใน `p_schedules` ที่ weekday เท่ากันและเวลาทับ → `TIME_OVERLAP`
  - `_regular_plan`: `busy` = จองคลาส `se.id` แล้ว หรือนักเรียนมีคลาสวันที่ `d::date` ที่เวลาทับ `cs.starts_at/ends_at` (ใช้ `cs` เพราะ `se` เป็น null ได้) คงข้อยกเว้น `p_replace_from`
  - `bookable_sessions`: เพิ่ม `clash`
  - `portal_book_sessions` (ใหม่): วนใน plpgsql ตามลำดับวันเวลา แต่ละคลาสอยู่ใน `begin … exception` ของตัวเอง เรียก `portal_book_session` และหยุดที่ข้อปฏิเสธแรก · เหตุผล: เรียกทีละ RPC จาก Worker อาจเกินเพดาน subrequest ของ Cloudflare Free
- [ ] แก้ค่าคาดหวังเทสต์เดิม (ห้ามลบข้อ): `mvp3a_test` สองข้อ `SAME_DAY` → จองคนละเวลาได้ / ทับกันได้ `TIME_OVERLAP` และปรับข้อถัดไปที่นับเพดานต่อจากนั้น; `mvp3b_test` ข้อ `SAME_WEEKDAY` → `TIME_OVERLAP` ด้วยคาบที่ทับ
- [ ] รัน `db:test` → `SQL tests passed (N checks)` N = baseline + ข้อใหม่; รัน `packages/db/scripts/check-security.sh` ผ่าน; `db:types`
- [ ] Commit `feat(db): allow several non-overlapping classes a day`

### Task 3: Picking logic and texts
**Files:** Create `apps/web/src/features/booking/pick.ts`, `pick.test.ts`; Modify `regular.ts`, `regular.test.ts`, `lib/utils.ts`, `messages/th/{common,booking}.json`

**Interfaces (Produces):**
```ts
export interface Slot { id: string; class_date: string; starts_at: string; ends_at: string; class_type: ClassType }
export interface PickContext<S extends Slot> {
  all: readonly S[]; picked: readonly string[];
  booked: readonly { class_date: string; starts_at: string; ends_at: string; class_session_id: string; counts: boolean }[]; // counts = นับในเพดาน
  left: number | null; weeklyLimit: number | null;
}
export type Block = "booked" | "clash" | "week_full" | "none_left" | null;
export function blockOf<S extends Slot>(slot: S & { clash?: boolean }, ctx: PickContext<S>): Block;
export function repeatWeekly<S extends Slot>(slotId: string, ctx: PickContext<S>): { picked: string[]; skipped: number };
export function unrepeatWeekly<S extends Slot>(slotId: string, all: readonly S[], picked: readonly string[]): string[];
```
"คาบเดียวกัน" = weekday, `starts_at`, `ends_at`, `class_type` ตรงกัน ตั้งแต่วันที่ของ `slotId` เป็นต้นไป

- [ ] เทสต์: `blocks an overlapping time, allows back to back` · `blocks a third slot in a week of limit 2` · `blocks when nothing is left` ·
  `repeats the same weekday and time to the end of the list` · `repeat stops at what is left and reports skipped` · `repeat keeps other picks` · `unrepeat removes only that series`
- [ ] `regular.test.ts`: สองคาบวันเสาร์ → ชื่อวันขึ้นครั้งเดียว เวลาขึ้นทั้งสอง
- [ ] เขียนให้ผ่าน; แก้ `regularLine` ให้ส่ง weekday ไม่ซ้ำให้ `weekdaysText`
- [ ] ข้อความ: เพิ่ม `TIME_OVERLAP` = "เวลาเรียนทับกับคลาสอื่นที่จองไว้" (เพิ่มใน `utils.ts`), ลบ `SAME_DAY`/`SAME_WEEKDAY`, `dayRule`;
  `daysTitle` "เลือก {count} คาบต่อสัปดาห์" · `daysHint` "เลือกวันเดียวกันสองเวลาได้ ถ้าเวลาไม่ทับกัน ระบบจองคลาสเดิมให้ทุกสัปดาห์จนครบ {sessions} ครั้ง" ·
  `pickedCount` "{count} จาก {total} คาบ" · ตรวจ `WRONG_DAY_COUNT` และ `regular.hint` ไม่ให้พูดว่า "คนละวัน" · `single.hint/hintRun` เอาคำว่า "ไม่จองซ้ำทุกสัปดาห์" ออก
- [ ] `test`, `typecheck` ผ่าน · Commit

### Task 4: BookingCalendar
**Files:** Create `apps/web/src/features/booking/components/booking-calendar.tsx`, `day-slots.tsx`, `remaining-counter.tsx`

**Interfaces (Consumes):** `monthGrid`, `shiftMonth` จาก `features/portal/calendar`; `Block` จาก Task 3
**Produces:**
- `BookingCalendar({ today, marks, holidays, selected, onSelect })` โดย `marks: Record<date, ("booked"|"picked"|"open")[]>` · เดือนเปลี่ยนในเครื่อง · จอกว้างแสดงแถบเวลา มือถือแสดงจุด
- `DaySlots({ date, slots, isPicked, blockOf, onToggle, onRepeat })` แถวละ ≥ 48 px บอกเหตุผลเมื่อเลือกไม่ได้ สวิตช์ทำซ้ำอยู่ใต้คาบที่เลือก
- `RemainingCounter({ left, booked, picked })` `left = null` ไม่แสดง "เหลือ"; เหลือ 0 แสดง "เลือกครบแล้ว"; `aria-live="polite"`

- [ ] สร้างตามภาพ mockup ที่อนุมัติ · ปุ่มวันมี `aria-label` บอกวันที่และสถานะ · `typecheck`, `lint` ผ่าน · Commit

### Task 5: Parent screens (M9c, M9/M9b)
**Files:** Modify `components/book-classes-form.tsx`, `app/(app)/portal/book/[packageId]/page.tsx`, `components/pick-days-form.tsx`,
`app/(app)/portal/schedule/[packageId]/page.tsx`, `queries.ts` (`BookableSessions` + `clash`, `PackageForBooking.weekly_limit` มีแล้ว), `actions.ts`

- [ ] M9c: แทนรายการติ๊กด้วย `RemainingCounter` + `BookingCalendar` + `DaySlots`; ส่ง `weeklyLimit`, วันหยุดจาก `listHolidays`; คงคำเตือนยกเลิกเองไม่ได้
- [ ] `portalBookSessions`: `session_ids.max(31)` → `max(60)` และเรียก `portal_book_sessions` ครั้งเดียวแทนการวนเรียก
- [ ] M9: `disabled` = เกินจำนวน หรือเวลาทับกับคาบที่เลือกในวันเดียวกัน (แทนเงื่อนไขวันซ้ำ)
- [ ] M9b: แสดง `plan.dates` บนปฏิทิน (อ่านอย่างเดียว) เหนือรายการเดิม พร้อมจำนวนที่จะจองและที่ขาด (`short_by`); ชื่อวันไม่ซ้ำ
- [ ] ตรวจใน Browser pane ที่ 360 px: เลือกสองเวลาวันเดียว, เปิด/ปิดทำซ้ำ, ตัวนับเปลี่ยน, จองแล้วปฏิทินอัปเดต · Commit

### Task 6: Staff screens (D3c, D3f)
**Files:** Modify `components/book-sessions-dialog.tsx`, `change-regular-dialog.tsx`, `regular-class-card.tsx`, `app/(app)/staff/students/[id]/page.tsx`

- [ ] D3c: ปฏิทินและ `DaySlots` ใน dialog (จอแคบเต็มจอ) · `left = pkg.remaining`, `booked` จาก `bookings` · ป้าย "อายุไม่ตรงช่วง" คงไว้และยังเลือกได้ · ส่ง `bookSessions` ครั้งเดียวเหมือนเดิม (สำเร็จหรือไม่สำเร็จทั้งชุด)
- [ ] ลบ `dayTaken`; ใช้ `blockOf`; แพ็กที่รอแพ็กเก่ายังขึ้น `waitingNote`
- [ ] D3f: บรรทัด 76 ไม่บังคับ weekday ไม่ซ้ำ · บรรทัด 194 ปิดเฉพาะคาบที่เวลาทับ · แสดงวันใหม่จาก preview บนปฏิทิน
- [ ] ตรวจใน Browser pane ที่ 1280 และ 390 px · Commit

### Task 7: Demo data, demo script, final check
**Files:** Modify `packages/db/supabase/seed.sql`, `demo/cloud_demo.sql`, `docs/mvp3b/demo-th.md`

- [ ] เพิ่มคาบ `('11111111-0000-0000-0000-000000000001', 3, '18:15', '19:15', 30, 'basic', null, null)` ใน seed และคาบคู่กันใน cloud demo; แก้คอมเมนต์ "วันละ 1 คลาส"
- [ ] เพิ่มขั้นเดโม: ผู้ปกครองจองสองเวลาวันเดียว · ทำซ้ำ · ตัวนับ · ครูจองแยกวันให้แพ็กรายสัปดาห์ · ครูเปลี่ยนคาบเป็นวันเดียวสองเวลา · เช็คชื่อสองคลาสหักสองครั้ง
- [ ] รันเดโมครบบน local Supabase · `db:test`, `check-security.sh`, `test`, `typecheck`, `lint`, `build` ผ่าน
- [ ] รีวิว diff ทั้ง branch · Figma badge ยังเป็น "กำลังทำ" จนกว่าจะ merge · Commit

## ไม่บังคับ (ทำเมื่อสั่ง)
วาดเฟรม M9b, M9c, D3c, D3f ใหม่บน Figma หน้า 09

## หมายเหตุ
โฟลเดอร์หลักมี `seed.sql` และ `cloud_demo.sql` ที่ยังไม่ commit งานนี้แก้สองไฟล์เดียวกัน ตอนรวมอาจชนกัน แผนนี้ไม่แตะของในโฟลเดอร์หลัก
