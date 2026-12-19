-- MVP3b.4: วันละหลายคลาสได้ถ้าเวลาไม่ทับกัน (ชีต คำถาม Story ข้อ 171–173) และจองหลายคลาสในคำขอเดียว
-- แทนกฎ SAME_DAY และ SAME_WEEKDAY

create or replace function public._book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_ids uuid[] := coalesce(p_sessions, '{}');
  v_min date; v_max date;
  v_booked int;
  n int := 0;
  s record;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null then raise exception 'FORBIDDEN'; end if;
  -- ล็อกนักเรียนด้วย: กฎเวลาทับนับข้ามแพ็ก คำขอสองแพ็กพร้อมกันต้องรอกัน
  perform 1 from public.students where id = pk.student_id for update;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if cardinality(v_ids) = 0 then return jsonb_build_object('booked', 0); end if;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x) then raise exception 'DUPLICATE'; end if;

  for s in select u.id as want, cs.* from unnest(v_ids) u(id)
             left join public.class_sessions cs on cs.id = u.id loop
    if s.branch_id is distinct from pk.branch_id or s.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
    if s.class_date < v_today then raise exception 'IN_PAST'; end if;
    if exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = s.want
                 and b.status <> 'cancelled') then
      raise exception 'DUPLICATE';
    end if;
    if not (s.class_type = any (pk.class_types)) then raise exception 'CLASS_TYPE_MISMATCH'; end if;
  end loop;

  select min(class_date), max(class_date) into v_min, v_max from public.class_sessions where id = any (v_ids);
  if pk.expires_on is not null then
    if v_max > pk.expires_on then raise exception 'OUT_OF_WINDOW'; end if;
  else
    select least(v_min, min(cs.class_date)), greatest(v_max, max(cs.class_date)) into v_min, v_max
      from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
     where b.student_package_id = pk.id and b.status in ('booked', 'attended');
    if v_max > v_min + pk.duration_days - 1 or v_min > pk.must_start_by then raise exception 'OUT_OF_WINDOW'; end if;
  end if;

  if pk.sessions_total is not null then
    select count(*) into v_booked from public.bookings where student_package_id = pk.id and status = 'booked';
    if cardinality(v_ids) > pk.sessions_total + pk.bonus_sessions - pk.sessions_used - v_booked then
      raise exception 'TOO_MANY';
    end if;
  end if;

  -- วันละหลายคลาสได้ แต่เวลาต้องไม่ทับกัน (นับต่อนักเรียน ข้ามแพ็ก) ต่อกันพอดีได้
  if exists (
    select 1 from public.class_sessions n
      join public.class_sessions o on o.id <> n.id and o.class_date = n.class_date
           and not o.cancelled and n.starts_at < o.ends_at and o.starts_at < n.ends_at
     where n.id = any (v_ids)
       and (o.id = any (v_ids) or exists (select 1 from public.bookings b where b.class_session_id = o.id
              and b.student_id = pk.student_id and b.status <> 'cancelled'))
  ) then raise exception 'TIME_OVERLAP'; end if;

  if pk.weekly_limit is not null
     and exists (select 1 from (select date_trunc('week', class_date::timestamp) as w, true as is_new
                                  from public.class_sessions where id = any (v_ids)
                                union all
                                select date_trunc('week', cs.class_date::timestamp), false
                                  from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
                                 where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup) d
                  group by d.w having count(*) > pk.weekly_limit and bool_or(d.is_new)) then
    raise exception 'WEEKLY_LIMIT';
  end if;

  if exists (select 1 from public.class_sessions cs
              where cs.id = any (v_ids) and public.package_blocked_by(pk.id, cs.class_date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  update public.bookings set status = 'booked', student_package_id = pk.id, created_by = auth.uid(), created_at = now()
   where student_id = pk.student_id and class_session_id = any (v_ids) and status = 'cancelled';
  get diagnostics n = row_count;
  insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  select pk.branch_id, pk.student_id, pk.id, x, auth.uid() from unnest(v_ids) x
   where not exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = x);
  get diagnostics v_booked = row_count;
  n := n + v_booked;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (pk.branch_id, auth.uid(), 'book', 'student_packages', pk.id, jsonb_build_object('sessions', to_jsonb(v_ids)));
  return jsonb_build_object('booked', n);
end $$;

create or replace function public._check_regular_schedules(pk public.student_packages, p_schedules uuid[], p_parent boolean, p_age int) returns void
language plpgsql stable security definer set search_path = public as $$
declare s record;
begin
  if coalesce(cardinality(p_schedules), 0) <> pk.weekly_limit
     or cardinality(p_schedules) <> (select count(distinct x) from unnest(p_schedules) x) then
    raise exception 'WRONG_DAY_COUNT';
  end if;
  for s in select u.id as want, cs.* from unnest(p_schedules) u(id) left join public.class_schedules cs on cs.id = u.id loop
    if s.id is null or not s.is_active or s.branch_id <> pk.branch_id then raise exception 'SCHEDULE_UNAVAILABLE'; end if;
    if not (s.class_type = any (pk.class_types)) then raise exception 'CLASS_TYPE_MISMATCH'; end if;
    if p_parent and not public._age_fits(p_age, s.age_min, s.age_max) and not public._was_regular(pk.student_id, s.id, pk.id) then
      raise exception 'AGE_MISMATCH';
    end if;
  end loop;
  if exists (select 1 from public.class_schedules a join public.class_schedules b
               on a.id < b.id and a.weekday = b.weekday and a.starts_at < b.ends_at and b.starts_at < a.ends_at
              where a.id = any (p_schedules) and b.id = any (p_schedules)) then
    raise exception 'TIME_OVERLAP';
  end if;
end $$;

create or replace function public._regular_plan(p_package uuid, p_schedules uuid[], p_from date, p_count int, p_first_kept date,
                                     p_replace_from date)
returns table (class_date date, schedule_id uuid, starts_at time, ends_at time, session_id uuid, booked_count int, capacity int)
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_last date;
  v_weeks jsonb := '{}'::jsonb;
  w text;
  n int := 0;
  c record;
begin
  select * into pk from public.student_packages where id = p_package;
  if p_count <= 0 then return; end if;
  -- จำนวนที่จองไว้แล้วในแต่ละสัปดาห์ (ที่ยังอยู่หลังเปลี่ยน)
  select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb) into v_weeks from (
    select to_char(date_trunc('week', cs.class_date::timestamp), 'YYYY-MM-DD') as k, count(*) as cnt
      from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
     where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup
       and (p_replace_from is null or b.status <> 'booked' or cs.class_date < p_replace_from)
     group by 1) q;

  v_last := coalesce(pk.expires_on, p_first_kept + pk.duration_days - 1);
  for c in
    select d::date as dd, cs.id as sid, cs.starts_at as st, cs.ends_at as en, cs.capacity as cap, se.id as sess, se.cancelled as canc,
           (select count(*) from public.bookings b where b.class_session_id = se.id and b.status <> 'cancelled')::int as cnt,
           -- ข้ามคลาสที่จองไว้แล้ว หรือนักเรียนมีคลาสอื่นที่เวลาทับในวันนั้น ไม่นับที่กำลังจะถูกย้าย
           exists (select 1 from public.bookings b join public.class_sessions s2 on s2.id = b.class_session_id
                    where b.student_id = pk.student_id and b.status <> 'cancelled'
                      and (s2.id = se.id or (s2.class_date = d::date and not s2.cancelled and s2.starts_at < cs.ends_at and cs.starts_at < s2.ends_at))
                      and not (b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
                               and p_replace_from is not null and s2.class_date >= p_replace_from)) as busy
      from generate_series(greatest(p_from, v_today), coalesce(v_last, p_from + pk.duration_days + 6), interval '1 day') d
      join public.class_schedules cs on cs.id = any (p_schedules) and cs.weekday = extract(dow from d)
      left join public.class_sessions se on se.branch_id = cs.branch_id and se.class_date = d::date and se.starts_at = cs.starts_at
     where not exists (select 1 from public.holidays h where h.holiday_date = d::date
                         and (h.branch_id is null or h.branch_id = cs.branch_id))
     order by d, cs.starts_at
  loop
    if c.canc then continue; end if;
    if c.busy then continue; end if;
    -- ช่วงของแพ็กที่ยังไม่เริ่ม: นับจากวันแรกที่จองจริง
    if v_last is null then v_last := c.dd + pk.duration_days - 1; end if;
    exit when c.dd > v_last;
    w := to_char(date_trunc('week', c.dd::timestamp), 'YYYY-MM-DD');
    if coalesce((v_weeks ->> w)::int, 0) >= pk.weekly_limit then continue; end if;
    v_weeks := v_weeks || jsonb_build_object(w, coalesce((v_weeks ->> w)::int, 0) + 1);
    class_date := c.dd; schedule_id := c.sid; starts_at := c.st; ends_at := c.en; session_id := c.sess;
    booked_count := coalesce(c.cnt, 0); capacity := c.cap;
    return next;
    n := n + 1;
    exit when n >= p_count;
  end loop;
end $$;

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
  if public._package_mode(pk) <> 'single' then raise exception 'NOT_SINGLE'; end if;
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
                 and cs.class_date between v_today and least(v_last, v_today + 27)
                 and public._age_fits(public._age_on(v_birth, coalesce(v_first, cs.class_date)), cs.age_min, cs.age_max)) s),
      '[]'::jsonb));
end $$;

-- จองหลายคลาสในคำขอเดียว (ผู้ปกครอง): ตามลำดับวันเวลา หยุดที่ข้อแรกที่ถูกปฏิเสธ ของก่อนหน้ายังจองอยู่
create function public.portal_book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_id uuid;
  v_booked int := 0;
  v_stopped text;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null or not public.owns_student(pk.student_id) then raise exception 'FORBIDDEN'; end if;
  if cardinality(p_sessions) <> (select count(distinct x) from unnest(p_sessions) x) then raise exception 'DUPLICATE'; end if;
  for v_id in select u.id from unnest(p_sessions) u(id) left join public.class_sessions cs on cs.id = u.id
               order by cs.class_date, cs.starts_at loop
    begin
      v_booked := v_booked + (public.portal_book_session(p_package, v_id) ->> 'booked')::int;
    exception when raise_exception then
      v_stopped := sqlerrm;
      exit;
    end;
  end loop;
  return jsonb_build_object('booked', v_booked, 'stopped_by', v_stopped);
end $$;
revoke execute on function public.portal_book_sessions(uuid, uuid[]) from public, anon;
grant execute on function public.portal_book_sessions(uuid, uuid[]) to authenticated;
