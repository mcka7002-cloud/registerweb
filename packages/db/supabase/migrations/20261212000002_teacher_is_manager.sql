-- MVP3b.2: รวม role ผู้จัดการสาขา (branch_manager) เข้ากับครู (teacher) · คำถาม Story ข้อ 155–156
-- ครูทุกคนมีสิทธิ์ที่ผู้จัดการเคยมี เฉพาะสาขาที่ผูกไว้: ดูการชำระเงินและสต็อก · แก้ตารางคลาส สร้างคลาสล่วงหน้า กำหนดครูประจำคลาส ·
-- เช็คชื่อแทนได้ทุกคลาสของสาขา · นำเข้านักเรียน · ลง แก้ เอาประกาศลง · แก้บันทึกการบาดเจ็บของครูคนอื่น
-- ยังเป็นของแอดมินอย่างเดียว: ยกเลิกการเช็คชื่อ, บัญชีโรงเรียน (transactions), กฎแอดมิน 2 คนเมื่อยกเลิกใบเสร็จ
-- สัญญางาน docs/mvp3b/contracts.md (หัวข้อ MVP3b.2) · ทดสอบใน tests/mvp3b_2_test.sql
-- ค่า 'branch_manager' ยังอยู่ใน enum app_role เพราะลบค่าออกจาก enum ไม่ได้ถ้าไม่สร้าง type ใหม่ แต่ไม่มีใครมีได้อีก (check ด้านล่าง)
-- is_manager() ใช้ชื่อเดิมเพราะ policy และฟังก์ชันอีกหลายตัวเรียกอยู่ ตอนนี้แปลว่า "แอดมินหรือครู"

-- ============================================================
-- 1. ข้อมูล: ผู้จัดการเดิมเป็นครู (ผูกสาขาเดิมไว้) แล้วห้ามกำหนด role นี้อีก
--    trigger audit ทำงานเฉพาะผู้ใช้ที่เรียกผ่าน API จึงบันทึกลง audit_logs เองในรูปเดียวกัน (หน้าประวัติการแก้ไขอ่านได้)
-- ============================================================
insert into public.audit_logs (action, entity, entity_id, data)
  select 'update_setting', 'profiles', id, jsonb_build_object('changes', jsonb_build_object('role', jsonb_build_array('branch_manager', 'teacher')))
    from public.profiles where role = 'branch_manager';
update public.profiles set role = 'teacher' where role = 'branch_manager';
alter table public.profiles add constraint profiles_role_no_manager check (role <> 'branch_manager');

-- ============================================================
-- 2. ตัวช่วยสิทธิ์
-- ============================================================
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin', 'teacher'), false)
$$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin', 'teacher'), false)
$$;

-- ============================================================
-- 3. สร้างคลาสล่วงหน้า (generate_class_sessions): ครูของสาขาทำได้
-- ============================================================
create or replace function public.generate_class_sessions(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_admin() or (public.my_role() = 'teacher' and public.has_branch(p_branch))) then
    raise exception 'FORBIDDEN';
  end if;
  n := public._generate_sessions(p_branch, p_from, p_to);
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'generate_sessions', 'class_sessions', null,
            jsonb_build_object('from', p_from, 'to', p_to, 'created', n));
  return jsonb_build_object('created', n);
end $$;

-- ============================================================
-- 4. ประกาศ: ครูของสาขาลง แก้ และเอาลงได้ (ประกาศทุกสาขายังเป็นของแอดมิน)
-- ============================================================
create or replace function public.post_notice(p_branch uuid, p_body text, p_show_until date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if not (public.is_admin() or (public.my_role() = 'teacher' and p_branch is not null and public.has_branch(p_branch))) then
    raise exception 'FORBIDDEN';
  end if;
  if v_body = '' then raise exception 'BODY_REQUIRED'; end if;
  if char_length(v_body) > 200 then raise exception 'BODY_TOO_LONG'; end if;
  if p_show_until is null or p_show_until < public.bkk_today() or p_show_until > public.bkk_today() + 90 then
    raise exception 'BAD_DATE';
  end if;
  insert into public.notices (branch_id, body, show_until, created_by) values (p_branch, v_body, p_show_until, auth.uid())
  returning id into v_id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'post_notice', 'notices', v_id, jsonb_build_object('show_until', p_show_until));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.take_down_notice(p_notice uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n public.notices%rowtype;
begin
  select * into n from public.notices where id = p_notice for update;
  if n.id is null or not (public.is_admin()
                          or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if n.taken_down_at is not null then raise exception 'ALREADY_DOWN'; end if;
  update public.notices set taken_down_by = auth.uid(), taken_down_at = now() where id = n.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (n.branch_id, auth.uid(), 'take_down_notice', 'notices', n.id, null);
  return '{}'::jsonb;
end $$;

create or replace function public.edit_notice(p_notice uuid, p_body text, p_show_until date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n public.notices%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into n from public.notices where id = p_notice for update;
  if n.id is null or not (public.is_admin()
                          or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if n.taken_down_at is not null then raise exception 'ALREADY_DOWN'; end if;
  if n.show_until < public.bkk_today() then raise exception 'NOTICE_ENDED'; end if;
  if v_body = '' then raise exception 'BODY_REQUIRED'; end if;
  if char_length(v_body) > 200 then raise exception 'BODY_TOO_LONG'; end if;
  if p_show_until is null or p_show_until < public.bkk_today() or p_show_until > public.bkk_today() + 90 then
    raise exception 'BAD_DATE';
  end if;
  if v_body = n.body and p_show_until = n.show_until then raise exception 'NO_CHANGE'; end if;
  insert into public.notice_edits (notice_id, edited_by, before)
    values (n.id, auth.uid(), jsonb_build_object('body', n.body, 'show_until', n.show_until));
  update public.notices set body = v_body, show_until = p_show_until, updated_by = auth.uid(), updated_at = now(),
         edit_count = edit_count + 1
   where id = n.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (n.branch_id, auth.uid(), 'edit_notice', 'notices', n.id, jsonb_build_object('show_until', p_show_until));
  return '{}'::jsonb;
end $$;

create or replace function public.list_notices() returns table (
  id uuid, branch_id uuid, branch_name text, body text, show_until date, created_at timestamptz, created_by_name text,
  taken_down_at timestamptz, taken_down_by_name text, status text, can_take_down boolean,
  updated_at timestamptz, updated_by_name text, edit_count int, can_edit boolean, edits jsonb)
language sql stable security definer set search_path = public as $$
  select n.id, n.branch_id, b.name, n.body, n.show_until, n.created_at, pc.full_name, n.taken_down_at, pt.full_name,
         case when n.taken_down_at is not null then 'down' when n.show_until < public.bkk_today() then 'ended' else 'live' end,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))),
         n.updated_at, pu.full_name, n.edit_count,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))),
         coalesce((select jsonb_agg(jsonb_build_object('edited_at', e.edited_at, 'edited_by_name', pe.full_name,
                                                        'before_body', e.before ->> 'body', 'before_show_until', e.before ->> 'show_until')
                                    order by e.edited_at desc)
                     from public.notice_edits e left join public.profiles pe on pe.id = e.edited_by
                    where e.notice_id = n.id), '[]'::jsonb)
    from public.notices n
    left join public.branches b on b.id = n.branch_id
    left join public.profiles pc on pc.id = n.created_by
    left join public.profiles pt on pt.id = n.taken_down_by
    left join public.profiles pu on pu.id = n.updated_by
   where public.is_staff() and (n.branch_id is null or public.has_branch(n.branch_id))
   order by n.created_at desc
$$;

-- ============================================================
-- 5. เช็คชื่อแทน: ครูของสาขาเช็คแทนได้ทุกคลาสของสาขา (เดิมเฉพาะคลาสที่ตัวเองสอน หรือคลาสที่ยังไม่กำหนดครู)
-- ============================================================
create or replace function public.staff_checkin(p_client_uuid uuid, p_session uuid, p_student uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.class_sessions%rowtype;
  v_role public.app_role := public.my_role();
  v_code text;
begin
  select * into s from public.class_sessions where id = p_session;
  if s.id is null or s.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
  if not (v_role = 'admin' or (v_role = 'teacher' and public.has_branch(s.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  select code into v_code from public.students where id = p_student;
  return public.record_checkin(p_client_uuid, s.branch_id, coalesce(v_code, ''), now(), s.id,
                               'online', 'manual', trim(p_reason));
end $$;

-- ============================================================
-- 6. สิทธิ์เรียกฟังก์ชัน (create or replace คงสิทธิ์เดิมไว้ ใส่ซ้ำให้ชัด)
-- ============================================================
revoke execute on function
  public.generate_class_sessions(uuid, date, date), public.post_notice(uuid, text, date), public.take_down_notice(uuid),
  public.edit_notice(uuid, text, date), public.list_notices(), public.staff_checkin(uuid, uuid, uuid, text)
  from public, anon;
grant execute on function
  public.generate_class_sessions(uuid, date, date), public.post_notice(uuid, text, date), public.take_down_notice(uuid),
  public.edit_notice(uuid, text, date), public.list_notices(), public.staff_checkin(uuid, uuid, uuid, text)
  to authenticated;
