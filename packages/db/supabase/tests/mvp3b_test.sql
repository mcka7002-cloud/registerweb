-- ทดสอบ migration 20261207000001_mvp3b (คาบประจำ จองทีละคลาส ประกาศ รายชื่อติดตาม บันทึกการบาดเจ็บ เบอร์โทรผู้ปกครอง)
-- สัญญางาน docs/mvp3b/contracts.md
begin;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;
create function pg_temp.err(q text) returns text language plpgsql as $$
begin
  execute q;
  return 'NO ERROR';
exception when others then
  return sqlerrm;
end $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('test.uid', u, true) $$;
-- จันทร์ของอีก n สัปดาห์ + d วัน
create function pg_temp.wk(n int, d int) returns date language sql stable as $$
  select date_trunc('week', pg_temp.today()::timestamp)::date + 7 * n + d $$;
-- เวลาไทยของวันที่ d เวลา hh:mm
create function pg_temp.at(d date, t time) returns timestamptz language sql immutable as $$ select (d + t) at time zone 'Asia/Bangkok' $$;
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 admin · 2 ผู้จัดการ BKK · 3 ครู BKK · 4 ครู TWO · 5 ผู้ปกครองของ k1 และ k4 · 6 ผู้ปกครองของ k2 · 7 ผู้ปกครองของ k3
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'manager@demo.test', '{"full_name":"ผู้จัดการ"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'branch_manager' where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004');
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002');

-- BKK: เบสิคทุกวัย จ. พ. ศ. 17:00 · จ. 18:15 · เบสิค 4–8 ปี ส. 10:00 · TWO: เบสิค 4–8 พ. 16:00 · วิ่งเช้า อา. 06:30 · นักกีฬา จ.–ส. 19:30
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at, class_type, age_min, age_max) values
  ('c3000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00', 'basic', null, null),
  ('c3000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 3, '17:00', '18:00', 'basic', null, null),
  ('c3000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 5, '17:00', '18:00', 'basic', null, null),
  ('c3000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 1, '18:15', '19:15', 'basic', null, null),
  ('c3000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000001', 6, '10:00', '11:00', 'basic', 4, 8),
  ('c3000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000002', 3, '16:00', '17:00', 'basic', 4, 8),
  ('c3000000-0000-0000-0000-000000000007', 'b0000000-0000-0000-0000-000000000002', 0, '06:30', '07:30', 'run', null, null);
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, class_type)
  select 'b0000000-0000-0000-0000-000000000002', d, '19:30', '21:00', 'athletes' from generate_series(1, 6) d;
\set mon '\'c3000000-0000-0000-0000-000000000001\''
\set wed '\'c3000000-0000-0000-0000-000000000002\''
\set fri '\'c3000000-0000-0000-0000-000000000003\''
\set mon2 '\'c3000000-0000-0000-0000-000000000004\''
\set sat '\'c3000000-0000-0000-0000-000000000005\''

create function pg_temp.tpl(p_name text) returns uuid language sql stable as $$ select id from public.package_templates where name = p_name $$;
-- เด็กอายุ 9 ปี (เกิด 15 มี.ค. 2560 ตาม seed) ยกเว้นระบุวันเกิด
create function pg_temp.kid(p_branch int, p_name text, p_birth date default null) returns uuid language sql as $$
  insert into public.students (branch_id, code, first_name, last_name, birth_date, membership_expires_on)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, upper(p_name), p_name, 'ทดสอบ',
          coalesce(p_birth, pg_temp.today() - interval '9 years 3 months'), pg_temp.today() + 300)
  returning id $$;
create function pg_temp.sell(p_student uuid, p_name text) returns uuid language plpgsql as $$
begin
  perform public.sell_package(p_student, pg_temp.tpl(p_name), false, 'cash');
  return (select id from public.student_packages where student_id = p_student order by created_at desc limit 1);
end $$;
create function pg_temp.ids(p jsonb) returns date[] language sql immutable as $$
  select coalesce(array_agg((e ->> 'date')::date order by (e ->> 'date')::date), '{}') from jsonb_array_elements(p -> 'dates') e $$;
create function pg_temp.booked_dates(p_pkg uuid) returns date[] language sql stable as $$
  select coalesce(array_agg(cs.class_date order by cs.class_date), '{}') from public.bookings b
    join public.class_sessions cs on cs.id = b.class_session_id where b.student_package_id = p_pkg and b.status = 'booked' $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.kid(1, 'k1') as k1 \gset
select pg_temp.kid(2, 'k2') as k2 \gset
select pg_temp.kid(1, 'k3') as k3 \gset
select pg_temp.kid(1, 'k4') as k4 \gset
insert into public.student_accounts (student_id, account_id) values
  (:'k1', 'a0000000-0000-0000-0000-000000000005'), (:'k4', 'a0000000-0000-0000-0000-000000000005'),
  (:'k2', 'a0000000-0000-0000-0000-000000000006'), (:'k3', 'a0000000-0000-0000-0000-000000000007');

-- ============================================================
-- สิทธิ์เรียกฟังก์ชัน
-- ============================================================
select pg_temp.check((select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public.regular_class_options(uuid)', 'public.choose_regular_classes(uuid,uuid[],date,boolean)',
    'public.change_regular_classes(uuid,uuid[],date,boolean)', 'public.bookable_sessions(uuid)', 'public.portal_book_session(uuid,uuid)',
    'public.post_notice(uuid,text,date)', 'public.take_down_notice(uuid)', 'public.list_notices()', 'public.follow_up_list(uuid)',
    'public.follow_up_count()', 'public.log_follow_up_call(uuid,public.follow_up_result,text)', 'public.record_injury(uuid,uuid,jsonb)',
    'public.edit_injury(uuid,jsonb)', 'public.student_injuries(uuid,boolean)', 'public.update_my_phones(text[])']) f),
  'RPC ใหม่ grant ให้ authenticated เท่านั้น');
select pg_temp.check((select bool_and(not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public._book_sessions(uuid,uuid[])', 'public._generate_sessions(uuid,date,date)', 'public._ensure_sessions(uuid,date,date)',
    'public._regular_plan(uuid,uuid[],date,integer,date,date)', 'public._book_plan(uuid,jsonb)', 'public._was_regular(uuid,uuid,uuid)',
    'public._injury_fields(jsonb,timestamp with time zone)', 'public._package_first_day(uuid)', 'public._package_last_day(uuid)']) f),
  'ฟังก์ชันภายในเรียกจาก API ไม่ได้');

-- ============================================================
-- งานทุกคืนสร้างคลาส 4 สัปดาห์ (รันซ้ำไม่ซ้ำ)
-- ============================================================
select public.nightly_job();
select count(*) as n1 from public.class_sessions \gset
select public.nightly_job();
select pg_temp.check((select count(*) from public.class_sessions) = :n1 and :n1 > 0
  and not exists (select 1 from public.class_sessions where class_date > pg_temp.today() + 27)
  and exists (select 1 from public.class_sessions where class_type = 'run'), 'งานทุกคืนสร้างคลาส 28 วันข้างหน้าของทุกสาขา รันซ้ำไม่ซ้ำ');

-- ============================================================
-- คาบประจำ: ผู้ปกครองเลือก (ข้อ 7, 8, 10, 57, 73, 86)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as pa \gset
select pg_temp.sell(:'k3', '8 ครั้ง / 30 วัน') as pb \gset
select pg_temp.sell(:'k4', 'ไม่จำกัด / 90 วัน') as pbuf \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.sell(:'k2', 'วิ่งเช้า 5 ครั้ง / 30 วัน') as prun \gset
select pg_temp.sell(:'k2', 'นักกีฬา ไม่จำกัด / 30 วัน') as path \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check((select jsonb_array_length(public.regular_class_options(:'pa') -> 'schedules')) = 5
  and (select (s ->> 'age_fits')::boolean = false from jsonb_array_elements(public.regular_class_options(:'pa') -> 'schedules') s
        where s ->> 'id' = :sat), 'ครูเห็นทุกคาบของประเภทนั้น คาบที่อายุไม่ตรงมีเครื่องหมาย');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select public.regular_class_options(:'pa') as opts \gset
select pg_temp.check((:'opts'::jsonb ->> 'days_to_pick')::int = 2 and (:'opts'::jsonb ->> 'age')::int = 9
  and not (:'opts'::jsonb ->> 'queued')::boolean and (:'opts'::jsonb ->> 'first_from')::date = pg_temp.today()
  and (:'opts'::jsonb ->> 'first_to')::date = pg_temp.today() + 27
  and jsonb_array_length(:'opts'::jsonb -> 'schedules') = 4
  and (:'opts'::jsonb -> 'schedules' -> 0 ->> 'weekday')::int = 1, 'ผู้ปกครองเห็นเฉพาะคาบที่อายุตรง (ข้อ 57) เลือก 2 วัน เรียงจากวันจันทร์');
select pg_temp.check(pg_temp.err(format('select public.regular_class_options(%L)', :'pb')) = 'FORBIDDEN'
  and pg_temp.err(format('select public.regular_class_options(%L)', :'prun')) = 'FORBIDDEN', 'ผู้ปกครองดูแพ็กของเด็กคนอื่นไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.choose_regular_classes(%L, array[%L]::uuid[], %L, false)', :'pa', :mon, pg_temp.wk(1, 0))) = 'WRONG_DAY_COUNT'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'pa', :mon, :mon2, pg_temp.wk(1, 0))) = 'SAME_WEEKDAY'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'pa', :mon, :sat, pg_temp.wk(1, 0))) = 'AGE_MISMATCH'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'pa', :mon, :wed, pg_temp.wk(1, 1))) = 'FIRST_DATE'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'pa', :mon, :wed, pg_temp.today() + 35)) = 'FIRST_DATE'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, gen_random_uuid()]::uuid[], %L, false)', :'pa', :mon, pg_temp.wk(1, 0))) = 'SCHEDULE_UNAVAILABLE',
  'เลือกวันผิด: ไม่ครบ 2 วัน · วันซ้ำ · อายุไม่ตรง · วันแรกไม่ตรงวันที่เลือกหรือเกิน 4 สัปดาห์ · คาบไม่มี');
select pg_temp.check(pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'prun', :mon, :wed, pg_temp.wk(1, 0))) = 'FORBIDDEN',
  'ผู้ปกครองเลือกวันให้เด็กคนอื่นไม่ได้');
select public.choose_regular_classes(:'pa', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), false) as prev \gset
select pg_temp.check(pg_temp.ids(:'prev') = array[pg_temp.wk(1, 0), pg_temp.wk(1, 2), pg_temp.wk(2, 0), pg_temp.wk(2, 2),
                                                   pg_temp.wk(3, 0), pg_temp.wk(3, 2), pg_temp.wk(4, 0), pg_temp.wk(4, 2)]
  and (:'prev'::jsonb ->> 'short_by')::int = 0 and (:'prev'::jsonb ->> 'last_day')::date = pg_temp.wk(1, 0) + 29
  and (:'prev'::jsonb ->> 'booked')::int = 0
  and not exists (select 1 from public.bookings where student_package_id = :'pa'),
  'ดูก่อนยืนยัน: 8 วัน จันทร์และพุธ 4 สัปดาห์ วันหมดอายุนับจากวันแรก ยังไม่จองจริง');
reset role;
-- วันหยุด 2 วันในช่วงนั้น: ข้ามไป จองได้ 7 ครั้ง เหลือ 1 ให้ครูลง
insert into public.holidays (branch_id, holiday_date, name) values
  ('b0000000-0000-0000-0000-000000000001', pg_temp.wk(2, 2), 'หยุด 1'), (null, pg_temp.wk(3, 0), 'หยุด 2');
delete from public.class_sessions where class_date in (pg_temp.wk(2, 2), pg_temp.wk(3, 0));
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select public.choose_regular_classes(:'pa', array[:wed, :mon]::uuid[], pg_temp.wk(1, 0), true) as res \gset
select pg_temp.check((:'res'::jsonb ->> 'booked')::int = 7 and (:'res'::jsonb ->> 'short_by')::int = 1
  and pg_temp.booked_dates(:'pa') = array[pg_temp.wk(1, 0), pg_temp.wk(1, 2), pg_temp.wk(2, 0), pg_temp.wk(3, 2),
                                          pg_temp.wk(4, 0), pg_temp.wk(4, 2), pg_temp.wk(5, 0)]
  and (select regular_set_by = 'a0000000-0000-0000-0000-000000000005' and regular_schedules @> array[:mon, :wed]::uuid[]
         from public.student_packages where id = :'pa')
  and (select bool_and(created_by = 'a0000000-0000-0000-0000-000000000005') from public.bookings where student_package_id = :'pa'),
  'ยืนยัน: ข้ามวันหยุด จองถึงวันสุดท้ายของแพ็ก (สร้างคลาสที่เลยช่วงให้เอง) บันทึกว่าใครเลือก');
select pg_temp.check(pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, true)', :'pa', :mon, :fri, pg_temp.wk(1, 0))) = 'ALREADY_CHOSEN',
  'เลือกครั้งที่สองไม่ได้ ต้องให้ครูเปลี่ยน (ข้อ 34)');
select pg_temp.check(pg_temp.err(format('select public.book_sessions(%L, array[%L]::uuid[])', :'pa',
  (select id from public.class_sessions where schedule_id = :fri limit 1))) = 'FORBIDDEN', 'ผู้ปกครองเรียก book_sessions ตรงไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.change_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'pa', :wed, :fri, pg_temp.wk(3, 0))) = 'FORBIDDEN',
  'ผู้ปกครองเปลี่ยนคาบประจำเองไม่ได้');
reset role;
delete from public.holidays;

-- คลาสเต็มยังลงได้ (ข้อ 10) · ครูเลือกให้ข้ามช่วงอายุได้ (ข้อ 74)
update public.class_schedules set capacity = 1 where id = :fri;
update public.class_sessions set capacity = 1 where schedule_id = :fri;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select public.portal_book_session(:'pbuf', (select id from public.class_sessions where schedule_id = :fri and class_date = pg_temp.wk(1, 4)));
reset role;
-- คลาสชดเชยของ pa วันศุกร์สัปดาห์ที่ 4 (ไม่ถูกย้ายตอนเปลี่ยนคาบ)
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by, is_makeup)
  select 'b0000000-0000-0000-0000-000000000001', :'k1', :'pa', id, 'a0000000-0000-0000-0000-000000000003', true
    from public.class_sessions where schedule_id = :fri and class_date = pg_temp.wk(4, 4);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.choose_regular_classes(:'pb', array[:fri, :sat]::uuid[], pg_temp.wk(1, 4), false) as prevb \gset
select pg_temp.check((select (e ->> 'booked_count')::int = 1 and (e ->> 'capacity')::int = 1 from jsonb_array_elements(:'prevb'::jsonb -> 'dates') e
                       where (e ->> 'date')::date = pg_temp.wk(1, 4)), 'ดูก่อนยืนยันบอกว่าคลาสเต็มแล้วกี่คน');
select (public.choose_regular_classes(:'pb', array[:fri, :sat]::uuid[], pg_temp.wk(1, 4), true) ->> 'booked')::int as pbn \gset
select pg_temp.check(:pbn = 8
  and (select count(*) from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
        where cs.schedule_id = :fri and cs.class_date = pg_temp.wk(1, 4) and b.status = 'booked') = 2,
  'ครูเลือกคาบ 4–8 ปีให้เด็ก 9 ขวบได้ และลงคลาสที่เต็มแล้วได้');
reset role;

-- คาบเดิมของเด็กขึ้นให้ผู้ปกครองเลือกแม้อายุไม่ตรง (ข้อ 86) · แพ็กต่อที่ต้องรอแพ็กเดิม (ข้อ 135)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k3', '4 ครั้ง / 30 วัน') as pb2 \gset
-- k4 มีบุฟเฟต์ 90 วันที่จองไว้แล้ว: แพ็กเบสิคใหม่ต้องรอ
select pg_temp.sell(:'k4', '4 ครั้ง / 30 วัน') as pq \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check((select (s ->> 'was_regular')::boolean and not (s ->> 'age_fits')::boolean
                        from jsonb_array_elements(public.regular_class_options(:'pb2') -> 'schedules') s where s ->> 'id' = :sat),
  'แพ็กต่อ: คาบเดิมที่อายุไม่ตรงยังเลือกได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((public.regular_class_options(:'pq') ->> 'queued')::boolean and public.regular_class_options(:'pq') -> 'first_from' = 'null'::jsonb
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L]::uuid[], %L, false)', :'pq', :mon, pg_temp.wk(1, 0))) = 'FIRST_DATE',
  'แพ็กเดิมประเภทเดียวกันยังใช้อยู่: แพ็กใหม่รอ เลือกวันยังไม่ได้');
reset role;

-- ============================================================
-- ครูเปลี่ยนคาบประจำ (ข้อ 129, B-014)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.booked_dates(:'pa') as before_change \gset
select public.change_regular_classes(:'pa', array[:wed, :fri]::uuid[], pg_temp.wk(3, 0), false) as chp \gset
select pg_temp.check(pg_temp.booked_dates(:'pa')::text = :'before_change' and (:'chp'::jsonb ->> 'cancelled')::int = 4,
  'ดูก่อนเปลี่ยนไม่แตะการจอง และบอกว่าจะย้ายกี่ครั้ง');
select pg_temp.check(pg_temp.err(format('select public.change_regular_classes(%L, array[%L, %L]::uuid[], %L, true)', :'pa', :wed, :fri, pg_temp.wk(9, 0))) = 'FROM_DATE'
  and pg_temp.err(format('select public.change_regular_classes(%L, array[%L, %L]::uuid[], %L, true)', :'pa', :wed, :fri, pg_temp.today() - 1)) = 'FROM_DATE'
  and pg_temp.err(format('select public.change_regular_classes(%L, array[%L]::uuid[], %L, true)', :'pa', :wed, pg_temp.wk(3, 0))) = 'WRONG_DAY_COUNT'
  and pg_temp.err(format('select public.change_regular_classes(%L, array[%L, %L]::uuid[], %L, true)', :'prun', :wed, :fri, pg_temp.wk(3, 0))) = 'FORBIDDEN',
  'เปลี่ยนผิด: วันเริ่มเลยแพ็กหรือย้อนหลัง · ไม่ครบ 2 วัน · ครูอีกสาขา');
select public.change_regular_classes(:'pa', array[:wed, :fri]::uuid[], pg_temp.wk(3, 0), true) as ch \gset
select pg_temp.check((:'ch'::jsonb ->> 'cancelled')::int = 4 and (:'ch'::jsonb ->> 'booked')::int = 3
  and (:'ch'::jsonb ->> 'short_by')::int = 1
  and pg_temp.booked_dates(:'pa') = array[pg_temp.wk(1, 0), pg_temp.wk(1, 2), pg_temp.wk(2, 0),
                                          pg_temp.wk(3, 2), pg_temp.wk(3, 4), pg_temp.wk(4, 2), pg_temp.wk(4, 4)]
  and (select is_makeup from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
        where b.student_package_id = :'pa' and cs.class_date = pg_temp.wk(4, 4))
  and (select regular_schedules @> array[:wed, :fri]::uuid[] and regular_set_by = 'a0000000-0000-0000-0000-000000000003'
         from public.student_packages where id = :'pa'),
  'ย้ายตั้งแต่สัปดาห์ที่ 3 เป็นพุธ ศุกร์ · คลาสก่อนหน้าและคลาสชดเชยอยู่เหมือนเดิม');
reset role;
select pg_temp.check((select data -> 'old' @> to_jsonb(array[:mon]::uuid[]) and (data ->> 'cancelled')::int = 4 from public.audit_logs
                       where action = 'change_regular' and entity_id = :'pa'), 'ประวัติบอกคาบเดิม คาบใหม่ และจำนวนที่ย้าย');

-- ============================================================
-- จองทีละคลาส: วิ่งเช้าและบุฟเฟต์ (ข้อ 61, 88, 141)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
set local role authenticated;
select public.bookable_sessions(:'prun') as br \gset
select pg_temp.check((:'br'::jsonb ->> 'left')::int = 5 and (:'br'::jsonb ->> 'booked')::int = 0 and :'br'::jsonb -> 'last_day' = 'null'::jsonb
  and jsonb_array_length(:'br'::jsonb -> 'sessions') between 3 and 4
  and (select bool_and(e ->> 'class_type' = 'run') from jsonb_array_elements(:'br'::jsonb -> 'sessions') e),
  'วิ่งเช้า: เห็นคลาสวิ่งใน 4 สัปดาห์ เหลือ 5 ครั้ง');
select (:'br'::jsonb -> 'sessions' -> 0 ->> 'id') as run1, (:'br'::jsonb -> 'sessions' -> 0 ->> 'class_date') as run1d \gset
select (public.portal_book_session(:'prun', :'run1') ->> 'booked')::int as rb \gset
select pg_temp.check(:rb = 1
  and (public.bookable_sessions(:'prun') ->> 'left')::int = 4
  and (public.bookable_sessions(:'prun') ->> 'last_day')::date = :'run1d'::date + 29
  and (public.bookable_sessions(:'prun') -> 'sessions' -> 0 ->> 'mine')::boolean,
  'จองวิ่งครั้งแรก: เหลือ 4 ครั้ง วันสุดท้าย = 30 วันนับจากวิ่งครั้งแรก');
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'prun', :'run1')) = 'DUPLICATE'
  and pg_temp.err(format('select public.choose_regular_classes(%L, array[%L]::uuid[], %L, false)', :'prun', :mon, pg_temp.wk(1, 0))) = 'NOT_WEEKLY'
  and pg_temp.err(format('select public.regular_class_options(%L)', :'prun')) = 'NOT_WEEKLY',
  'จองซ้ำไม่ได้ · แพ็กวิ่งไม่มีคาบประจำ');
select array_agg(id order by class_date) as ath from public.class_sessions
 where class_type = 'athletes' and class_date between pg_temp.wk(1, 0) and pg_temp.wk(1, 5) \gset
select pg_temp.check((select count(*) from unnest((:'ath'::uuid[])[1:5]) x where (public.portal_book_session(:'path', x) ->> 'booked')::int = 1) = 5,
  'นักกีฬาบุฟเฟต์จองเองได้ 5 คลาสในสัปดาห์') ;
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'path', (:'ath'::uuid[])[6])) = 'WEEKLY_LIMIT',
  'คลาสที่ 6 ของสัปดาห์ไม่ได้ (ข้อ 61)');
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'pbuf',
    (select id from public.class_sessions where schedule_id = :sat and class_date > pg_temp.today() order by class_date limit 1))) = 'AGE_MISMATCH'
  and not exists (select 1 from jsonb_array_elements(public.bookable_sessions(:'pbuf') -> 'sessions') e where e ->> 'class_type' = 'basic' and e ->> 'age_max' = '8')
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'pa', :'run1')) = 'NOT_SINGLE'
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'prun', :'run1')) = 'FORBIDDEN',
  'บุฟเฟต์เบสิค: คลาสที่อายุไม่ตรงไม่ขึ้นและจองไม่ได้ · แพ็กรายครั้งจองทีละคลาสไม่ได้ · แพ็กของเด็กคนอื่นไม่ได้');
select pg_temp.check((select count(*) from unnest(array(select id from public.class_sessions
                        where branch_id = 'b0000000-0000-0000-0000-000000000001' and class_type = 'basic' and age_max is null
                          and class_date = pg_temp.wk(1, 0))) x where (public.portal_book_session(:'pbuf', x) ->> 'booked')::int = 1) = 2,
  'บุฟเฟต์เรียน 2 คลาสในวันเดียวได้');
reset role;

-- ============================================================
-- ประกาศถึงผู้ปกครอง (ข้อ 124, 145)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
select (public.post_notice('b0000000-0000-0000-0000-000000000001', '  ที่จอดรถปิดซ่อม  ', pg_temp.today() + 5) ->> 'id') as n_bkk \gset
select pg_temp.check(pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000002', 'x', pg_temp.today())) = 'FORBIDDEN'
  and pg_temp.err(format('select public.post_notice(null, %L, %L)', 'x', pg_temp.today())) = 'FORBIDDEN'
  and pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', '   ', pg_temp.today())) = 'BODY_REQUIRED'
  and pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', repeat('ก', 201), pg_temp.today())) = 'BODY_TOO_LONG'
  and pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', 'x', pg_temp.today() + 91)) = 'BAD_DATE'
  and pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', 'x', pg_temp.today() - 1)) = 'BAD_DATE'
  and (select body = 'ที่จอดรถปิดซ่อม' from public.notices where id = :'n_bkk'),
  'ผู้จัดการลงได้เฉพาะสาขาตัวเอง · ข้อความ 1–200 ตัว · หมดอายุภายใน 90 วัน');
select pg_temp.check(pg_temp.err($q$insert into public.notices (branch_id, body, show_until, created_by)
  values ('b0000000-0000-0000-0000-000000000001', 'x', current_date, auth.uid())$q$) like '%row-level security%', 'เขียนตาราง notices ตรงไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(pg_temp.err(format('select public.post_notice(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', 'x', pg_temp.today())) = 'FORBIDDEN',
  'ครูลงประกาศไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select (public.post_notice(null, 'รับชุดที่เคาน์เตอร์', pg_temp.today() + 10) ->> 'id') as n_all \gset
select (public.post_notice('b0000000-0000-0000-0000-000000000002', 'รับสมัครแข่ง', pg_temp.today()) ->> 'id') as n_two \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((select array_agg(id order by created_at) from public.notices) = array[:'n_bkk', :'n_all']::uuid[], 'ผู้ปกครองสาขาหลักเห็นประกาศสาขาหลักและทุกสาขา');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check((select array_agg(id order by created_at) from public.notices) = array[:'n_all', :'n_two']::uuid[], 'ผู้ปกครองสาขาสองไม่เห็นประกาศของสาขาหลัก');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.take_down_notice(%L)', :'n_all')) = 'FORBIDDEN'
  and pg_temp.err(format('select public.take_down_notice(%L)', :'n_two')) = 'FORBIDDEN', 'ผู้จัดการเอาประกาศทุกสาขาหรือสาขาอื่นลงไม่ได้');
select public.take_down_notice(:'n_bkk');
select pg_temp.check(pg_temp.err(format('select public.take_down_notice(%L)', :'n_bkk')) = 'ALREADY_DOWN', 'เอาลงซ้ำไม่ได้');
select pg_temp.check((select status = 'down' and taken_down_by_name = 'ผู้จัดการ' and created_by_name = 'ผู้จัดการ' and not can_take_down
                        from public.list_notices() where id = :'n_bkk')
  and (select created_by_name = 'แอดมิน' and not can_take_down from public.list_notices() where id = :'n_all')
  and not exists (select 1 from public.list_notices() where id = :'n_two'),
  'รายการประกาศ: สถานะ ชื่อคนลงและคนเอาลง (รวมแอดมิน) · ไม่เห็นของสาขาอื่น');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((select array_agg(id) from public.notices) = array[:'n_all']::uuid[], 'เอาลงแล้วผู้ปกครองไม่เห็น');
reset role;
update public.notices set show_until = pg_temp.today() - 1 where id = :'n_all';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.check((select count(*) from public.notices) = 0, 'หมดวันแสดงแล้วผู้ปกครองไม่เห็น');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select status from public.list_notices() where id = :'n_all') = 'ended', 'รายการบอกว่าหมดเวลาแล้ว');
reset role;

-- ============================================================
-- รายชื่อติดตาม (ข้อ 123, 143)
-- ============================================================
-- fa ไม่มา 15 วัน · fb ไม่มา 13 วัน · fc แพ็กหมด 8 วัน · fd แพ็กหมด 6 วัน · fe สาขาสองไม่มา 20 วัน · ff จ่ายแล้วไม่เคยมา 14 วัน
-- fg แพ็กหมด 10 วันแต่มีสลิปรอตรวจ · fh ผู้ใหญ่ไม่มา 30 วัน
select pg_temp.kid(1, 'fa') as fa \gset
select pg_temp.kid(1, 'fb') as fb \gset
select pg_temp.kid(1, 'fc') as fc \gset
select pg_temp.kid(1, 'fd') as fd \gset
select pg_temp.kid(2, 'fe') as fe \gset
select pg_temp.kid(1, 'ff') as ff \gset
select pg_temp.kid(1, 'fg') as fg \gset
select pg_temp.kid(1, 'fh', (pg_temp.today() - interval '30 years')::date) as fh \gset
update public.students set phone = '0899999999' where id = :'fh';
create function pg_temp.pkg(p_student uuid, p_branch int, p_paid int, p_expires int, p_status text default 'active') returns uuid language sql as $$
  insert into public.student_packages (branch_id, student_id, name, price, sessions_total, duration_days, paid_on, must_start_by,
                                       starts_on, expires_on, status)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, p_student, 'แพ็กทดสอบ', 2500, 8, 30,
          pg_temp.today() - p_paid, pg_temp.today() - p_paid + 365,
          case when p_expires is null then null else pg_temp.today() + p_expires - 29 end,
          case when p_expires is null then null else pg_temp.today() + p_expires end, p_status::public.package_status)
  returning id $$;
create function pg_temp.came(p_student uuid, p_pkg uuid, p_ago int) returns void language sql as $$
  insert into public.attendances (branch_id, student_id, student_package_id, client_uuid, scanned_at, method)
  select branch_id, p_student, p_pkg, gen_random_uuid(), pg_temp.at(pg_temp.today() - p_ago, '17:05'), 'scan'
    from public.students where id = p_student $$;
select pg_temp.came(:'fa', pg_temp.pkg(:'fa', 1, 25, 10), 15);
select pg_temp.came(:'fb', pg_temp.pkg(:'fb', 1, 25, 10), 13);
select pg_temp.pkg(:'fc', 1, 40, -8, 'expired');
select pg_temp.pkg(:'fd', 1, 40, -6, 'expired');
select pg_temp.came(:'fe', pg_temp.pkg(:'fe', 2, 25, 10), 20);
select pg_temp.pkg(:'ff', 1, 14, null);
select pg_temp.pkg(:'fg', 1, 40, -10, 'expired');
select pg_temp.came(:'fh', pg_temp.pkg(:'fh', 1, 40, 5), 30);
-- fi นำเข้าวันนี้ ยอดยกมาวันจ่ายย้อนหลัง 20 วัน: ยังไม่ขึ้น
select pg_temp.kid(1, 'fi') as fi \gset
select pg_temp.pkg(:'fi', 1, 20, null) as fip \gset
update public.student_packages set carried_over = true where id = :'fip';
insert into public.orders (id, branch_id, created_by, status, slip_path) values
  ('d3000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'pending_review', 'x/y.png');
insert into public.order_items (order_id, item_type, student_id, description, unit_price, amount)
  values ('d3000000-0000-0000-0000-000000000001', 'package', :'fg', 'แพ็กเกจ', 2500, 2500);
insert into public.guardians (student_id, full_name, relation, phones) values (:'fa', 'มาลี', 'แม่', array['0811111111', '0822222222']);

select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
create temp table fl as select * from public.follow_up_list(null) where student_id in (:'fa', :'fb', :'fc', :'fd', :'fe', :'ff', :'fg', :'fh', :'fi');
select pg_temp.check((select array_agg(student_id order by days desc, name) from fl) = array[:'fh', :'fa', :'ff', :'fc']::uuid[]
  and (select reason = 'absent' and days = 15 and since = pg_temp.today() - 15 and last_attended = pg_temp.today() - 15
         and contact_name = 'มาลี' and contact_relation = 'แม่' and phone = '0811111111' and last_call is null from fl where student_id = :'fa')
  and (select reason = 'absent' and days = 14 and last_attended is null from fl where student_id = :'ff')
  and (select reason = 'not_renewed' and days = 8 from fl where student_id = :'fc')
  and (select phone = '0899999999' and contact_name is null from fl where student_id = :'fh'),
  'ครูสาขาหลัก: ไม่มา 14 วันขึ้นไป แพ็กหมด 7 วันขึ้นไป (13 และ 6 วันยังไม่ขึ้น · มีสลิปรอตรวจ นำเข้าวันนี้ หรือสาขาอื่นไม่ขึ้น) ผู้ใหญ่ใช้เบอร์ตัวเอง');
drop table fl;
select pg_temp.check(pg_temp.err($q$select * from public.follow_up_list('b0000000-0000-0000-0000-000000000002')$q$) = 'FORBIDDEN',
  'ครูดูรายชื่อของสาขาอื่นไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check((select array_agg(student_id) from public.follow_up_list(null) where student_id in (:'fa', :'fe')) = array[:'fe']::uuid[],
  'ครูสาขาสองเห็นเฉพาะเด็กสาขาสอง');
select pg_temp.check(pg_temp.err(format('select public.log_follow_up_call(%L, %L, null)', :'fa', 'talked')) = 'FORBIDDEN', 'ครูสาขาอื่นบันทึกการโทรไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.follow_up_list('b0000000-0000-0000-0000-000000000002') where student_id in (:'fa', :'fe')) = 1
  and (select count(*) from public.follow_up_list(null) where student_id in (:'fa', :'fe')) = 2, 'แอดมินเห็นทุกสาขา และกรองสาขาได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err('select * from public.follow_up_list(null)') = 'FORBIDDEN' and public.follow_up_count() = 0, 'ผู้ปกครองไม่เห็นรายชื่อ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.follow_up_count() as cnt \gset
select public.log_follow_up_call(:'fa', 'no_answer', null);
select public.log_follow_up_call(:'fa', 'talked', '  ป่วย จะกลับมาวันจันทร์  ');
select pg_temp.check((select last_call ->> 'result' = 'talked' and last_call ->> 'note' = 'ป่วย จะกลับมาวันจันทร์'
                        and (last_call ->> 'count')::int = 2 and last_call ->> 'by_name' = 'ครูหนึ่ง'
                        from public.follow_up_list(null) where student_id = :'fa'),
  'คุยแล้ว / ไม่รับสาย ยังอยู่ในรายชื่อ พร้อมผลล่าสุดและจำนวนครั้งที่โทร');
select pg_temp.check(pg_temp.err(format('select public.log_follow_up_call(%L, %L, %L)', :'fa', 'talked', repeat('ก', 301))) = 'NOTE_TOO_LONG',
  'หมายเหตุเกิน 300 ตัวไม่ได้');
select public.log_follow_up_call(:'fc', 'quit', 'ย้ายบ้าน');
select pg_temp.check(not exists (select 1 from public.follow_up_list(null) where student_id = :'fc') and public.follow_up_count() = :cnt - 1,
  'แจ้งว่าเลิกเรียน: ออกจากรายชื่อ (ข้อ 143)');
reset role;
select pg_temp.pkg(:'fc', 1, 15, null);
select pg_temp.came(:'fa', (select id from public.student_packages where student_id = :'fa'), 0);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(exists (select 1 from public.follow_up_list(null) where student_id = :'fc' and reason = 'absent' and days = 15)
  and not exists (select 1 from public.follow_up_list(null) where student_id = :'fa'),
  'ซื้อแพ็กใหม่หลังแจ้งเลิก แล้วไม่มาอีก กลับมาในรายชื่อ · มาเรียนแล้วหายเอง');
select pg_temp.check((select count(*) from public.follow_up_calls) = 3, 'ครูอ่านผลการโทรของสาขาตัวเองได้');
reset role;

-- ============================================================
-- บันทึกการบาดเจ็บ (ข้อ 125, 146)
-- ============================================================
select id as s_in from public.class_sessions cs
 where cs.id in (select class_session_id from public.bookings where student_package_id = :'pa' and status = 'booked') limit 1 \gset
select id as s_out from public.class_sessions where schedule_id = :sat limit 1 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select format('{"occurred_at":"%s","what_happened":" ล้มตอนฝึกเตะ ข้อเท้าซ้ายพลิก ","care_given":"ประคบเย็น 15 นาที","helpers":"ครูเอ, ครูบี","parent_informed_at":"%s"}',
              now() - interval '1 hour', now() - interval '40 minutes') as inj \gset
select (public.record_injury(:'k1', :'s_in', :'inj'::jsonb) ->> 'id') as r1 \gset
select pg_temp.check((select what_happened = 'ล้มตอนฝึกเตะ ข้อเท้าซ้ายพลิก' and class_session_id = :'s_in' and created_by = 'a0000000-0000-0000-0000-000000000003'
                        and branch_id = 'b0000000-0000-0000-0000-000000000001' from public.injury_reports where id = :'r1'),
  'ครูบันทึกการบาดเจ็บของเด็กในคลาส');
select pg_temp.check(pg_temp.err(format('select public.record_injury(%L, %L, %L)', :'k1', :'s_out', :'inj')) = 'NOT_IN_CLASS'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', (:'inj'::jsonb - 'what_happened')::text)) = 'FIELDS_REQUIRED'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', jsonb_set(:'inj'::jsonb, '{occurred_at}', to_jsonb(now() + interval '1 day'))::text)) = 'BAD_TIME'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', jsonb_set(:'inj'::jsonb, '{occurred_at}', to_jsonb(now() - interval '8 days'))::text)) = 'BAD_TIME'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', jsonb_set(:'inj'::jsonb, '{parent_informed_at}', to_jsonb(now() - interval '2 hours'))::text)) = 'BAD_TIME'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', jsonb_set(:'inj'::jsonb, '{occurred_at}', '"abc"')::text)) = 'BAD_TIME'
  and pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', jsonb_set(:'inj'::jsonb, '{care_given}', to_jsonb(repeat('ก', 1001)))::text)) = 'TOO_LONG',
  'บันทึกผิด: เด็กไม่ได้อยู่ในคลาส · ไม่กรอกสิ่งที่เกิด · เวลาอนาคต เกิน 7 วัน แจ้งก่อนเกิดเหตุ เวลาอ่านไม่ได้ · ยาวเกิน');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(pg_temp.err(format('select public.record_injury(%L, null, %L)', :'k1', :'inj')) = 'FORBIDDEN'
  and (select count(*) from public.injury_reports) = 0
  and pg_temp.err(format('select public.student_injuries(%L)', :'k1')) = 'FORBIDDEN', 'ครูสาขาอื่นบันทึกและเห็นไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.edit_injury(%L, %L)', :'r1', :'inj')) = 'FORBIDDEN', 'ครูสาขาอื่นแก้ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.edit_injury(%L, %L)', :'r1', :'inj')) = 'NO_CHANGE', 'แก้โดยไม่เปลี่ยนอะไรไม่ได้');
select public.edit_injury(:'r1', jsonb_set(:'inj'::jsonb, '{care_given}', '"ประคบเย็น 15 นาที นั่งพักจนจบคลาส"'));
select pg_temp.check((select edit_count = 1 and updated_by = 'a0000000-0000-0000-0000-000000000002' and care_given like '%นั่งพัก%'
                        from public.injury_reports where id = :'r1')
  and (select before ->> 'care_given' = 'ประคบเย็น 15 นาที' from public.injury_report_edits where report_id = :'r1'),
  'ผู้จัดการแก้ได้ ประวัติเก็บค่าเดิม');
delete from public.injury_reports where id = :'r1';
update public.injury_reports set what_happened = 'x' where id = :'r1';
select pg_temp.check((select count(*) = 1 and bool_and(what_happened <> 'x') from public.injury_reports), 'ลบหรือแก้ตารางตรงไม่ได้ แม้แต่ผู้จัดการ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
delete from public.injury_reports where id = :'r1';
select pg_temp.check((select count(*) from public.injury_reports) = 1, 'แอดมินก็ลบไม่ได้');
select pg_temp.check((select (e ->> 'can_edit')::boolean and jsonb_array_length(e -> 'edits') = 1 and e ->> 'created_by_name' = 'ครูหนึ่ง'
                        and e ->> 'updated_by_name' = 'ผู้จัดการ' from jsonb_array_elements(public.student_injuries(:'k1')) e),
  'เจ้าหน้าที่เห็นชื่อคนบันทึก คนแก้ และประวัติการแก้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((select count(*) from public.injury_reports) = 0
  and (select not (e ? 'created_by') and not (e ? 'edits') and not (e ? 'can_edit') and e ->> 'created_by_name' = 'ครูหนึ่ง'
              and (e ->> 'edit_count')::int = 1 and e ->> 'class_type' = 'basic'
         from jsonb_array_elements(public.student_injuries(:'k1')) e)
  and jsonb_array_length(public.student_injuries(:'k1', true)) = 1,
  'ผู้ปกครองเห็นบันทึกของลูกผ่านฟังก์ชันเท่านั้น ไม่มี id ของเจ้าหน้าที่และประวัติการแก้');
select pg_temp.check(pg_temp.err(format('select public.edit_injury(%L, %L)', :'r1', :'inj')) = 'FORBIDDEN'
  and pg_temp.err(format('select public.student_injuries(%L)', :'k3')) = 'FORBIDDEN', 'ผู้ปกครองแก้ไม่ได้ และดูของเด็กคนอื่นไม่ได้');
reset role;
update public.injury_reports set occurred_at = now() - interval '8 days', parent_informed_at = null where id = :'r1';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.check(jsonb_array_length(public.student_injuries(:'k1', true)) = 0 and jsonb_array_length(public.student_injuries(:'k1')) = 1,
  'การ์ดหน้าแรกขึ้น 7 วัน ประวัติยังเห็นอยู่ (ข้อ 146)');
reset role;
select pg_temp.check((select data = jsonb_build_object('student_id', :'k1') from public.audit_logs where action = 'record_injury'),
  'ประวัติการแก้ไขไม่เก็บเนื้อหาสุขภาพ');

-- ============================================================
-- ผู้ปกครองแก้เบอร์โทร (ข้อ 130)
-- ============================================================
insert into public.guardians (student_id, account_id, full_name, relation, phones) values
  (:'k1', 'a0000000-0000-0000-0000-000000000005', 'คุณแม่ ทดสอบ', 'แม่', array['0812345678']),
  (:'k4', 'a0000000-0000-0000-0000-000000000005', 'คุณแม่ ทดสอบ', 'แม่', array['0812345678']),
  (:'k3', 'a0000000-0000-0000-0000-000000000007', 'คนอื่น', 'พ่อ', array['0800000000']);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.check(pg_temp.err('select public.update_my_phones(array[]::text[])') = 'PHONES_REQUIRED'
  and pg_temp.err($q$select public.update_my_phones(array['', ' '])$q$) = 'PHONES_REQUIRED'
  and pg_temp.err($q$select public.update_my_phones(array['0811111111', '0822222222', '0833333333', '0844444444'])$q$) = 'TOO_MANY_PHONES'
  and pg_temp.err($q$select public.update_my_phones(array['12345'])$q$) = 'BAD_PHONE'
  and pg_temp.err($q$select public.update_my_phones(array['081-234-5678', '0812345678'])$q$) = 'DUPLICATE_PHONE',
  'เบอร์ผิด: ไม่มีเบอร์ · เกิน 3 เบอร์ · ไม่ใช่ 9–10 หลัก · ซ้ำ');
select (public.update_my_phones(array['081-234-5678', '', '089 765 4321']) ->> 'updated')::int as up \gset
select pg_temp.check(:up = 2
  and (select bool_and(phones = array['0812345678', '0897654321']) from public.guardians where account_id = 'a0000000-0000-0000-0000-000000000005')
  and (select count(*) from public.guardians where account_id = 'a0000000-0000-0000-0000-000000000005') = 2,
  'แก้ครั้งเดียวได้ทุกแถวผู้ปกครองของบัญชีนี้ เก็บเป็นตัวเลข เบอร์แรกเป็นเบอร์หลัก');
select pg_temp.check((public.update_my_phones(array['0812345678', '0897654321']) ->> 'updated')::int = 0, 'เบอร์เดิมไม่มีอะไรเปลี่ยน');
select pg_temp.check(pg_temp.err($q$update public.guardians set phones = array['0800000001'] where account_id = auth.uid()$q$) <> 'NO ERROR'
  or (select phones = array['0812345678', '0897654321'] from public.guardians where student_id = :'k1'), 'แก้ตาราง guardians ตรงไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check(pg_temp.err($q$select public.update_my_phones(array['0811111111'])$q$) = 'NO_GUARDIAN', 'บัญชีที่ไม่มีแถวผู้ปกครองแก้ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(pg_temp.err($q$select public.update_my_phones(array['0811111111'])$q$) = 'FORBIDDEN', 'เจ้าหน้าที่ใช้หน้านี้ไม่ได้');
reset role;
-- ครูอนุมัติใบสมัครของผู้ปกครองคนที่ 6: ผู้ปกครองคนที่ 1 ผูกกับบัญชีที่สมัคร คนที่ 2 ไม่ผูก
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent) values
  ('e3000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000006',
   '{"first_name":"ด.ช.ใหม่","last_name":"ทดสอบ","first_name_en":"Mai","last_name_en":"Test","birth_date":"2017-01-01",
     "guardians":[{"full_name":"คุณพ่อ","relation":"พ่อ","phones":["0866666666"]},{"full_name":"คุณยาย","relation":"ยาย","phones":["0877777777"]}]}', true, false);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.approve_registration('e3000000-0000-0000-0000-000000000001', '{}');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select (public.update_my_phones(array['0866666666', '0866666667']) ->> 'updated')::int as up6 \gset
reset role;
select pg_temp.check(:up6 = 1 and (select array_agg(g.account_id::text || ':' || array_to_string(g.phones, ',') order by g.sort_order) from public.guardians g
                                    join public.registrations r on r.student_id = g.student_id where r.id = 'e3000000-0000-0000-0000-000000000001')
                                 = array['a0000000-0000-0000-0000-000000000006:0866666666,0866666667', null],
  'อนุมัติใบสมัครแล้ว ผู้ปกครองคนที่ 1 ผูกกับบัญชีที่สมัคร จึงแก้เบอร์ตัวเองได้ · คนที่ 2 ไม่เปลี่ยน');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check((select count(*) = 1 and bool_and(before = array['0812345678'] and after = array['0812345678', '0897654321']
                                                     and changed_by = 'a0000000-0000-0000-0000-000000000005')
                        from public.guardian_phone_changes where student_id = :'k1'), 'ครูเห็นประวัติเบอร์ที่ผู้ปกครองแก้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.guardian_phone_changes) = 0, 'ครูสาขาอื่นไม่เห็นประวัติเบอร์');
reset role;
select pg_temp.check((select phones = array['0800000000'] from public.guardians where student_id = :'k3'), 'เบอร์ของบัญชีอื่นไม่เปลี่ยน');

rollback;
