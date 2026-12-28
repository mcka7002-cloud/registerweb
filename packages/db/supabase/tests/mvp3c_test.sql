-- ทดสอบ migration 20261230000001_mvp3c_sessions_lost (ขาดเรียนแล้วครั้งหาย ข้อ 71)
-- สัญญางาน docs/mvp3c/contracts.md รอบ 1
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
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 แอดมิน · 3 ครู BKK · 5 ผู้ปกครอง
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000003';
insert into public.branches (id, code, name) values ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก');
insert into public.branch_settings (branch_id, vat_enabled) values ('b0000000-0000-0000-0000-000000000001', false);
insert into public.profile_branches (profile_id, branch_id)
  values ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001');

-- เบสิคทุกวัย ทุกวันในสัปดาห์ 17:00 (เทสต์ไม่ขึ้นกับวันที่รัน · B-121)
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, class_type)
select 'b0000000-0000-0000-0000-000000000001', d, '17:00', '18:00', 'basic' from generate_series(0, 6) d;

create function pg_temp.tpl(p_name text) returns uuid language sql stable as $$ select id from public.package_templates where name = p_name $$;
create function pg_temp.kid(p_name text) returns uuid language sql as $$
  insert into public.students (branch_id, code, first_name, last_name, birth_date, membership_expires_on)
  values ('b0000000-0000-0000-0000-000000000001', upper(p_name), p_name, 'ทดสอบ',
          pg_temp.today() - interval '9 years 3 months', pg_temp.today() + 300)
  returning id $$;
create function pg_temp.sell(p_student uuid, p_name text) returns uuid language plpgsql as $$
begin
  perform public.sell_package(p_student, pg_temp.tpl(p_name), false, 'cash');
  return (select id from public.student_packages where student_id = p_student order by created_at desc, id desc limit 1);
end $$;
-- คลาสของวันนี้ + n วัน (n ติดลบ = ย้อนหลัง)
create function pg_temp.sess(n int) returns uuid language sql as $$
  insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, class_type)
  select branch_id, id, pg_temp.today() + n, starts_at, ends_at, class_type from public.class_schedules
   where weekday = extract(dow from pg_temp.today() + n)
  on conflict (branch_id, class_date, starts_at) do update set schedule_id = excluded.schedule_id returning id $$;
-- การจองย้อนหลัง (RPC จองย้อนหลังไม่ได้)
create function pg_temp.past_booking(p_pkg uuid, n int) returns uuid language sql as $$
  insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  select branch_id, student_id, id, pg_temp.sess(n), 'a0000000-0000-0000-0000-000000000003'
    from public.student_packages where id = p_pkg
  returning id $$;
create function pg_temp.lost(p_pkg uuid) returns int language sql stable as $$
  select sessions_lost from public.student_packages where id = p_pkg $$;
create function pg_temp.left_(p_pkg uuid) returns int language sql stable as $$
  select (public.bookable_sessions(p_pkg) ->> 'left')::int $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.kid('m1') as k1 \gset
select pg_temp.kid('m2') as k2 \gset
insert into public.student_accounts (student_id, account_id) values
  (:'k1', 'a0000000-0000-0000-0000-000000000005'), (:'k2', 'a0000000-0000-0000-0000-000000000005');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k1', '4 ครั้ง / 30 วัน') as p1 \gset
select pg_temp.past_booking(:'p1', -1) as b1 \gset
select pg_temp.check(pg_temp.lost(:'p1') = 0 and pg_temp.left_(:'p1') = 3, 'จองแล้วยังไม่ถือว่าเสีย');
select public.nightly_job();
select pg_temp.check((select status = 'absent' and forfeited from public.bookings where id = :'b1')
  and pg_temp.lost(:'p1') = 1 and pg_temp.left_(:'p1') = 3, 'ขาดเรียน: ครั้งนั้นหาย จองใหม่ไม่ได้ (ข้อ 71)');
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'p1') = 1, 'รันงานกลางคืนซ้ำไม่หักซ้ำ');

select pg_temp.sess(1) as s1, pg_temp.sess(2) as s2, pg_temp.sess(3) as s3, pg_temp.sess(4) as s4 \gset
select pg_temp.check(pg_temp.err(format('select public.book_sessions(%L, array[%L,%L,%L,%L]::uuid[])', :'p1', :'s1', :'s2', :'s3', :'s4')) = 'TOO_MANY',
  'แพ็ก 4 ครั้ง ขาด 1 จองได้ไม่เกิน 3');

-- สแกนออฟไลน์ที่ส่งตามมาหลังนับว่าขาด: เข้าคิวให้คนตรวจเหมือนเดิม ไม่หักเพิ่ม
select class_session_id as past from public.bookings where id = :'b1' \gset
select pg_temp.check((public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'M1',
  (select (class_date + starts_at) at time zone 'Asia/Bangkok' from public.class_sessions where id = :'past'),
  :'past', 'offline_sync') ->> 'status') = 'queued' and pg_temp.lost(:'p1') = 1, 'สแกนที่ส่งตามมาหลังนับขาดเข้าคิว ไม่หักซ้ำ');

-- ยกเลิกเช็คชื่อของคลาสที่ผ่านแล้ว = กลับเป็นขาด
select pg_temp.sell(:'k1', '4 ครั้ง / 30 วัน') as p0 \gset
select pg_temp.past_booking(:'p0', -6) as b0 \gset
select class_session_id as past0 from public.bookings where id = :'b0' \gset
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'M1',
  (select (class_date + starts_at) at time zone 'Asia/Bangkok' from public.class_sessions where id = :'past0'),
  :'past0', 'offline_sync') as ci \gset
select pg_temp.check(:'ci'::jsonb ->> 'status' = 'ok' and pg_temp.lost(:'p0') = 0, 'เช็คชื่อคลาสย้อนหลังที่ยังจองอยู่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.void_attendance((:'ci'::jsonb ->> 'attendance_id')::uuid, 'เช็คผิดคน');
select pg_temp.check(pg_temp.lost(:'p0') = 1 and (select sessions_used = 0 from public.student_packages where id = :'p0'),
  'ยกเลิกเช็คชื่อคลาสที่ผ่านแล้ว: กลับเป็นขาดและเสียครั้ง');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');

-- การขาดที่บันทึกไว้แล้วก่อนหน้า (ก่อนขึ้นระบบนี้) ไม่ย้อนหัก
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, status, created_by)
select branch_id, student_id, id, pg_temp.sess(-7), 'absent', 'a0000000-0000-0000-0000-000000000003'
  from public.student_packages where id = :'p0';
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'p0') = 1, 'การขาดเดิมไม่ถูกหักย้อนหลัง');

-- เด็กที่จองครั้งสุดท้ายไว้ เช็คชื่อได้
reset role;
update public.student_packages set sessions_used = 2 where id = :'p0';   -- ใช้ 2 เสีย 1 เหลือ 1
select pg_temp.sess(0) as s0 \gset
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select branch_id, student_id, id, :'s0', 'a0000000-0000-0000-0000-000000000003' from public.student_packages where id = :'p0';
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'M1', now(), :'s0') as lastone \gset
select pg_temp.check(:'lastone'::jsonb ->> 'status' = 'ok' and (:'lastone'::jsonb ->> 'remaining')::int = 0,
  'จองครั้งสุดท้ายไว้ เช็คชื่อได้ เหลือ 0');

-- คาบประจำนับครั้งที่เสียด้วย
select pg_temp.sell(:'k2', '4 ครั้ง / 30 วัน') as p2 \gset
select pg_temp.past_booking(:'p2', -2) as b2 \gset
select public.nightly_job();
select public.change_regular_classes(:'p2',
  array[(select id from public.class_schedules where weekday = extract(dow from pg_temp.today() + 1))]::uuid[],
  pg_temp.today() + 1, false) as plan \gset
select pg_temp.check(jsonb_array_length(:'plan'::jsonb -> 'dates') + (:'plan'::jsonb ->> 'short_by')::int = 3,
  'เปลี่ยนคาบประจำหลังขาด 1: เหลือให้จอง 3 ครั้ง');

-- แพ็กใหม่ชนิดเดิมไม่ต้องรอแพ็กเดิมที่ครั้งหมดเพราะขาด
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.past_booking(:'p2', -3) as b3, pg_temp.past_booking(:'p2', -4) as b4, pg_temp.past_booking(:'p2', -5) as b5 \gset
select public.nightly_job();
select pg_temp.sell(:'k2', '4 ครั้ง / 30 วัน') as p3 \gset
select pg_temp.check(pg_temp.lost(:'p2') = 4 and public.package_blocked_by(:'p3', pg_temp.today() + 1) is null,
  'แพ็กเดิมครั้งหมดเพราะขาด แพ็กใหม่ใช้ได้เลย');

delete from public.bookings where id = :'b5';
select pg_temp.check(pg_temp.lost(:'p2') = 3, 'ลบการจองที่เสียแล้ว ครั้งคืน');
-- คลาสที่ยิมยกเลิกหรือตรงวันหยุด ไม่หักครั้ง
reset role;
select pg_temp.sell(:'k2', '4 ครั้ง / 30 วัน') as ph \gset
select pg_temp.past_booking(:'ph', -9) as hc, pg_temp.past_booking(:'ph', -10) as hh \gset
update public.class_sessions set cancelled = true where id = (select class_session_id from public.bookings where id = :'hc');
insert into public.holidays (branch_id, holiday_date, name)
  values ('b0000000-0000-0000-0000-000000000001', pg_temp.today() - 10, 'วันหยุดทดสอบ');
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'ph') = 0 and pg_temp.left_(:'ph') = 4, 'คลาสที่ถูกยกเลิกหรือตรงวันหยุด ไม่หักครั้ง');

-- แพ็กไม่จำกัดครั้ง ขาดแล้วยังจองได้
select pg_temp.sell(:'k1', (select name from public.package_templates where sessions is null and 'basic' = any (class_types) order by name limit 1)) as pu \gset
select pg_temp.past_booking(:'pu', -8) as bu \gset
select public.nightly_job();
select pg_temp.check(pg_temp.left_(:'pu') is null, 'แพ็กไม่จำกัด: การขาดไม่จำกัดการจอง');
rollback;
