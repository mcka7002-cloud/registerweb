-- ผู้ปกครองแพ็กรายสัปดาห์จองแยกวันเองได้ (ชีต คำถาม Story ข้อ 174, 182) สัญญางาน docs/mvp3b/contracts.md หัวข้อ MVP3b.5
-- เพดานต่อสัปดาห์ ครั้งคงเหลือ เวลาทับ และอายุแพ็ก ยังตรวจใน _book_sessions เหมือนเดิม
-- แพ็กที่ขายก่อน MVP3a (_package_mode = 'staff') ยังให้ครูจองให้เท่านั้น
-- migration ที่แก้ bookable_sessions หรือ portal_book_session ทีหลัง ต้องเริ่มจากฉบับในไฟล์นี้

-- คาบเดิมของเด็ก จองเองได้แม้อายุไม่ตรง (ข้อ 86) เฉพาะแพ็กรายสัปดาห์
create function public._own_regular(p public.student_packages, p_schedule uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public._package_mode(p) = 'weekly'
     and (p_schedule = any (p.regular_schedules) or public._was_regular(p.student_id, p_schedule, p.id)), false)
$$;
revoke execute on function public._own_regular(public.student_packages, uuid) from public, anon, authenticated;

create or replace function public.bookable_sessions(p_package uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_first date;
  v_last date;
  v_birth date;
  v_booked int;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null or not (public.owns_student(pk.student_id) or (public.is_staff() and public.has_branch(pk.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if public._package_mode(pk) = 'staff' then raise exception 'NOT_SINGLE'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  v_first := public._package_first_day(pk.id);
  v_last := coalesce(pk.expires_on, v_first + pk.duration_days - 1, pk.must_start_by + pk.duration_days - 1);
  select birth_date into v_birth from public.students where id = pk.student_id;
  select count(*) into v_booked from public.bookings where student_package_id = pk.id and status = 'booked';

  return jsonb_build_object(
    'left', case when pk.sessions_total is null then null
                 else pk.sessions_total + pk.bonus_sessions - pk.sessions_used - v_booked end,
    'booked', v_booked,
    -- คลาสของสัปดาห์นี้ที่ผ่านไปแล้ว: ไม่อยู่ในรายการ แต่ยังนับในเพดานต่อสัปดาห์
    'earlier', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'class_date', o.class_date, 'starts_at', o.starts_at, 'ends_at', o.ends_at)
                       order by o.class_date, o.starts_at)
        from public.bookings b join public.class_sessions o on o.id = b.class_session_id
       where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup
         and o.class_date >= date_trunc('week', v_today::timestamp)::date and o.class_date < v_today), '[]'::jsonb),
    'last_day', case when v_first is null and pk.expires_on is null then null else v_last end,
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'class_date', s.class_date, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
                                          'class_type', s.class_type, 'age_min', s.age_min, 'age_max', s.age_max,
                                          'mine', s.mine, 'full', s.cap is not null and s.cnt >= s.cap, 'clash', s.clash)
                       order by s.class_date, s.starts_at)
        from (select cs.*, cs.capacity as cap,
                     (select count(*) from public.bookings b where b.class_session_id = cs.id and b.status <> 'cancelled') as cnt,
                     exists (select 1 from public.bookings b where b.class_session_id = cs.id and b.student_package_id = pk.id
                               and b.status <> 'cancelled') as mine,
                     exists (select 1 from public.bookings b join public.class_sessions o on o.id = b.class_session_id
                              where b.student_id = pk.student_id and b.status <> 'cancelled' and not o.cancelled
                                and o.class_date = cs.class_date and o.starts_at < cs.ends_at and cs.starts_at < o.ends_at) as clash
                from public.class_sessions cs
               where cs.branch_id = pk.branch_id and not cs.cancelled and cs.class_type = any (pk.class_types)
                 and cs.class_date between v_today and least(v_last, v_today + 27)) s
       -- คลาสที่จองแล้วต้องอยู่ในรายการเสมอ ไม่งั้นจอนับเพดานต่อสัปดาห์ขาด
       where s.mine or public._own_regular(pk, s.schedule_id)
          or public._age_fits(public._age_on(v_birth, coalesce(v_first, s.class_date)), s.age_min, s.age_max)),
      '[]'::jsonb));
end $$;

create or replace function public.portal_book_session(p_package uuid, p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  s public.class_sessions%rowtype;
  v_birth date;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null or not public.owns_student(pk.student_id) then raise exception 'FORBIDDEN'; end if;
  if public._package_mode(pk) = 'staff' then raise exception 'NOT_SINGLE'; end if;
  select * into s from public.class_sessions where id = p_session;
  if s.id is null or s.branch_id <> pk.branch_id or s.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
  select birth_date into v_birth from public.students where id = pk.student_id;
  if not public._age_fits(public._age_on(v_birth, coalesce(public._package_first_day(pk.id), s.class_date)), s.age_min, s.age_max)
     and not public._own_regular(pk, s.schedule_id) then
    raise exception 'AGE_MISMATCH';
  end if;
  return public._book_sessions(pk.id, array[p_session]);
end $$;
