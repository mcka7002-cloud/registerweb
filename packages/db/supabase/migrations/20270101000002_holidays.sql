-- #95 (ส่วนวันหยุด): แอดมินลงวันหยุดหลายวันครั้งเดียว คลาสและการจองวันนั้นถูกยกเลิก ครั้งคืนเข้าแพ็ก
-- วันหยุดยังไม่ให้สิทธิ์ชดเชย (MVP3c รอบถัดไป) · คลาสชดเชยที่ถูกปิดได้สิทธิ์เดิมคืน (trigger free_makeup) · สัญญางาน docs/schedule-calendar/contracts.md · ทดสอบใน tests/holidays_test.sql

alter table public.bookings add column holiday_closed boolean not null default false;

-- เขียนผ่านฟังก์ชันเท่านั้น เพราะวันหยุดต้องยกเลิกคลาสและแจ้งผู้ปกครองด้วย (อ่านได้เหมือนเดิม)
drop policy holidays_admin on public.holidays;

-- คลาสที่วันหยุดจะปิด: ยังเปิด ยังไม่เริ่ม
create function public._holiday_sessions(p_dates date[], p_branch uuid) returns setof public.class_sessions
language sql stable security definer set search_path = public as $$
  select * from public.class_sessions
   where class_date = any (p_dates) and (p_branch is null or branch_id = p_branch) and not cancelled
     and class_date + starts_at > now() at time zone 'Asia/Bangkok'
$$;

create function public._holiday_trials(p_sessions uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', concat_ws(' ', r.payload ->> 'first_name', r.payload ->> 'last_name'),
           'date', s.class_date, 'branch', b.name) order by s.class_date, r.payload ->> 'first_name'), '[]'::jsonb)
    from public.registrations r
    join public.class_sessions s on s.id = r.trial_session_id
    join public.branches b on b.id = s.branch_id
   where s.id = any (p_sessions) and r.status = 'trial_booked'
$$;

create function public._check_holiday_dates(p_dates date[]) returns date[]
language plpgsql stable set search_path = public as $$
begin
  if coalesce(cardinality(p_dates), 0) = 0 or cardinality(p_dates) > 366 or array_position(p_dates, null) is not null then
    raise exception 'BAD_INPUT';
  end if;
  if exists (select 1 from unnest(p_dates) d where d < public.bkk_today()) then raise exception 'IN_PAST'; end if;
  return array(select distinct d from unnest(p_dates) d order by d);
end $$;

create function public.preview_holidays(p_dates date[], p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_dates date[]; v_ids uuid[];
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  v_dates := public._check_holiday_dates(p_dates);
  v_ids := array(select id from public._holiday_sessions(v_dates, p_branch));
  return jsonb_build_object(
    'days', cardinality(v_dates),
    'classes', cardinality(v_ids),
    'children', (select count(distinct student_id) from public.bookings where class_session_id = any (v_ids) and status = 'booked'),
    'bookings', (select count(*) from public.bookings where class_session_id = any (v_ids) and status = 'booked'),
    'trials', public._holiday_trials(v_ids));
end $$;

create function public.add_holidays(p_dates date[], p_branch uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_dates date[];
  v_ids uuid[];
  v_name text := nullif(btrim(p_name), '');
  v_added int;
  v_bookings int;
  v_notified int;
  v_trials jsonb;
  v_missing jsonb;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  v_dates := public._check_holiday_dates(p_dates);
  if char_length(v_name) > 100 then raise exception 'BAD_INPUT'; end if;
  insert into public.holidays (branch_id, holiday_date, name)
    select p_branch, d, v_name from unnest(v_dates) d
  on conflict (branch_id, holiday_date) do nothing;
  get diagnostics v_added = row_count;

  v_ids := array(select id from public._holiday_sessions(v_dates, p_branch) for update);
  v_trials := public._holiday_trials(v_ids);
  select coalesce(jsonb_agg(distinct st.first_name || ' ' || st.last_name), '[]'::jsonb) into v_missing
    from public.bookings b join public.students st on st.id = b.student_id
   where b.class_session_id = any (v_ids) and b.status = 'booked'
     and not exists (select 1 from public.student_accounts sa where sa.student_id = st.id);

  -- หนึ่งรายการต่อบัญชีต่อเด็ก รวมทุกวันที่โดน · class_date = วันสุดท้าย รายการจึงอยู่จนผ่านวันนั้น
  insert into public.class_notices (account_id, student_id, kind, class_date, data)
  select sa.account_id, b.student_id, 'holiday', max(s.class_date),
         jsonb_build_object('dates', jsonb_agg(distinct s.class_date), 'count', count(*), 'name', v_name)
    from public.bookings b
    join public.class_sessions s on s.id = b.class_session_id
    join public.student_accounts sa on sa.student_id = b.student_id
   where s.id = any (v_ids) and b.status = 'booked'
   group by sa.account_id, b.student_id;
  get diagnostics v_notified = row_count;
  insert into public.class_notices (account_id, registration_id, kind, class_date, data)
  select r.account_id, r.id, 'holiday', s.class_date,
         jsonb_build_object('dates', jsonb_build_array(s.class_date), 'count', 1, 'name', v_name)
    from public.registrations r join public.class_sessions s on s.id = r.trial_session_id
   where s.id = any (v_ids) and r.status = 'trial_booked' and r.account_id is not null;

  update public.bookings set status = 'cancelled', holiday_closed = true
   where class_session_id = any (v_ids) and status = 'booked';
  get diagnostics v_bookings = row_count;
  update public.class_sessions set cancelled = true, cancel_reason = 'holiday' where id = any (v_ids);

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'add_holiday', 'holidays', null,
            jsonb_build_object('dates', v_dates, 'name', v_name, 'classes', cardinality(v_ids), 'bookings', v_bookings));
  return jsonb_build_object('added', v_added, 'classes', cardinality(v_ids), 'bookings', v_bookings, 'notified', v_notified,
                            'trials', v_trials, 'no_account', v_missing);
end $$;

-- เอาวันหยุดออก: เปิดคลาสที่ไม่มีวันหยุดอื่นครอบ แล้วคืนการจองที่ยังคืนได้ตามกฎจองปกติ
create function public.remove_holiday(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  h public.holidays%rowtype;
  v_ids uuid[];
  b record;
  v_restored int := 0;
  v_failed jsonb := '[]'::jsonb;
  v_ok boolean;
  v_right uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  delete from public.holidays where id = p_id returning * into h;
  if h.id is null then raise exception 'NOT_FOUND'; end if;

  v_ids := array(
    select s.id from public.class_sessions s
     where s.class_date = h.holiday_date and (h.branch_id is null or s.branch_id = h.branch_id)
       and s.cancel_reason = 'holiday' and s.class_date + s.starts_at > now() at time zone 'Asia/Bangkok'
       and not exists (select 1 from public.holidays o where o.holiday_date = s.class_date
                         and (o.branch_id is null or o.branch_id = s.branch_id)));
  update public.class_sessions set cancelled = false, cancel_reason = null where id = any (v_ids);

  for b in select bk.id, bk.student_id, bk.student_package_id, bk.class_session_id, bk.is_makeup, bk.makeup_for_booking_id,
                  st.first_name || ' ' || st.last_name as name
             from public.bookings bk join public.students st on st.id = bk.student_id
            where bk.class_session_id = any (v_ids) and bk.holiday_closed order by bk.created_at, bk.id loop
    v_ok := false;
    if exists (select 1 from public.bookings x where x.id = b.id and x.status = 'cancelled')
       -- ที่นั่งยังพอ
       and exists (select 1 from public.class_sessions s where s.id = b.class_session_id
                    and (s.capacity is null or s.capacity > (select count(*) from public.bookings o
                                                              where o.class_session_id = s.id and o.status <> 'cancelled'))) then
      begin
        if b.is_makeup then
          -- คลาสชดเชยต้องกลับมาใช้สิทธิ์เดิม ไม่ใช่กินครั้งปกติ · สิทธิ์ถูกใช้ที่อื่นไปแล้ว = คืนไม่ได้
          select r.id into v_right from public.makeup_rights r
           where r.booking_id = b.makeup_for_booking_id and r.revoked_at is null;
          perform public.book_makeup(v_right, b.class_session_id);
        else
          perform public._book_sessions(b.student_package_id, array[b.class_session_id]);
        end if;
        v_ok := true;
      exception when raise_exception then
        v_ok := false;
      end;
    end if;
    update public.bookings set holiday_closed = false where id = b.id;
    if v_ok then v_restored := v_restored + 1; else v_failed := v_failed || to_jsonb(b.name); end if;
    insert into public.class_notices (account_id, student_id, kind, class_date, data)
    select sa.account_id, b.student_id, 'holiday_removed', h.holiday_date, jsonb_build_object('restored', v_ok)
      from public.student_accounts sa where sa.student_id = b.student_id;
  end loop;

  -- วันที่ไม่เคยมีคลาสเพราะเป็นวันหยุดอยู่ก่อน สร้างให้
  if h.holiday_date between public.bkk_today() and public._horizon(public.bkk_today()) then
    perform public._make_sessions(h.branch_id, null, h.holiday_date, h.holiday_date);
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (h.branch_id, auth.uid(), 'remove_holiday', 'holidays', h.id,
            jsonb_build_object('date', h.holiday_date, 'classes', cardinality(v_ids), 'restored', v_restored));
  return jsonb_build_object('classes', cardinality(v_ids), 'restored', v_restored, 'not_restored', v_failed);
end $$;

revoke execute on function public._holiday_sessions(date[], uuid), public._holiday_trials(uuid[]), public._check_holiday_dates(date[])
  from public, anon, authenticated;
revoke execute on function public.preview_holidays(date[], uuid), public.add_holidays(date[], uuid, text), public.remove_holiday(uuid)
  from public, anon;
grant execute on function public.preview_holidays(date[], uuid), public.add_holidays(date[], uuid, text), public.remove_holiday(uuid)
  to authenticated;
