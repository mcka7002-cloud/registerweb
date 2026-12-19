-- ทดสอบ migration 20261219000003_booking_multi_slot (วันละหลายเวลา ห้ามเวลาทับกัน จองหลายคลาสในคำขอเดียว)
-- สัญญางาน docs/mvp3b/contracts.md หัวข้อ MVP3b.4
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

-- 3 ครู BKK · 4 ครู TWO · 5 ผู้ปกครองของ k1 · 6 ผู้ปกครองของ k2 · 7 ผู้ปกครองของ k3
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}');
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004');
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002');

-- จันทร์ 17:00 · จันทร์ 17:30 (ทับ) · จันทร์ 18:15 · พุธ 17:00 · สาขาสอง นักกีฬา จ. 17:30
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at, class_type) values
  ('c4000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00', 'basic'),
  ('c4000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 1, '17:30', '18:30', 'basic'),
  ('c4000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 1, '18:15', '19:15', 'basic'),
  ('c4000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 3, '17:00', '18:00', 'basic'),
  ('c4000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000002', 1, '17:00', '18:00', 'basic'),
  ('c4000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000002', 1, '17:30', '19:00', 'athletes');
\set mon '\'c4000000-0000-0000-0000-000000000001\''
\set mon_clash '\'c4000000-0000-0000-0000-000000000002\''
\set mon2 '\'c4000000-0000-0000-0000-000000000003\''
\set wed '\'c4000000-0000-0000-0000-000000000004\''

create function pg_temp.tpl(p_name text) returns uuid language sql stable as $$ select id from public.package_templates where name = p_name $$;
create function pg_temp.kid(p_branch int, p_name text) returns uuid language sql as $$
  insert into public.students (branch_id, code, first_name, last_name, birth_date, membership_expires_on)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, upper(p_name), p_name, 'ทดสอบ',
          pg_temp.today() - interval '9 years 3 months', pg_temp.today() + 300)
  returning id $$;
create function pg_temp.sell(p_student uuid, p_name text) returns uuid language plpgsql as $$
begin
  perform public.sell_package(p_student, pg_temp.tpl(p_name), false, 'cash');
  return (select id from public.student_packages where student_id = p_student and class_types = (select class_types from public.package_templates where name = p_name) order by created_at desc limit 1);
end $$;
create function pg_temp.sess(p_branch int, p_date date, p_from time, p_to time, p_type public.class_type) returns uuid language sql as $$
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, p_date, p_from, p_to, p_type)
  on conflict (branch_id, class_date, starts_at) do update set ends_at = excluded.ends_at, class_type = excluded.class_type returning id $$;
create function pg_temp.book(p_pkg uuid, variadic p_sessions uuid[]) returns text language plpgsql as $$
begin
  return public.book_sessions(p_pkg, p_sessions) ->> 'booked';
exception when others then return sqlerrm;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.kid(1, 'm1') as k1 \gset
select pg_temp.kid(2, 'm2') as k2 \gset
select pg_temp.kid(1, 'm3') as k3 \gset
insert into public.student_accounts (student_id, account_id) values
  (:'k1', 'a0000000-0000-0000-0000-000000000005'), (:'k2', 'a0000000-0000-0000-0000-000000000006'),
  (:'k3', 'a0000000-0000-0000-0000-000000000007');

select pg_temp.check(has_function_privilege('authenticated', 'public.portal_book_sessions(uuid,uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.portal_book_sessions(uuid,uuid[])', 'execute'), 'portal_book_sessions grant ให้ authenticated เท่านั้น');

select pg_temp.sess(1, pg_temp.wk(1, 0), '17:00', '18:00', 'basic') as a17, pg_temp.sess(1, pg_temp.wk(1, 0), '18:00', '19:00', 'basic') as a18,
       pg_temp.sess(1, pg_temp.wk(1, 2), '17:00', '18:00', 'basic') as awed,
       pg_temp.sess(1, pg_temp.wk(2, 0), '17:00', '18:00', 'basic') as b17, pg_temp.sess(1, pg_temp.wk(2, 0), '17:30', '18:30', 'basic') as b1730,
       pg_temp.sess(2, pg_temp.wk(1, 1), '17:00', '18:00', 'basic') as x17, pg_temp.sess(2, pg_temp.wk(1, 1), '17:30', '19:00', 'athletes') as x1730 \gset

-- ============================================================
-- ครูจอง: ต่อกันได้ ทับกันไม่ได้
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as p1 \gset
select pg_temp.check(pg_temp.book(:'p1', :'a17', :'a18') = '2', 'แพ็กรายครั้งจอง 2 เวลาที่ต่อกันในวันเดียวได้');
select pg_temp.check(pg_temp.book(:'p1', :'awed') = 'WEEKLY_LIMIT', 'สองเวลาในวันเดียวนับ 2 ครั้งในเพดานสัปดาห์');
select pg_temp.check(pg_temp.book(:'p1', :'b17', :'b1730') = 'TIME_OVERLAP', 'เวลาทับกันในคำขอเดียวกันไม่ได้');
select pg_temp.check(pg_temp.book(:'p1', :'b17') = '1' and pg_temp.book(:'p1', :'b1730') = 'TIME_OVERLAP', 'ทับกับที่จองไว้แล้วไม่ได้');
select public.cancel_booking((select id from public.bookings where student_package_id = :'p1' and class_session_id = :'b17'));
select pg_temp.check(pg_temp.book(:'p1', :'b1730') = '1', 'ยกเลิกแล้วไม่นับว่าทับ');
reset role;
update public.class_sessions set cancelled = true where id = :'b1730';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.book(:'p1', :'b17') = '1', 'คลาสที่ถูกยกเลิกไม่บังเวลา');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.sell(:'k2', '8 ครั้ง / 30 วัน') as p2 \gset
select pg_temp.sell(:'k2', 'นักกีฬา ไม่จำกัด / 30 วัน') as path \gset
select pg_temp.check(pg_temp.book(:'p2', :'x17') = '1' and pg_temp.book(:'path', :'x1730') = 'TIME_OVERLAP', 'ทับข้ามแพ็กของเด็กคนเดียวกันไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check((select (s ->> 'clash')::boolean and not (s ->> 'mine')::boolean
   from jsonb_array_elements(public.bookable_sessions(:'path') -> 'sessions') s where s ->> 'id' = :'x1730'), 'bookable_sessions บอกว่าทับ');

-- คลาสเดียวกันที่จองด้วยอีกแพ็กของเด็กคนนี้ ต้องไม่ขึ้นว่าว่าง
reset role;
select pg_temp.sess(2, pg_temp.wk(1, 3), '19:30', '21:00', 'athletes') as other \gset
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  values ('b0000000-0000-0000-0000-000000000002', :'k2', :'p2', :'other', 'a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.check((select (s ->> 'clash')::boolean and not (s ->> 'mine')::boolean
   from jsonb_array_elements(public.bookable_sessions(:'path') -> 'sessions') s where s ->> 'id' = :'other'), 'คลาสเดียวกันที่จองด้วยอีกแพ็กไม่ขึ้นว่าว่าง');
reset role;
delete from public.bookings where class_session_id = :'other';
set local role authenticated;
-- คลาสที่เรียนไปแล้วในสัปดาห์นี้ นับในเพดาน จึงต้องส่งกลับมาด้วย
reset role;
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by, status)
  values ('b0000000-0000-0000-0000-000000000002', :'k2', :'path',
          pg_temp.sess(2, date_trunc('week', pg_temp.today()::timestamp)::date - 0, '03:00', '04:00', 'athletes'), 'a0000000-0000-0000-0000-000000000004', 'attended');
set local role authenticated;
select pg_temp.check((select jsonb_array_length(public.bookable_sessions(:'path') -> 'earlier'))
  = (case when pg_temp.today() = date_trunc('week', pg_temp.today()::timestamp)::date then 0 else 1 end), 'bookable_sessions บอกคลาสก่อนวันนี้ของสัปดาห์นี้');
reset role;
delete from public.bookings where student_package_id = :'path' and status = 'attended';
set local role authenticated;

-- ============================================================
-- จองหลายคลาสในคำขอเดียว: หยุดที่ข้อแรกที่ถูกปฏิเสธ ของก่อนหน้ายังอยู่
-- ============================================================
reset role;
select array(select pg_temp.sess(2, pg_temp.wk(2, d), '19:30', '21:00', 'athletes') from generate_series(0, 5) d) as ath \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
set local role authenticated;
select public.portal_book_sessions(:'path', :'ath'::uuid[]) as many \gset
select pg_temp.check((:'many'::jsonb ->> 'booked')::int = 5 and :'many'::jsonb ->> 'stopped_by' = 'WEEKLY_LIMIT'
  and (select count(*) from public.bookings where student_package_id = :'path' and status = 'booked') = 5,
  'จองได้ 5 หยุดที่เพดานสัปดาห์ ของก่อนหน้ายังอยู่');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format('select public.portal_book_sessions(%L, %L::uuid[])', :'path', :'ath')) = 'FORBIDDEN', 'ผู้ปกครองคนอื่นเรียกไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.portal_book_sessions(%L, %L::uuid[])', gen_random_uuid(), :'ath')) = 'FORBIDDEN', 'แพ็กที่ไม่มีเรียกไม่ได้');

-- ============================================================
-- คาบประจำ: วันเดียวกันสองเวลา
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k3', '8 ครั้ง / 30 วัน') as p3 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)', :'p3', :mon, :mon_clash, pg_temp.wk(1, 0))) = 'TIME_OVERLAP',
  'คาบประจำสองคาบที่เวลาทับกันเลือกไม่ได้');
select public.choose_regular_classes(:'p3', array[:mon, :mon2]::uuid[], pg_temp.wk(1, 0), false) as plan \gset
select pg_temp.check(jsonb_array_length(:'plan'::jsonb -> 'dates') = 8 and (:'plan'::jsonb ->> 'short_by')::int = 0
  and (select count(distinct e ->> 'date') from jsonb_array_elements(:'plan'::jsonb -> 'dates') e) = 4,
  'วันเดียวกันสองคาบ: 8 ครั้งใน 4 วันจันทร์');
-- คลาสที่ครูจองไว้ในอีกเวลาทับกับคาบ: แผนข้ามคลาสนั้น
reset role;
select pg_temp.sess(1, pg_temp.wk(1, 0), '16:30', '17:30', 'basic') as early \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.book(:'p3', :'early') = '1', 'ครูจองคลาสเดี่ยวไว้ก่อน');
reset role;

-- ============================================================
-- เช็คชื่อสองคลาสในวันเดียว หักสองครั้ง
-- ============================================================
select pg_temp.kid(1, 'm4') as k4 \gset
select pg_temp.sess(1, pg_temp.today(), '05:00', '06:00', 'basic') as t1, pg_temp.sess(1, pg_temp.today(), '06:00', '07:00', 'basic') as t2 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k4', '8 ครั้ง / 30 วัน') as p4 \gset
select pg_temp.check(pg_temp.book(:'p4', :'t1', :'t2') = '2', 'จองสองคลาสวันนี้');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'M4', now(), :'t1');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'M4', now(), :'t2');
select pg_temp.check((select sessions_used = 2 from public.student_packages where id = :'p4')
  and (select exam_counter = 2 from public.students where id = :'k4'), 'เช็คชื่อสองคลาสวันเดียว: หัก 2 ครั้ง ตัวนับสอบ +2');

rollback;
