-- MVP3c รอบ 1: ขาดเรียนแล้วครั้งนั้นหาย (ข้อ 71) · สัญญางาน docs/mvp3c/contracts.md · ทดสอบใน tests/mvp3c_test.sql
--   ครั้งคงเหลือ = ทั้งหมด + โบนัส − มาเรียน (sessions_used) − ครั้งที่เสีย (sessions_lost)
--   จองได้อีก    = ครั้งคงเหลือ − ที่จองค้างไว้ (_package_left)
-- การขาดก่อนขึ้น migration นี้ไม่ย้อนหัก

alter table public.bookings add column forfeited boolean not null default false;
alter table public.student_packages add column sessions_lost int not null default 0 check (sessions_lost >= 0);

-- จองค้างของวันที่ผ่านไปแล้ว (งานกลางคืนยังไม่ได้รัน) = ขาดแบบเดิม ต้องทำก่อนสร้าง trigger
update public.bookings b set status = 'absent'
  from public.class_sessions s
 where s.id = b.class_session_id and b.status = 'booked' and s.class_date < public.bkk_today();

-- การจองที่ "กลายเป็น" ขาด = เสียครั้ง · ออกจากสถานะขาดเมื่อไร ครั้งคืน
-- คลาสที่ยิมยกเลิกหรือตรงวันหยุดของสาขา ไม่นับว่าเสีย
create function public._booking_forfeit() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status <> 'absent' then
    new.forfeited := false;
  elsif old.status <> 'absent' then
    new.forfeited := new.student_package_id is not null and exists (
      select 1 from public.class_sessions cs
       where cs.id = new.class_session_id and not cs.cancelled
         and not exists (select 1 from public.holidays h
                          where h.holiday_date = cs.class_date and (h.branch_id is null or h.branch_id = cs.branch_id)));
  end if;
  return new;
end $$;
create trigger booking_forfeit before update of status on public.bookings
  for each row execute function public._booking_forfeit();

create function public._count_lost() returns trigger language plpgsql security definer set search_path = public as $$
declare v_ids uuid[];
begin
  if tg_op = 'DELETE' then v_ids := array[old.student_package_id];
  elsif tg_op = 'INSERT' then v_ids := array[new.student_package_id];
  else v_ids := array[old.student_package_id, new.student_package_id];
  end if;
  update public.student_packages p
     set sessions_lost = (select count(*) from public.bookings b where b.student_package_id = p.id and b.forfeited)
   where p.id = any (v_ids)
     and p.sessions_lost <> (select count(*) from public.bookings b where b.student_package_id = p.id and b.forfeited);
  return null;
end $$;
create trigger count_lost after insert or update or delete on public.bookings
  for each row execute function public._count_lost();

-- จองได้อีกกี่ครั้ง · null = ไม่จำกัด
create function public._package_left(p_package uuid) returns int
language sql stable security definer set search_path = public as $$
  select p.sessions_total + p.bonus_sessions - p.sessions_used - p.sessions_lost
         - (select count(*) from public.bookings b where b.student_package_id = p.id and b.status = 'booked')::int
    from public.student_packages p where p.id = p_package
$$;
revoke execute on function public._booking_forfeit() from public, anon, authenticated;
revoke execute on function public._count_lost() from public, anon, authenticated;
revoke execute on function public._package_left(uuid) from public, anon, authenticated;

create or replace function public.package_blocked_by(p_package uuid, p_date date) returns uuid
language sql stable security definer set search_path = public as $$
  select q.id
    from public.student_packages p
    join public.student_packages q on q.student_id = p.student_id and q.branch_id = p.branch_id
         and q.class_types && p.class_types and (q.created_at, q.id) < (p.created_at, p.id)
   cross join lateral (
         select min(cs.class_date) filter (where b.status in ('booked', 'attended')) as first_day
           from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
          where b.student_package_id = q.id) u
   where p.id = p_package and p.starts_on is null and q.status = 'active'
     and (public.owns_student(p.student_id) or public.staff_sees_student(p.student_id))
     and (q.sessions_total is null or public._package_left(q.id) > 0)
     and p_date <= coalesce(q.expires_on, u.first_day + q.duration_days - 1, q.must_start_by)
   order by q.created_at, q.id limit 1
$$;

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
    if cardinality(v_ids) > public._package_left(pk.id) then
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
                 else public._package_left(pk.id) end,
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

create or replace function public.change_regular_classes(p_package uuid, p_schedules uuid[], p_from date, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_first_kept date;
  v_last date;
  v_cancel int;
  v_left int;
  v_plan jsonb;
  v_count int;
  v_first_new date;
  v_booked int := 0;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null or not (public.is_staff() and public.has_branch(pk.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if public._package_mode(pk) <> 'weekly' then raise exception 'NOT_WEEKLY'; end if;
  perform public._check_regular_schedules(pk, p_schedules, false, 0);

  -- วันแรกของแพ็กจากคลาสที่ไม่ถูกย้าย (มาเรียนแล้ว · ก่อนวันเปลี่ยน · ชดเชย)
  select coalesce(pk.starts_on, min(cs.class_date)) into v_first_kept
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
   where b.student_package_id = pk.id and b.status in ('booked', 'attended')
     and (b.status = 'attended' or b.is_makeup or cs.class_date < p_from);
  v_last := coalesce(pk.expires_on, v_first_kept + pk.duration_days - 1, pk.must_start_by + pk.duration_days - 1);
  if p_from is null or p_from < v_today or p_from > v_last then raise exception 'FROM_DATE'; end if;

  select count(*) into v_cancel
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
   where b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup and cs.class_date >= p_from;
  v_left := public._package_left(pk.id) + v_cancel;

  select coalesce(jsonb_agg(jsonb_build_object('date', p.class_date, 'schedule_id', p.schedule_id, 'starts_at', p.starts_at,
                                               'ends_at', p.ends_at, 'session_id', p.session_id, 'booked_count', p.booked_count,
                                               'capacity', p.capacity) order by p.class_date, p.starts_at), '[]'::jsonb),
         count(*), min(p.class_date)
    into v_plan, v_count, v_first_new
    from public._regular_plan(pk.id, p_schedules, p_from, v_left, v_first_kept, p_from) p;
  if exists (select 1 from jsonb_array_elements(v_plan) e where public.package_blocked_by(pk.id, (e ->> 'date')::date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  if p_commit then
    update public.bookings b set status = 'cancelled'
      from public.class_sessions cs
     where cs.id = b.class_session_id and b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
       and cs.class_date >= p_from;
    if v_count > 0 then v_booked := public._book_plan(pk.id, v_plan); end if;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (pk.branch_id, auth.uid(), 'change_regular', 'student_packages', pk.id,
              jsonb_build_object('old', to_jsonb(pk.regular_schedules), 'new', to_jsonb(p_schedules), 'from', p_from,
                                 'cancelled', v_cancel, 'booked', v_booked));
    update public.student_packages set regular_schedules = p_schedules, regular_set_by = auth.uid(), regular_set_at = now()
     where id = pk.id;
  end if;
  return jsonb_build_object('cancelled', v_cancel, 'dates', v_plan,
                            'last_day', coalesce(pk.expires_on, least(v_first_kept, v_first_new) + pk.duration_days - 1),
                            'short_by', v_left - v_count, 'booked', v_booked);
end $$;

create or replace function public.record_checkin(
  p_client_uuid uuid,
  p_branch uuid,
  p_barcode text,
  p_scanned_at timestamptz,
  p_class_session uuid,
  p_source public.attendance_source default 'online',
  p_method public.attendance_method default 'scan',
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_student public.students%rowtype;
  v_pkg public.student_packages%rowtype;
  v_booking public.bookings%rowtype;
  v_session public.class_sessions%rowtype;
  v_day date := (p_scanned_at at time zone 'Asia/Bangkok')::date;
  v_problem text;
  v_existing uuid;
  v_att uuid;
  v_counts boolean;
begin
  if not (public.has_branch(p_branch) and public.my_role() in ('admin', 'branch_manager', 'teacher', 'kiosk')) then
    raise exception 'FORBIDDEN';
  end if;

  select id into v_existing from public.attendances where client_uuid = p_client_uuid;
  if v_existing is not null then
    return jsonb_build_object('status', 'duplicate', 'attendance_id', v_existing);
  end if;
  if exists (select 1 from public.checkin_review_queue where client_uuid = p_client_uuid) then
    return jsonb_build_object('status', 'queued');
  end if;

  select * into v_student from public.students where code = p_barcode and branch_id = p_branch;
  select * into v_session from public.class_sessions where id = p_class_session and branch_id = p_branch;

  if v_student.id is null then
    v_problem := 'ไม่พบรหัสนักเรียน';
  elsif v_session.id is null or v_session.class_date <> v_day then
    v_problem := 'ไม่พบคลาสของวันนี้';
  elsif exists (select 1 from public.attendances a where a.student_id = v_student.id
                  and a.class_session_id = v_session.id and a.voided_at is null) then
    -- ต้องมาก่อนหา booking: เช็คชื่อแล้ว booking เปลี่ยนเป็น attended
    v_problem := 'เช็คชื่อคลาสนี้แล้ว';
  else
    select b.* into v_booking from public.bookings b
      where b.student_id = v_student.id and b.class_session_id = v_session.id and b.status = 'booked';
    if v_booking.id is null then
      v_problem := 'ไม่ได้จองคลาสนี้';
    else
      select * into v_pkg from public.student_packages where id = v_booking.student_package_id for update;
      if v_pkg.branch_id <> p_branch then
        v_problem := 'แพ็กเกจของสาขาอื่น';
      elsif v_pkg.status <> 'active'
         or (v_pkg.expires_on is not null and v_pkg.expires_on < v_day)
         or (v_pkg.starts_on is null and v_pkg.must_start_by < v_day) then
        v_problem := 'แพ็กเกจหมดอายุ';
      elsif v_pkg.sessions_total is not null and v_pkg.sessions_used + v_pkg.sessions_lost >= v_pkg.sessions_total + v_pkg.bonus_sessions then
        v_problem := 'ครั้งคงเหลือ = 0';
      end if;
    end if;
  end if;

  if v_problem is not null then
    if p_source = 'offline_sync' then
      insert into public.checkin_review_queue (branch_id, client_uuid, student_id, barcode, scanned_at, problem)
        values (p_branch, p_client_uuid, v_student.id, p_barcode, p_scanned_at, v_problem);
      return jsonb_build_object('status', 'queued', 'problem', v_problem);
    end if;
    return jsonb_build_object('status', 'rejected', 'problem', v_problem,
      'student', v_student.nickname, 'student_name', nullif(trim(coalesce(v_student.first_name, '') || ' ' || coalesce(v_student.last_name, '')), ''));
  end if;

  v_counts := v_session.class_type = 'basic';
  insert into public.attendances (branch_id, student_id, student_package_id, booking_id, class_session_id,
      client_uuid, scanned_at, method, source, recorded_by, reason, counts_for_exam)
    values (p_branch, v_student.id, v_pkg.id, v_booking.id, v_session.id,
      p_client_uuid, p_scanned_at, p_method, p_source, auth.uid(), p_reason, v_counts)
    returning id into v_att;

  update public.student_packages
     set sessions_used = sessions_used + 1,
         starts_on = coalesce(starts_on, v_day),
         expires_on = coalesce(expires_on, v_day + duration_days - 1)
   where id = v_pkg.id;
  update public.bookings set status = 'attended' where id = v_booking.id;
  if v_counts then
    update public.students set exam_counter = exam_counter + 1 where id = v_student.id;
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'checkin', 'attendances', v_att,
            jsonb_build_object('source', p_source, 'method', p_method, 'reason', p_reason));

  return jsonb_build_object('status', 'ok', 'attendance_id', v_att, 'student', v_student.nickname,
    'student_name', v_student.first_name || ' ' || v_student.last_name,
    'remaining', case when v_pkg.sessions_total is null then null
                      else v_pkg.sessions_total + v_pkg.bonus_sessions - v_pkg.sessions_used - v_pkg.sessions_lost - 1 end);
end $$;

create or replace function public.move_student(p_student uuid, p_branch uuid, p_with_packages boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  v_today date := public.bkk_today();
  v_pkgs uuid[];
  n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into st from public.students where id = p_student for update;
  if st.id is null or not exists (select 1 from public.branches where id = p_branch) then raise exception 'FORBIDDEN'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'REASON_REQUIRED'; end if;
  if st.branch_id = p_branch then raise exception 'SAME_BRANCH'; end if;
  if exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
              where i.student_id = st.id and o.status = 'pending_review') then
    raise exception 'ORDER_PENDING';
  end if;

  -- แพ็กเกจที่ยังใช้ได้: ปกติต้องเรียนให้หมดก่อน · กรณีพิเศษย้ายทั้งคอร์ส
  select array_agg(x.id) into v_pkgs from (
    select id from public.student_packages
     where student_id = st.id and branch_id = st.branch_id and status = 'active'
       and (expires_on is null or expires_on >= v_today) and (starts_on is not null or must_start_by >= v_today)
       and (sessions_total is null or sessions_used + sessions_lost < sessions_total + bonus_sessions)
       for update) x;
  if v_pkgs is not null then
    if not coalesce(p_with_packages, false) then raise exception 'PACKAGE_ACTIVE'; end if;
    if exists (select 1 from public.student_packages where id = any (v_pkgs) and not public.branch_teaches(p_branch, class_types)) then
      raise exception 'CLASS_TYPE_UNAVAILABLE';
    end if;
    update public.student_packages set branch_id = p_branch where id = any (v_pkgs);
  end if;

  update public.bookings b set status = 'cancelled' from public.class_sessions cs
   where cs.id = b.class_session_id and b.student_id = st.id and b.status = 'booked' and cs.class_date >= v_today;
  get diagnostics n = row_count;
  update public.student_claims set show_until = null where student_id = st.id and show_until is not null;
  update public.students set branch_id = p_branch where id = st.id;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'move_student', 'students', st.id,
            jsonb_build_object('from_branch', st.branch_id, 'to_branch', p_branch, 'reason', btrim(p_reason),
                               'cancelled', n, 'moved_packages', coalesce(cardinality(v_pkgs), 0)));
  return jsonb_build_object('cancelled', n, 'packages', coalesce(cardinality(v_pkgs), 0));
end $$;

create or replace function public.follow_up_list(p_branch uuid default null) returns table (
  student_id uuid, name text, nickname text, branch_id uuid, branch_name text, reason text, since date, days int,
  last_attended date, contact_name text, contact_relation text, phone text, last_call jsonb)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_today date := public.bkk_today();
begin
  if not public.is_staff() or (p_branch is not null and not public.has_branch(p_branch)) then raise exception 'FORBIDDEN'; end if;
  return query
  with base as (
    select st.id, st.first_name || ' ' || st.last_name as nm, st.nickname as nick, st.branch_id as br, b.name as brn, st.phone as own_phone,
           (select max((a.scanned_at at time zone 'Asia/Bangkok')::date) from public.attendances a
             where a.student_id = st.id and a.voided_at is null and not a.is_trial) as last_att,
           (select max(a.scanned_at) from public.attendances a
             where a.student_id = st.id and a.voided_at is null and not a.is_trial) as last_att_at,
           -- ยอดยกมาจากระบบเดิม: วันจ่ายย้อนหลังตามวันหมดอายุ จึงนับจากวันที่นำเข้า
           (select min(case when p.carried_over then greatest(p.paid_on, (p.created_at at time zone 'Asia/Bangkok')::date) else p.paid_on end)
              from public.student_packages p
             where p.student_id = st.id and p.status = 'active'
               and not (p.expires_on is not null and p.expires_on < v_today)
               and not (p.starts_on is null and p.must_start_by < v_today)
               and (p.sessions_total is null or p.sessions_used + p.sessions_lost < p.sessions_total + p.bonus_sessions)) as running_paid,
           (select max(case when p.sessions_total is not null and p.sessions_used + p.sessions_lost >= p.sessions_total + p.bonus_sessions
                            then coalesce((select max((a.scanned_at at time zone 'Asia/Bangkok')::date) from public.attendances a
                                            where a.student_package_id = p.id and a.voided_at is null), p.expires_on, p.paid_on)
                            else coalesce(p.expires_on, p.must_start_by) end)
              from public.student_packages p where p.student_id = st.id) as ended,
           (select max(p.created_at) from public.student_packages p where p.student_id = st.id) as newest_pkg,
           exists (select 1 from public.orders o join public.order_items oi on oi.order_id = o.id
                    where oi.student_id = st.id and o.status = 'pending_review') as order_waiting
      from public.students st join public.branches b on b.id = st.branch_id
     where st.anonymized_at is null and public.has_branch(st.branch_id) and (p_branch is null or st.branch_id = p_branch)
  ), reasons as (
    select x.*, case when x.running_paid is not null then 'absent' else 'not_renewed' end as rsn,
           case when x.running_paid is not null then greatest(x.last_att, x.running_paid) else x.ended end as snc
      from base x
     where (x.running_paid is not null and greatest(x.last_att, x.running_paid) <= v_today - 14)
        or (x.running_paid is null and not x.order_waiting and x.ended is not null and x.ended <= v_today - 7)
  )
  select r.id, r.nm, r.nick, r.br, r.brn, r.rsn, r.snc, (v_today - r.snc)::int, r.last_att,
         g.full_name, g.relation, coalesce(g.phones[1], r.own_phone),
         (select jsonb_build_object('result', c.result, 'note', c.note, 'at', c.called_at, 'by_name', pr.full_name,
                                    'count', (select count(*) from public.follow_up_calls c2
                                               where c2.student_id = r.id and (c2.called_at at time zone 'Asia/Bangkok')::date >= r.snc))
            from public.follow_up_calls c left join public.profiles pr on pr.id = c.called_by
           where c.student_id = r.id and (c.called_at at time zone 'Asia/Bangkok')::date >= r.snc
           order by c.called_at desc limit 1)
    from reasons r
    left join lateral (select gd.full_name, gd.relation, gd.phones from public.guardians gd
                        where gd.student_id = r.id order by gd.sort_order, gd.id limit 1) g on true
   where not exists (select 1 from public.follow_up_calls q
                      where q.student_id = r.id and q.result = 'quit'
                        and q.called_at > coalesce(r.last_att_at, '-infinity'::timestamptz)
                        and q.called_at > coalesce(r.newest_pkg, '-infinity'::timestamptz))
   order by (v_today - r.snc) desc, r.nm;
end $$;
