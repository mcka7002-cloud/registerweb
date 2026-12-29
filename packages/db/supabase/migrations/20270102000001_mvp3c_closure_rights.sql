-- MVP3c รอบ 3: วันหยุดให้สิทธิ์ชดเชย · สัญญางาน docs/mvp3c/contracts.md · ทดสอบใน tests/mvp3c_closure_test.sql
--   เด็กที่จองไว้ได้ 1 สิทธิ์ต่อวัน ไม่กินโควตาลา · แพ็กไม่จำกัดครั้งและคลาสทดลองไม่ได้
--   คลาสชดเชยที่โดนวันหยุดได้สิทธิ์เดิมคืน และยืดเขตถึง 14 วันหลังแพ็กหมดเป็นอย่างน้อย
--   เอาวันหยุดออก: สิทธิ์ที่ยังไม่ใช้ถูกยกเลิกและคืนการจอง · ที่เลือกคลาสชดเชยแล้วคงไว้ ไม่คืนคลาสเดิม

-- คลาสชดเชยของสิทธิ์นี้เคยโดนวันหยุด: คิดเขตแบบวันหยุด · เก็บเป็นธง ไม่เก็บวันที่ เพราะวันหมดแพ็กยังเลื่อนได้ก่อนเรียนครั้งแรก
alter table public.makeup_rights add column makeup_closed boolean not null default false;

create or replace function public._booking_deadline(p_right public.makeup_rights) returns date
language sql stable security definer set search_path = public as $$
  select greatest(public._right_deadline(p_right.package_id, cs.class_date, p_right.source, p_right.booking_id),
                  case when p_right.makeup_closed
                       then public._right_deadline(p_right.package_id, cs.class_date, 'closure', p_right.booking_id) end)
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id where b.id = p_right.booking_id
$$;

-- การจองที่จะได้สิทธิ์ถ้าปิดคลาสเหล่านี้: วันละ 1 ต่อเด็ก (คลาสแรกของวัน)
create function public._holiday_rights(p_sessions uuid[]) returns setof public.bookings
language sql stable security definer set search_path = public as $$
  select distinct on (b.student_id, s.class_date) b.*
    from public.bookings b
    join public.class_sessions s on s.id = b.class_session_id
    join public.student_packages p on p.id = b.student_package_id
   where s.id = any (p_sessions) and b.status = 'booked' and not b.is_makeup
     and p.sessions_total is not null and p.status <> 'void'
     and not exists (select 1 from public.makeup_rights r
                       join public.bookings x on x.id = r.booking_id
                       join public.class_sessions xs on xs.id = x.class_session_id
                      where r.student_id = b.student_id and r.revoked_at is null
                        and (x.id = b.id or (r.source = 'closure' and xs.class_date = s.class_date)))
   order by b.student_id, s.class_date, s.starts_at, b.id
$$;

create or replace function public.preview_holidays(p_dates date[], p_branch uuid) returns jsonb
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
    'rights', (select count(*) from public._holiday_rights(v_ids)),
    'trials', public._holiday_trials(v_ids));
end $$;

create or replace function public.add_holidays(p_dates date[], p_branch uuid, p_name text) returns jsonb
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
  v_rights uuid[];
  v_freed uuid[];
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

  -- สิทธิ์ชดเชยต้องสร้างก่อนยกเลิกการจอง · คลาสชดเชยที่จะโดนปิดได้สิทธิ์เดิมคืนจาก trigger free_makeup
  with granted as (
    insert into public.makeup_rights (branch_id, student_id, package_id, booking_id, source)
    select p.branch_id, h.student_id, h.student_package_id, h.id, 'closure'
      from public._holiday_rights(v_ids) h join public.student_packages p on p.id = h.student_package_id
    returning booking_id)
  select coalesce(array_agg(booking_id), '{}') into v_rights from granted;
  -- การจองคลาสชดเชยที่จะโดนปิด (สิทธิ์ของมันจะกลับมา)
  v_freed := array(select m.id from public.makeup_rights r join public.bookings m on m.id = r.makeup_booking_id
                    where m.class_session_id = any (v_ids) and m.status = 'booked' and r.revoked_at is null);

  -- หนึ่งรายการต่อบัญชีต่อเด็ก รวมทุกวันที่โดน · class_date = วันสุดท้าย รายการจึงอยู่จนผ่านวันนั้น
  insert into public.class_notices (account_id, student_id, kind, class_date, data)
  select sa.account_id, b.student_id, 'holiday', max(s.class_date),
         jsonb_build_object('dates', jsonb_agg(distinct s.class_date), 'count', count(*), 'name', v_name,
                            -- รวมคลาสชดเชยที่โดนปิด เพราะผู้ปกครองต้องเลือกใหม่เหมือนกัน
                            'rights', count(*) filter (where b.id = any (v_rights) or b.id = any (v_freed)))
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
  -- โรงเรียนเป็นฝ่ายหยุด: สิทธิ์ที่ได้คืนต้องมีเวลาเลือกใหม่
  update public.makeup_rights set makeup_closed = true
   where booking_id in (select makeup_for_booking_id from public.bookings where id = any (v_freed)) and revoked_at is null;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'add_holiday', 'holidays', null,
            jsonb_build_object('dates', v_dates, 'name', v_name, 'classes', cardinality(v_ids), 'bookings', v_bookings, 'rights', cardinality(v_rights)));
  return jsonb_build_object('added', v_added, 'classes', cardinality(v_ids), 'bookings', v_bookings, 'notified', v_notified,
                            'rights', cardinality(v_rights),
                            'trials', v_trials, 'no_account', v_missing);
end $$;

create or replace function public.remove_holiday(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  h public.holidays%rowtype;
  v_ids uuid[];
  b record;
  v_restored int := 0;
  v_failed jsonb := '[]'::jsonb;
  v_ok boolean;
  v_right uuid;
  v_closure public.makeup_rights%rowtype;
  v_used boolean;
  v_kept jsonb := '[]'::jsonb;
  v_right_left jsonb := '[]'::jsonb;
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
    select * into v_closure from public.makeup_rights r
     where r.booking_id = b.id and r.source = 'closure' and r.revoked_at is null for update;
    v_used := v_closure.makeup_booking_id is not null;
    if not v_used and exists (select 1 from public.bookings x where x.id = b.id and x.status = 'cancelled')
       -- ที่นั่งยังพอ
       and exists (select 1 from public.class_sessions s where s.id = b.class_session_id
                    and (s.capacity is null or s.capacity > (select count(*) from public.bookings o
                                                              where o.class_session_id = s.id and o.status <> 'cancelled'))) then
      begin
        -- ยกเลิกสิทธิ์ก่อนจอง ไม่งั้นสิทธิ์ยังกันครั้งอยู่ · จองไม่ผ่าน = ย้อนกลับทั้งก้อน สิทธิ์ยังอยู่
        update public.makeup_rights set revoked_at = now() where id = v_closure.id;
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
    -- มีสิทธิ์อยู่ (ใช้แล้วหรือยังไม่ได้ใช้): การจองเดิมปิดต่อ จองกลับไม่ได้ (เหมือนลา) ไม่งั้นได้ทั้งคลาสและสิทธิ์
    if v_closure.id is not null and not v_ok then
      update public.bookings set left_at = now() where id = b.id;
      if v_used then v_kept := v_kept || to_jsonb(b.name); else v_right_left := v_right_left || to_jsonb(b.name); end if;
    else
      update public.bookings set holiday_closed = false where id = b.id;
      if v_ok then v_restored := v_restored + 1; else v_failed := v_failed || to_jsonb(b.name); end if;
    end if;
    insert into public.class_notices (account_id, student_id, kind, class_date, data)
    select sa.account_id, b.student_id, 'holiday_removed', h.holiday_date,
           jsonb_build_object('restored', v_ok, 'right', case when v_closure.id is null or v_ok then null
                                                               when v_used then 'used' else 'open' end)
      from public.student_accounts sa where sa.student_id = b.student_id;
  end loop;

  -- วันที่ไม่เคยมีคลาสเพราะเป็นวันหยุดอยู่ก่อน สร้างให้
  if h.holiday_date between public.bkk_today() and public._horizon(public.bkk_today()) then
    perform public._make_sessions(h.branch_id, null, h.holiday_date, h.holiday_date);
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (h.branch_id, auth.uid(), 'remove_holiday', 'holidays', h.id,
            jsonb_build_object('date', h.holiday_date, 'classes', cardinality(v_ids), 'restored', v_restored));
  return jsonb_build_object('classes', cardinality(v_ids), 'restored', v_restored, 'not_restored', v_failed,
                            'kept', v_kept, 'right_left', v_right_left);
end $$;

revoke execute on function public._holiday_rights(uuid[]) from public, anon, authenticated;
