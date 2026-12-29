-- ทดสอบ migration 20270103000001: คาบประจำขาดเพราะวันหยุดได้สิทธิ์ชดเชย · ทุกวันที่นับจากวันนี้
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

-- 1 admin · 2 ครู BKK · 3 ครู BKK · 4 ครู TWO · 5 ผู้ปกครองของ k1 และ k4 · 6 ผู้ปกครองของ k2 · 7 ผู้ปกครองของ k3
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'teacher0@demo.test', '{"full_name":"ครูอีกคน"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000002';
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


-- ทุกแพ็ก: 8 ครั้ง / 30 วัน เบสิค สัปดาห์ละ 2 · เริ่มจันทร์หน้า จันทร์+พุธมี 9 วันในช่วงแพ็ก
select pg_temp.check((select bool_and(not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public._regular_holiday_slots(uuid,uuid[],date,date,jsonb,date,integer)',
                    'public._grant_regular_rights(uuid,jsonb)']) f), 'ฟังก์ชันภายในเรียกจาก API ไม่ได้');
create function pg_temp.right_dates(p_pkg uuid) returns date[] language sql stable as $$
  select coalesce(array_agg(cs.class_date order by cs.class_date), '{}') from public.makeup_rights r
    join public.bookings b on b.id = r.booking_id join public.class_sessions cs on cs.id = b.class_session_id
   where r.package_id = p_pkg and r.revoked_at is null $$;
grant execute on function pg_temp.right_dates(uuid) to authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as pa \gset
select pg_temp.sell(:'k4', '8 ครั้ง / 30 วัน') as pb \gset
select pg_temp.sell(:'k3', '8 ครั้ง / 30 วัน') as pc \gset
reset role;

-- วันหยุดวันเดียว: แผนยืดไปได้ครบ 8 ไม่มีสิทธิ์
insert into public.holidays (branch_id, holiday_date, name) values ('b0000000-0000-0000-0000-000000000001', pg_temp.wk(2, 2), 'หยุด 1');
delete from public.class_sessions where class_date = pg_temp.wk(2, 2);
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select public.choose_regular_classes(:'pa', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), false) as p \gset
select pg_temp.check(:'p'::jsonb ->> 'short_by' = '0' and :'p'::jsonb ->> 'rights' = '0', 'หยุดวันเดียว จองได้ครบ ไม่ได้สิทธิ์');
reset role;

-- สองวันหยุด: ขาด 1 ได้ 1 สิทธิ์ (วันหยุดแรก) · ดูก่อนยืนยันไม่สร้างอะไร
insert into public.holidays (branch_id, holiday_date, name) values (null, pg_temp.wk(3, 0), 'หยุด 2');
delete from public.class_sessions where class_date = pg_temp.wk(3, 0);
set local role authenticated;
select public.choose_regular_classes(:'pa', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), false) as p \gset
select pg_temp.check(:'p'::jsonb ->> 'short_by' = '1' and :'p'::jsonb ->> 'rights' = '1'
  and not exists (select 1 from public.makeup_rights where package_id = :'pa')
  and not exists (select 1 from public.bookings where student_package_id = :'pa'), 'ดูก่อนยืนยัน: 1 สิทธิ์ ยังไม่สร้าง');
select public.choose_regular_classes(:'pa', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), true) as r \gset
select pg_temp.check(:'r'::jsonb ->> 'booked' = '7' and :'r'::jsonb ->> 'rights' = '1'
  and pg_temp.right_dates(:'pa') = array[pg_temp.wk(2, 2)], 'ยืนยัน: จอง 7 ได้ 1 สิทธิ์ของวันหยุดแรก');
reset role;
select pg_temp.check(public._package_left(:'pa') = 0
  and (select b.status = 'cancelled' and b.holiday_closed and b.left_at is null and s.cancelled and s.cancel_reason = 'holiday'
         from public.makeup_rights m join public.bookings b on b.id = m.booking_id
         join public.class_sessions s on s.id = b.class_session_id where m.package_id = :'pa' and m.source = 'closure'),
  'สิทธิ์กันครั้งไว้ · คลาสวันหยุดถูกสร้างแบบปิด');
set local role authenticated;
select pg_temp.check((public.makeup_list(:'k1') -> 0 ->> 'state') = 'open'
  and (public.makeup_list(:'k1') -> 0 ->> 'deadline')::date = pg_temp.wk(1, 0) + 29 + 14, 'ผู้ปกครองเห็นสิทธิ์ หมดเขต 14 วันหลังแพ็กหมด');
reset role;

-- เอาวันหยุดออกก่อนใช้สิทธิ์: คืนเป็นคลาสปกติ
select id as h from public.holidays where holiday_date = pg_temp.wk(2, 2) \gset
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.remove_holiday(:'h') as r \gset
reset role;
select pg_temp.check(:'r'::jsonb ->> 'restored' = '1' and pg_temp.right_dates(:'pa') = '{}'
  and cardinality(pg_temp.booked_dates(:'pa')) = 8 and public._package_left(:'pa') = 0, 'เอาวันหยุดออก: สิทธิ์ถูกยกเลิก คลาสกลับมาจอง');

-- ขาดเพราะเหตุอื่น (คลาสเปลี่ยนเป็นประเภทนอกแพ็ก) ไม่ได้สิทธิ์
delete from public.holidays;
update public.class_sessions set class_type = 'run', is_override = true
 where class_date in (pg_temp.wk(2, 0), pg_temp.wk(3, 0)) and schedule_id = :mon;
select public._ensure_sessions(:mon, pg_temp.wk(2, 0), pg_temp.wk(3, 0));
update public.class_sessions set class_type = 'run', is_override = true
 where class_date in (pg_temp.wk(2, 0), pg_temp.wk(3, 0)) and schedule_id = :mon;
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.choose_regular_classes(:'pb', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), true) as r \gset
select pg_temp.check(:'r'::jsonb ->> 'short_by' = '1' and :'r'::jsonb ->> 'rights' = '0', 'ขาดเพราะเหตุอื่น ไม่ได้สิทธิ์');
reset role;

-- เปลี่ยนคาบไปเจอวันหยุด: ได้สิทธิ์ · ทำซ้ำไม่ได้ซ้ำ
set local role authenticated;
select public.choose_regular_classes(:'pc', array[:mon2, :wed]::uuid[], pg_temp.wk(1, 0), true) as r \gset
select pg_temp.check(:'r'::jsonb ->> 'booked' = '8' and :'r'::jsonb ->> 'rights' = '0', 'ไม่มีวันหยุด: ครบ 8 ไม่มีสิทธิ์');
reset role;
insert into public.holidays (branch_id, holiday_date, name) values
  (null, pg_temp.wk(2, 4), 'หยุดศุกร์ 2'), (null, pg_temp.wk(3, 4), 'หยุดศุกร์ 3');
delete from public.class_sessions s where class_date in (pg_temp.wk(2, 4), pg_temp.wk(3, 4))
   and not exists (select 1 from public.bookings b where b.class_session_id = s.id);
set local role authenticated;
select public.change_regular_classes(:'pc', array[:wed, :fri]::uuid[], pg_temp.wk(2, 0), false) as p \gset
select public.change_regular_classes(:'pc', array[:wed, :fri]::uuid[], pg_temp.wk(2, 0), true) as r \gset
select pg_temp.check((:'r'::jsonb ->> 'rights')::int = (:'r'::jsonb ->> 'short_by')::int and (:'r'::jsonb ->> 'rights')::int > 0
  and :'p'::jsonb ->> 'rights' = :'r'::jsonb ->> 'rights' and :'p'::jsonb ->> 'short_by' = :'r'::jsonb ->> 'short_by'
  and pg_temp.right_dates(:'pc') <@ array[pg_temp.wk(2, 4), pg_temp.wk(3, 4)], 'เปลี่ยนคาบเจอวันหยุด: ได้สิทธิ์เท่าที่ขาด ดูก่อนตรงกับยืนยัน');
select cardinality(pg_temp.right_dates(:'pc')) as n \gset
select public.change_regular_classes(:'pc', array[:wed, :fri]::uuid[], pg_temp.wk(2, 0), true) as r2 \gset
select pg_temp.check(:'r2'::jsonb ->> 'rights' = '0' and cardinality(pg_temp.right_dates(:'pc')) = :n, 'เปลี่ยนซ้ำ ไม่ได้สิทธิ์ซ้ำ');
reset role;

-- ใช้สิทธิ์แล้วเอาวันหยุดออก: คลาสชดเชยคงไว้ ไม่คืนคลาสเดิม
select r.id as rid from public.makeup_rights r join public.bookings b on b.id = r.booking_id
  join public.class_sessions cs on cs.id = b.class_session_id
 where r.package_id = :'pc' and r.revoked_at is null order by cs.class_date limit 1 \gset
set local role authenticated;
select s ->> 'id' as target from jsonb_array_elements(public.makeup_options(:'rid')) s limit 1 \gset
select public.book_makeup(:'rid', :'target') as used \gset
reset role;
select h.id as h from public.holidays h where h.holiday_date = (pg_temp.right_dates(:'pc'))[1] \gset
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.remove_holiday(:'h') as r \gset
reset role;
select pg_temp.check(jsonb_array_length(:'r'::jsonb -> 'kept') = 1, 'ใช้สิทธิ์แล้ว: เอาวันหยุดออกไม่คืนคลาสเดิม');

-- ไม่ใช้สิทธิ์จนหมดเขต = เสียครั้ง
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select public.add_holidays(array[pg_temp.wk(2, 2), pg_temp.wk(3, 0)], null, 'หยุด') as h2 \gset
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.kid(1, 'k5') as k5 \gset
set local role authenticated;
select pg_temp.sell(:'k5', '8 ครั้ง / 30 วัน') as pd \gset
select public.choose_regular_classes(:'pd', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), true) as r \gset
reset role;
-- จันทร์สัปดาห์ที่ 2 ยังเป็นประเภทนอกแพ็กจากข้อก่อน: ขาด 2 แต่เป็นเพราะวันหยุดแค่ 1
select pg_temp.check(:'r'::jsonb ->> 'short_by' = '2' and :'r'::jsonb ->> 'rights' = '1'
  and pg_temp.right_dates(:'pd') = array[pg_temp.wk(2, 2)], 'แพ็กใหม่เจอวันหยุด ได้สิทธิ์เท่าที่ขาด');
-- สองคาบวันจันทร์: วันหยุดสองวัน ได้วันละ 1 สิทธิ์ ไม่ใช่ 2 สิทธิ์ของวันแรก
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select public.add_holidays(array[pg_temp.wk(4, 0), pg_temp.wk(5, 0)], null, 'หยุดจันทร์') as h3 \gset
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.kid(1, 'k6') as k6 \gset
set local role authenticated;
select pg_temp.sell(:'k6', '8 ครั้ง / 30 วัน') as pe \gset
select public.choose_regular_classes(:'pe', array[:mon, :mon2]::uuid[], pg_temp.wk(1, 0), true) as r6 \gset
reset role;
select pg_temp.check((:'r6'::jsonb ->> 'rights')::int >= 2
  and (select count(distinct d) = count(*) from unnest(pg_temp.right_dates(:'pe')) d), 'วันละ 1 สิทธิ์ แม้สองคาบโดนวันเดียวกัน');

select public.nightly_job(pg_temp.today() + 100);
select pg_temp.check((select b.forfeited from public.makeup_rights r join public.bookings b on b.id = r.booking_id
                       join public.class_sessions cs on cs.id = b.class_session_id
                       where r.package_id = :'pd' and r.revoked_at is null and cs.class_date = pg_temp.wk(2, 2))
  and (select sessions_lost = 7 from public.student_packages where id = :'pd'), 'สิทธิ์หมดเขต = เสียครั้ง (ขาด 6 + สิทธิ์ 1)');
rollback;
