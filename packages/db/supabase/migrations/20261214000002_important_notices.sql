-- MVP3b.3: ประกาศสำคัญ · หน้าแรกผู้ปกครองแสดงเฉพาะประกาศสำคัญ ประกาศทั้งหมดอยู่ในแท็บแจ้งเตือน
-- ประกาศสำคัญที่ยังแสดงอยู่มีได้ 1 อันต่อผู้ปกครองกลุ่มเดียวกัน: สาขาละ 1 และประกาศ "ทุกสาขา" ชนกับทุกสาขา
-- คนที่ลงหรือแก้ประกาศได้ ติ๊ก "สำคัญ" ได้ · สัญญางาน docs/mvp3b/contracts.md (MVP3b.3) · ทดสอบใน tests/mvp3b_3_test.sql

alter table public.notices add column important boolean not null default false;

-- เรียกจาก post_notice / edit_notice เท่านั้น · p_except = ประกาศที่กำลังแก้
create function public._check_important(p_branch uuid, p_except uuid) returns void
language plpgsql set search_path = public as $$
begin
  -- กันสองคนลงพร้อมกันแล้วผ่านทั้งคู่: คนหลังรอจนคนแรก commit แล้วจึงตรวจ
  perform pg_advisory_xact_lock(hashtext('public.notices.important'));
  if exists (select 1 from public.notices n
              where n.important and n.taken_down_at is null and n.show_until >= public.bkk_today()
                and n.id is distinct from p_except
                and (n.branch_id is null or p_branch is null or n.branch_id = p_branch)) then
    raise exception 'IMPORTANT_EXISTS';
  end if;
end $$;

-- พารามิเตอร์ใหม่มีค่าเริ่มต้น การเรียกแบบเดิมจึงยังใช้ได้ (ต้อง drop ก่อน ไม่งั้นชื่อชนกันสองแบบ)
drop function public.post_notice(uuid, text, date);
create function public.post_notice(p_branch uuid, p_body text, p_show_until date, p_important boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_important boolean := coalesce(p_important, false);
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
  if v_important then perform public._check_important(p_branch, null); end if;
  insert into public.notices (branch_id, body, show_until, important, created_by)
    values (p_branch, v_body, p_show_until, v_important, auth.uid())
  returning id into v_id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'post_notice', 'notices', v_id,
            jsonb_build_object('show_until', p_show_until, 'important', v_important));
  return jsonb_build_object('id', v_id);
end $$;

-- p_important null = คงค่าเดิม
drop function public.edit_notice(uuid, text, date);
create function public.edit_notice(p_notice uuid, p_body text, p_show_until date, p_important boolean default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n public.notices%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
  v_important boolean;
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
  v_important := coalesce(p_important, n.important);
  if v_body = n.body and p_show_until = n.show_until and v_important = n.important then raise exception 'NO_CHANGE'; end if;
  if v_important then perform public._check_important(n.branch_id, n.id); end if;
  insert into public.notice_edits (notice_id, edited_by, before)
    values (n.id, auth.uid(), jsonb_build_object('body', n.body, 'show_until', n.show_until, 'important', n.important));
  update public.notices set body = v_body, show_until = p_show_until, important = v_important, updated_by = auth.uid(),
         updated_at = now(), edit_count = edit_count + 1
   where id = n.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (n.branch_id, auth.uid(), 'edit_notice', 'notices', n.id,
            jsonb_build_object('show_until', p_show_until, 'important', v_important));
  return '{}'::jsonb;
end $$;

drop function public.list_notices();
create function public.list_notices() returns table (
  id uuid, branch_id uuid, branch_name text, body text, show_until date, created_at timestamptz, created_by_name text,
  taken_down_at timestamptz, taken_down_by_name text, status text, can_take_down boolean,
  updated_at timestamptz, updated_by_name text, edit_count int, can_edit boolean, edits jsonb, important boolean)
language sql stable security definer set search_path = public as $$
  select n.id, n.branch_id, b.name, n.body, n.show_until, n.created_at, pc.full_name, n.taken_down_at, pt.full_name,
         case when n.taken_down_at is not null then 'down' when n.show_until < public.bkk_today() then 'ended' else 'live' end,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))),
         n.updated_at, pu.full_name, n.edit_count,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'teacher' and n.branch_id is not null and public.has_branch(n.branch_id))),
         coalesce((select jsonb_agg(jsonb_build_object('edited_at', e.edited_at, 'edited_by_name', pe.full_name,
                                                        'before_body', e.before ->> 'body', 'before_show_until', e.before ->> 'show_until',
                                                        'before_important', coalesce((e.before ->> 'important')::boolean, false))
                                    order by e.edited_at desc)
                     from public.notice_edits e left join public.profiles pe on pe.id = e.edited_by
                    where e.notice_id = n.id), '[]'::jsonb),
         n.important
    from public.notices n
    left join public.branches b on b.id = n.branch_id
    left join public.profiles pc on pc.id = n.created_by
    left join public.profiles pt on pt.id = n.taken_down_by
    left join public.profiles pu on pu.id = n.updated_by
   where public.is_staff() and (n.branch_id is null or public.has_branch(n.branch_id))
   order by n.created_at desc
$$;

revoke execute on function public._check_important(uuid, uuid) from public, anon, authenticated;
revoke execute on function
  public.post_notice(uuid, text, date, boolean), public.edit_notice(uuid, text, date, boolean), public.list_notices()
  from public, anon;
grant execute on function
  public.post_notice(uuid, text, date, boolean), public.edit_notice(uuid, text, date, boolean), public.list_notices()
  to authenticated;
