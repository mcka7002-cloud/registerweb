-- MVP3b.3: ย้ายสิทธิ์สามกลุ่มจากครูกลับไปที่เจ้าของ (role 'admin') · คำถาม Story ข้อ 155
--   1) ดูการชำระเงินทั้งสาขาและความเคลื่อนไหวสต็อก  2) แก้ตารางคลาสและสร้างคลาสล่วงหน้า  3) นำเข้านักเรียนจากไฟล์ CSV
-- ครูยังรับเงิน ตรวจสลิป และเห็นเงินที่ตัวเองรับ (policy payments_received) · ยังกำหนดครูประจำคลาส เช็คชื่อแทน
-- เพิ่มนักเรียนเก่าทีละคน และลงประกาศสาขาตัวเองได้ · is_manager() ยังแปลว่า "แอดมินหรือครู" เพราะ set_session_teachers ใช้อยู่
-- สัญญางาน docs/mvp3b/contracts.md (หัวข้อ MVP3b.3) · ทดสอบใน tests/mvp3b_3_test.sql

-- ============================================================
-- 1. การเงินและสต็อก: เจ้าของเท่านั้น
-- ============================================================
drop policy payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated using (public.is_admin());

drop policy stock_movements_read on public.stock_movements;
create policy stock_movements_read on public.stock_movements for select to authenticated using (public.is_admin());

-- ============================================================
-- 2. ตารางคลาส: เจ้าของเท่านั้น (อ่านยังได้ทุกคนตาม policy *_read)
-- ============================================================
drop policy class_schedules_manage on public.class_schedules;
create policy class_schedules_manage on public.class_schedules for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy class_sessions_manage on public.class_sessions;
create policy class_sessions_manage on public.class_sessions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.generate_class_sessions(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  n := public._generate_sessions(p_branch, p_from, p_to);
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'generate_sessions', 'class_sessions', null,
            jsonb_build_object('from', p_from, 'to', p_to, 'created', n));
  return jsonb_build_object('created', n);
end $$;

-- ============================================================
-- 3. นำเข้านักเรียนทั้งไฟล์: เจ้าของเท่านั้น
-- ============================================================
create or replace function public.import_students(p_branch uuid, p_rows jsonb, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'BAD_INPUT'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'TOO_MANY'; end if;
  res := public._import_rows(p_branch, p_rows, p_commit);
  if (res ->> 'created')::int > 0 then
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (p_branch, auth.uid(), 'import_students', 'students', null,
              jsonb_build_object('created', res -> 'created', 'carried', res -> 'carried'));
  end if;
  return res - 'students' - 'carried';
end $$;

-- ============================================================
-- 4. วันสอนของครู: ก่อนหน้านี้ครูทุกคนอ่านของครูทุกสาขาได้หลังรวม role
-- ============================================================
drop policy day_claims_self on public.teacher_day_claims;
create policy day_claims_self on public.teacher_day_claims for select to authenticated
  using (teacher_id = auth.uid() or public.is_admin());

-- ============================================================
-- 5. สิทธิ์เรียกฟังก์ชัน (create or replace คงสิทธิ์เดิมไว้ ใส่ซ้ำให้ชัด)
-- ============================================================
revoke execute on function public.generate_class_sessions(uuid, date, date), public.import_students(uuid, jsonb, boolean)
  from public, anon;
grant execute on function public.generate_class_sessions(uuid, date, date), public.import_students(uuid, jsonb, boolean)
  to authenticated;
