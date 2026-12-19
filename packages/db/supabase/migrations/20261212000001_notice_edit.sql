-- MVP3b.1: แก้ประกาศถึงผู้ปกครองได้ พร้อมประวัติว่าใครแก้ เมื่อไร และข้อความเดิม (คำถาม Story ข้อ 145)
-- ข้อ 146 (ไม่ขึ้นการ์ดบาดเจ็บในหน้าแรกผู้ปกครอง) ทำที่หน้าจอทั้งหมด ไม่มี SQL ใหม่ · `student_injuries(p_recent)` ยังอยู่ แค่ไม่มีใครส่งค่า true
-- สัญญางาน docs/mvp3b/contracts.md (ตาราง Defaults) · ทดสอบใน tests/mvp3b_1_test.sql
-- ใครแก้ได้ = คนเดียวกับคนเอาลง (แอดมินทุกประกาศ ผู้จัดการเฉพาะประกาศของสาขาตัวเอง) จนกว่าจะได้คำตอบข้อ 152

-- ============================================================
-- 1. ตาราง
-- ============================================================
-- เหมือน injury_reports: นับครั้งที่แก้ที่แถว ค่าเดิมเก็บในตารางประวัติ
alter table public.notices
  add column updated_by uuid references public.profiles(id),
  add column updated_at timestamptz,
  add column edit_count int not null default 0;

create table public.notice_edits (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices(id),
  edited_by uuid not null references public.profiles(id),
  edited_at timestamptz not null default clock_timestamp(),
  before jsonb not null
);
create index on public.notice_edits (notice_id, edited_at);
alter table public.notice_edits enable row level security;
-- เฉพาะเจ้าหน้าที่ที่เห็นประกาศนั้น · ผู้ปกครองเห็นแค่ข้อความล่าสุดในตาราง notices
create policy notice_edits_read on public.notice_edits for select to authenticated
  using (public.is_staff() and exists (select 1 from public.notices n where n.id = notice_id));

-- ============================================================
-- 2. แก้ประกาศ
-- ============================================================
-- แก้ได้เฉพาะประกาศที่ยังแสดงอยู่ (ไม่ถูกเอาลง ไม่หมดเวลา) · ข้อความ 1–200 ตัว · วันแสดงถึงวันนี้ถึง 90 วัน เหมือนตอนลง
create function public.edit_notice(p_notice uuid, p_body text, p_show_until date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n public.notices%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into n from public.notices where id = p_notice for update;
  if n.id is null or not (public.is_admin()
                          or (public.my_role() = 'branch_manager' and n.branch_id is not null and public.has_branch(n.branch_id))) then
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

-- ============================================================
-- 3. รายการประกาศของเจ้าหน้าที่ + ข้อมูลการแก้ (คอลัมน์ใหม่ต่อท้าย) · ต้องลบแล้วสร้างใหม่เพราะชนิดที่คืนเปลี่ยน
-- ============================================================
drop function public.list_notices();
create function public.list_notices() returns table (
  id uuid, branch_id uuid, branch_name text, body text, show_until date, created_at timestamptz, created_by_name text,
  taken_down_at timestamptz, taken_down_by_name text, status text, can_take_down boolean,
  updated_at timestamptz, updated_by_name text, edit_count int, can_edit boolean, edits jsonb)
language sql stable security definer set search_path = public as $$
  select n.id, n.branch_id, b.name, n.body, n.show_until, n.created_at, pc.full_name, n.taken_down_at, pt.full_name,
         case when n.taken_down_at is not null then 'down' when n.show_until < public.bkk_today() then 'ended' else 'live' end,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'branch_manager' and n.branch_id is not null and public.has_branch(n.branch_id))),
         n.updated_at, pu.full_name, n.edit_count,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'branch_manager' and n.branch_id is not null and public.has_branch(n.branch_id))),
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
-- 4. สิทธิ์ (drop ทำให้สิทธิ์ของ list_notices หาย ต้องให้ใหม่)
-- ============================================================
revoke execute on function public.edit_notice(uuid, text, date), public.list_notices() from public, anon;
grant execute on function public.edit_notice(uuid, text, date), public.list_notices() to authenticated;
