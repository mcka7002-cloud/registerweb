-- MVP3c ข้อ 9: คาบประจำที่จองได้ไม่ครบเพราะวันหยุด ได้สิทธิ์ชดเชย · สัญญางาน docs/mvp3c/contracts.md
--   ทดสอบใน tests/mvp3c_regular_holiday_test.sql
--   จำนวน = น้อยกว่าของ (ครั้งที่ขาด, วันหยุดที่ตรงคาบ) · วันละ 1 ต่อเด็ก · แพ็กไม่จำกัดครั้งไม่ได้
--   สิทธิ์ต้องมีการจองเดิม จึงบันทึกคลาสวันหยุดเป็นการจองที่ถูกปิดเพราะวันหยุด (เหมือนวันหยุดที่ลงทีหลัง)

-- วันหยุดในช่วงของแพ็กที่เด็กจะได้จองถ้าไม่ใช่วันหยุด (กฎเดียวกับ _regular_plan)
create function public._regular_holiday_slots(p_package uuid, p_schedules uuid[], p_from date, p_to date, p_plan jsonb,
                                              p_replace_from date, p_max int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_weeks jsonb := '{}'::jsonb;
  v_slots jsonb := '[]'::jsonb;
  v_last_date date;
  w text;
  c record;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.sessions_total is null or coalesce(p_max, 0) <= 0 or p_from is null then return v_slots; end if;
  -- จำนวนต่อสัปดาห์: การจองที่ยังอยู่ + แผนใหม่ + สิทธิ์วันหยุดที่ได้ไปแล้ว
  select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb) into v_weeks from (
    select to_char(date_trunc('week', d::timestamp), 'YYYY-MM-DD') as k, count(*) as cnt from (
      select cs.class_date as d
        from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
       where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup
         and (p_replace_from is null or b.status <> 'booked' or cs.class_date < p_replace_from)
      union all
      select (e ->> 'date')::date from jsonb_array_elements(p_plan) e
      union all
      select cs.class_date
        from public.makeup_rights r join public.bookings b on b.id = r.booking_id
        join public.class_sessions cs on cs.id = b.class_session_id
       where r.package_id = pk.id and r.revoked_at is null and r.source = 'closure' and b.holiday_closed) x
     group by 1) q;

  for c in
    select d::date as dd, cs.id as sid
      from generate_series(greatest(p_from, public.bkk_today()), p_to, interval '1 day') d
      join public.class_schedules cs on cs.id = any (p_schedules) and cs.weekday = extract(dow from d)
      left join public.class_sessions se on se.id = public._session_of(cs.id, d::date)
     where exists (select 1 from public.holidays h where h.holiday_date = d::date
                     and (h.branch_id is null or h.branch_id = cs.branch_id))
       -- คลาสที่ปิดด้วยเหตุอื่นหรือเปลี่ยนเป็นประเภทนอกแพ็ก ไม่ใช่คลาสที่เสียเพราะวันหยุด
       and (se.id is null or (se.cancelled and se.cancel_reason = 'holiday'
                              and not (se.is_override and not (se.class_type = any (pk.class_types)))))
       and not exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = se.id
                         and (b.status <> 'cancelled' or b.left_at is not null))
       and not exists (select 1 from public.bookings b join public.class_sessions s2 on s2.id = b.class_session_id
                        where b.student_id = pk.student_id and b.status <> 'cancelled' and s2.class_date = d::date
                          and not s2.cancelled and s2.starts_at < coalesce(se.ends_at, cs.ends_at)
                          and coalesce(se.starts_at, cs.starts_at) < s2.ends_at
                          and not (b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
                                   and p_replace_from is not null and s2.class_date >= p_replace_from))
       and not exists (select 1 from public.makeup_rights r
                         join public.bookings x on x.id = r.booking_id
                         join public.class_sessions xs on xs.id = x.class_session_id
                        where r.student_id = pk.student_id and r.revoked_at is null and r.source = 'closure'
                          and xs.class_date = d::date)
     order by d, coalesce(se.starts_at, cs.starts_at)
  loop
    exit when jsonb_array_length(v_slots) >= p_max;
    if c.dd = v_last_date then continue; end if;
    w := to_char(date_trunc('week', c.dd::timestamp), 'YYYY-MM-DD');
    if coalesce((v_weeks ->> w)::int, 0) >= pk.weekly_limit then continue; end if;
    v_weeks := v_weeks || jsonb_build_object(w, coalesce((v_weeks ->> w)::int, 0) + 1);
    v_last_date := c.dd;
    v_slots := v_slots || jsonb_build_object('date', c.dd, 'schedule_id', c.sid);
  end loop;
  return v_slots;
end $$;

create function public._grant_regular_rights(p_package uuid, p_slots jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  r jsonb;
  v_sid uuid;
  v_date date;
  v_session uuid;
  v_booking uuid;
begin
  select * into pk from public.student_packages where id = p_package;
  for r in select * from jsonb_array_elements(p_slots) loop
    v_sid := (r ->> 'schedule_id')::uuid;
    v_date := (r ->> 'date')::date;
    v_session := public._session_of(v_sid, v_date);
    -- _make_sessions ข้ามวันหยุด จึงสร้างคลาสที่ปิดไว้เอง · เอาวันหยุดออกแล้วคลาสกลับมาเปิด
    if v_session is null then
      insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, capacity, class_type,
                                         age_min, age_max, cancelled, cancel_reason)
      select branch_id, id, v_date, starts_at, ends_at, capacity, class_type, age_min, age_max, true, 'holiday'
        from public.class_schedules where id = v_sid
      on conflict (branch_id, class_date, starts_at) do nothing
      returning id into v_session;
      -- อีกคำขอสร้างคลาสเดียวกันไปก่อน
      v_session := coalesce(v_session, public._session_of(v_sid, v_date));
    end if;
    insert into public.bookings as b (branch_id, student_id, student_package_id, class_session_id, status, holiday_closed, created_by)
      values (pk.branch_id, pk.student_id, pk.id, v_session, 'cancelled', true, auth.uid())
    on conflict (student_id, class_session_id) do update
      set student_package_id = excluded.student_package_id, status = 'cancelled', holiday_closed = true,
          forfeited = false, is_makeup = false, makeup_for_booking_id = null, created_by = excluded.created_by, created_at = now()
    returning b.id into v_booking;
    insert into public.makeup_rights (branch_id, student_id, package_id, booking_id, source)
      values (pk.branch_id, pk.student_id, pk.id, v_booking, 'closure');
  end loop;
end $$;

revoke execute on function public._regular_holiday_slots(uuid, uuid[], date, date, jsonb, date, int),
  public._grant_regular_rights(uuid, jsonb) from public, anon, authenticated;

create or replace function public.choose_regular_classes(p_package uuid, p_schedules uuid[], p_first date, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_staff boolean;
  v_parent boolean;
  v_opts jsonb;
  v_birth date;
  v_left int;
  v_plan jsonb;
  v_count int;
  v_last date;
  v_booked int := 0;
  v_slots jsonb;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null then raise exception 'FORBIDDEN'; end if;
  v_staff := public.is_staff() and public.has_branch(pk.branch_id);
  v_parent := not v_staff and public.owns_student(pk.student_id);
  if not (v_staff or v_parent) then raise exception 'FORBIDDEN'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < public.bkk_today())
     or (pk.starts_on is null and pk.must_start_by < public.bkk_today()) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if public._package_mode(pk) <> 'weekly' then raise exception 'NOT_WEEKLY'; end if;
  if pk.regular_schedules is not null
     or exists (select 1 from public.bookings where student_package_id = pk.id and status <> 'cancelled') then
    raise exception 'ALREADY_CHOSEN';
  end if;

  v_opts := public.regular_class_options(pk.id);
  select birth_date into v_birth from public.students where id = pk.student_id;
  perform public._check_regular_schedules(pk, p_schedules, v_parent,
                                          public._age_on(v_birth, coalesce(p_first, public.bkk_today())));
  if p_first is null or (v_opts ->> 'queued')::boolean
     or p_first < (v_opts ->> 'first_from')::date or p_first > (v_opts ->> 'first_to')::date
     or not exists (select 1 from public.class_schedules cs where cs.id = any (p_schedules) and cs.weekday = extract(dow from p_first)) then
    raise exception 'FIRST_DATE';
  end if;

  v_left := public._package_left(pk.id);
  select coalesce(jsonb_agg(jsonb_build_object('date', p.class_date, 'schedule_id', p.schedule_id, 'starts_at', p.starts_at,
                                               'ends_at', p.ends_at, 'session_id', p.session_id, 'booked_count', p.booked_count,
                                               'capacity', p.capacity) order by p.class_date, p.starts_at), '[]'::jsonb),
         count(*), min(p.class_date)
    into v_plan, v_count, v_last
    from public._regular_plan(pk.id, p_schedules, p_first, v_left, null, null) p;
  -- นับวันหยุดตั้งแต่คลาสแรกที่จองได้จริง (v_last ตอนนี้ยังเป็นวันแรก) ถึงวันสุดท้ายของแพ็ก
  v_slots := public._regular_holiday_slots(pk.id, p_schedules, v_last,
    coalesce(pk.expires_on, v_last + pk.duration_days - 1), v_plan, null, v_left - v_count);
  v_last := v_last + pk.duration_days - 1;   -- วันสุดท้ายของแพ็ก นับจากวันเรียนแรก
  if exists (select 1 from jsonb_array_elements(v_plan) e where public.package_blocked_by(pk.id, (e ->> 'date')::date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  if p_commit and v_count > 0 then
    v_booked := public._book_plan(pk.id, v_plan);
    update public.student_packages set regular_schedules = p_schedules, regular_set_by = auth.uid(), regular_set_at = now()
     where id = pk.id;
    perform public._grant_regular_rights(pk.id, v_slots);
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (pk.branch_id, auth.uid(), 'choose_regular', 'student_packages', pk.id,
              jsonb_build_object('schedules', to_jsonb(p_schedules), 'first', p_first, 'booked', v_booked,
                                 'rights', jsonb_array_length(v_slots)));
  end if;
  return jsonb_build_object('dates', v_plan, 'last_day', v_last, 'short_by', v_left - v_count, 'booked', v_booked,
                            'rights', jsonb_array_length(v_slots));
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
  v_slots jsonb;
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

  -- ไม่มีคลาสใหม่เลย = ไม่ให้สิทธิ์ · แพ็กที่ยังไม่มีวันแรก นับจากคลาสแรกที่จองได้
  v_slots := public._regular_holiday_slots(pk.id, p_schedules,
    case when v_first_kept is null then v_first_new else p_from end,
    coalesce(pk.expires_on, least(v_first_kept, v_first_new) + pk.duration_days - 1),
    v_plan, p_from, case when v_count > 0 then v_left - v_count else 0 end);

  if p_commit then
    update public.bookings b set status = 'cancelled'
      from public.class_sessions cs
     where cs.id = b.class_session_id and b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
       and cs.class_date >= p_from;
    if v_count > 0 then v_booked := public._book_plan(pk.id, v_plan); end if;
    perform public._grant_regular_rights(pk.id, v_slots);
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (pk.branch_id, auth.uid(), 'change_regular', 'student_packages', pk.id,
              jsonb_build_object('old', to_jsonb(pk.regular_schedules), 'new', to_jsonb(p_schedules), 'from', p_from,
                                 'cancelled', v_cancel, 'booked', v_booked,
                                 'rights', jsonb_array_length(v_slots)));
    update public.student_packages set regular_schedules = p_schedules, regular_set_by = auth.uid(), regular_set_at = now()
     where id = pk.id;
  end if;
  return jsonb_build_object('cancelled', v_cancel, 'dates', v_plan,
                            'last_day', coalesce(pk.expires_on, least(v_first_kept, v_first_new) + pk.duration_days - 1),
                            'short_by', v_left - v_count, 'booked', v_booked,
                            'rights', jsonb_array_length(v_slots));
end $$;
