-- ทดสอบ migration 20261231000001_mvp3c_leave_makeup (การลาและสิทธิ์ชดเชย ข้อ 29–32, 59, 72, 84, 85)
-- สัญญางาน docs/mvp3c/contracts.md รอบ 2 · วันที่ทั้งหมดนับจากวันนี้ (ไม่ขึ้นกับวันที่รัน)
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
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}');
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

create function pg_temp.book(p_pkg uuid, n int) returns uuid language sql as $$
  insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  select branch_id, student_id, id, pg_temp.sess(n), 'a0000000-0000-0000-0000-000000000003'
    from public.student_packages where id = p_pkg
  returning id $$;
create function pg_temp.right_of(p_booking uuid) returns uuid language sql stable as $$
  select id from public.makeup_rights where booking_id = p_booking and revoked_at is null $$;
create function pg_temp.state(p_student uuid, p_booking uuid) returns text language sql stable as $$
  select e ->> 'state' from jsonb_array_elements(public.makeup_list(p_student)) e where e ->> 'booking_id' = p_booking::text $$;
create function pg_temp.options(p_right uuid) returns int language sql stable as $$
  select jsonb_array_length(public.makeup_options(p_right)) $$;
create function pg_temp.teacher() returns void language sql as $$ select pg_temp.as_user('a0000000-0000-0000-0000-000000000003') $$;
create function pg_temp.parent() returns void language sql as $$ select pg_temp.as_user('a0000000-0000-0000-0000-000000000005') $$;
create function pg_temp.listed(p_pkg uuid, p_session uuid) returns jsonb language sql stable as $$
  select e from jsonb_array_elements(public.bookable_sessions(p_pkg) -> 'sessions') e where e ->> 'id' = p_session::text $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.kid('l1') as k1 \gset
select pg_temp.kid('l2') as k2 \gset
select pg_temp.kid('l3') as k3 \gset
select pg_temp.kid('l4') as k4 \gset
select pg_temp.kid('l5') as k5 \gset
insert into public.student_accounts (student_id, account_id)
select x, 'a0000000-0000-0000-0000-000000000005' from unnest(array[:'k1', :'k2', :'k3', :'k4', :'k5']::uuid[]) x;

select pg_temp.teacher();
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as p1 \gset
select pg_temp.book(:'p1', 2) as a, pg_temp.book(:'p1', 4) as b, pg_temp.book(:'p1', 1) as late \gset

-- ============ ลา ============
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format('select public.take_leave(%L, true)', :'a')) = 'FORBIDDEN', 'ผู้ปกครองคนอื่นลาแทนไม่ได้');
select pg_temp.parent();
select pg_temp.check(pg_temp.err(format('select public.take_leave(%L, true)', :'late')) = 'TOO_LATE', 'ลาก่อนเรียน 1 วันไม่ได้');
select public.take_leave(:'a', false) as pre \gset
select pg_temp.check(:'pre'::jsonb ->> 'outcome' = 'right'
  and (select status = 'booked' from public.bookings where id = :'a'), 'ดูผลก่อนได้ โดยยังไม่เปลี่ยนอะไร');
select public.take_leave(:'a', true) as done \gset
select pg_temp.check(:'done'::jsonb = :'pre'::jsonb, 'ผลจริงตรงกับที่ดูก่อน');
select pg_temp.check((select status = 'cancelled' and left_at is not null and not forfeited from public.bookings where id = :'a')
  and pg_temp.state(:'k1', :'a') = 'open' and pg_temp.left_(:'p1') = 5, 'ลา 2 วันได้สิทธิ์ และสิทธิ์กันครั้งไว้');
select (select class_session_id from public.bookings where id = :'a') as sa \gset
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p1', :'sa')) = 'ON_LEAVE'
  and pg_temp.listed(:'p1', :'sa') is null, 'คลาสที่ลาแล้วจองกลับไม่ได้ และไม่อยู่ในรายการ');

select public.take_leave(:'b', true) as second \gset
select pg_temp.check(:'second'::jsonb ->> 'outcome' = 'lost' and pg_temp.right_of(:'b') is null
  and pg_temp.lost(:'p1') = 1 and pg_temp.left_(:'p1') = 5, 'ลาครั้งที่ 2 ของเดือน: ไม่ได้สิทธิ์ ครั้งนั้นหาย');
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'p1') = 1, 'ลาที่ไม่ได้สิทธิ์ยังเสียอยู่หลังงานกลางคืน');

-- ============ ชดเชย ============
select pg_temp.right_of(:'a') as ra \gset
select public.makeup_options(:'ra') as opts \gset
select pg_temp.check(jsonb_array_length(:'opts'::jsonb) > 0
  and not exists (select 1 from jsonb_array_elements(:'opts'::jsonb) e where e ->> 'id' = :'sa'), 'มีคลาสให้เลือก ไม่รวมคลาสที่ลา');
-- เลือกคลาสที่ยังลาได้ (อีก 2 วันขึ้นไป)
select (array_agg(e ->> 'id' order by e ->> 'class_date'))[1] as m1, (array_agg(e ->> 'id' order by e ->> 'class_date'))[2] as m2
  from jsonb_array_elements(:'opts'::jsonb) e where (e ->> 'class_date')::date >= pg_temp.today() + 2 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format('select public.book_makeup(%L, %L)', :'ra', :'m1')) = 'FORBIDDEN', 'ผู้ปกครองคนอื่นใช้สิทธิ์ไม่ได้');
select pg_temp.parent();
select public.book_makeup(:'ra', :'m1');
select pg_temp.check((select is_makeup and makeup_for_booking_id = :'a' and status = 'booked' from public.bookings
  where student_id = :'k1' and class_session_id = :'m1') and pg_temp.state(:'k1', :'a') = 'used' and pg_temp.left_(:'p1') = 5,
  'เลือกคลาสชดเชยแล้ว ครั้งคงเหลือจองไม่เปลี่ยน');
select pg_temp.check(pg_temp.err(format('select public.book_makeup(%L, %L)', :'ra', :'m2')) = 'RIGHT_USED', 'สิทธิ์ใช้ได้ครั้งเดียว');
select id as mk from public.bookings where student_id = :'k1' and class_session_id = :'m1' \gset
select pg_temp.teacher();
select public.cancel_booking(:'mk');
select pg_temp.check(pg_temp.state(:'k1', :'a') = 'open' and pg_temp.left_(:'p1') = 5, 'ครูยกเลิกคลาสชดเชย: สิทธิ์กลับมา');
select public.book_makeup(:'ra', :'m1');
select pg_temp.check((select is_makeup from public.bookings where id = :'mk'), 'จองคลาสชดเชยเดิมซ้ำหลังยกเลิกได้');
select pg_temp.parent();
select pg_temp.check((public.take_leave(:'mk', false) ->> 'outcome') in ('lost'), 'ลาคลาสชดเชย ไม่ได้สิทธิ์อีก');
reset role;
update public.class_sessions set class_date = pg_temp.today() - 30 where id = :'m1';
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'p1') = 2 and pg_temp.left_(:'p1') = 5, 'ไม่มาคลาสชดเชย: เสียรวมครั้งเดียว');

-- ============ หมดเวลา ============
select pg_temp.teacher();
select pg_temp.sell(:'k2', '8 ครั้ง / 30 วัน') as p2 \gset
select pg_temp.book(:'p2', 3) as e \gset
select public.take_leave(:'e', false) as ep \gset
select pg_temp.check(public.take_leave(:'e', true) = :'ep'::jsonb, 'ลาคลาสแรกของแพ็กที่ยังไม่เริ่ม: ผลจริงตรงกับที่ดูก่อน');
reset role;
update public.student_packages set starts_on = pg_temp.today() - 40, expires_on = pg_temp.today() - 11 where id = :'p2';
select pg_temp.teacher();
select pg_temp.check(pg_temp.state(:'k2', :'e') = 'expired'
  and pg_temp.err(format('select public.book_makeup(%L, %L)', pg_temp.right_of(:'e'), :'m2')) = 'RIGHT_EXPIRED',
  'สิทธิ์จากลาหมดเขต 7 วันหลังแพ็กหมด');
select pg_temp.check(pg_temp.lost(:'p2') = 0, 'ก่อนงานกลางคืน ครั้งยังถูกกันไว้');
select public.nightly_job();
select public.nightly_job();
select pg_temp.check(pg_temp.lost(:'p2') = 1 and pg_temp.state(:'k2', :'e') = 'expired', 'หลังงานกลางคืน สิทธิ์หมดเวลานับเป็นเสียครั้งเดียว');

-- ============ ใช้สิทธิ์หลังแพ็กหมด และเช็คชื่อได้ ============
select pg_temp.sell(:'k3', '8 ครั้ง / 30 วัน') as p3 \gset
select pg_temp.book(:'p3', 3) as f \gset
select public.take_leave(:'f', true);
reset role;
update public.student_packages set starts_on = pg_temp.today() - 31, expires_on = pg_temp.today() - 2 where id = :'p3';
select pg_temp.teacher();
select public.nightly_job();
select pg_temp.check((select status = 'expired' from public.student_packages where id = :'p3')
  and pg_temp.state(:'k3', :'f') = 'open', 'แพ็กหมดอายุแล้ว สิทธิ์ยังอยู่ถึงหมดเขต');
select pg_temp.sess(0) as today \gset
select public.book_makeup(pg_temp.right_of(:'f'), :'today');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'L3', now(), :'today') as ci \gset
select pg_temp.check(:'ci'::jsonb ->> 'status' = 'ok'
  and (select sessions_used = 1 from public.student_packages where id = :'p3'), 'เช็คชื่อคลาสชดเชยของแพ็กที่หมดอายุได้');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.void_attendance((:'ci'::jsonb ->> 'attendance_id')::uuid, 'เช็คผิดคน');
select pg_temp.check((select status = 'booked' and is_makeup from public.bookings where student_id = :'k3' and class_session_id = :'today')
  and (select sessions_used = 0 from public.student_packages where id = :'p3') and pg_temp.state(:'k3', :'f') = 'used',
  'ยกเลิกเช็คชื่อคลาสชดเชย: กลับเป็นจอง สิทธิ์ยังถือว่าใช้กับคลาสนั้น');
select pg_temp.teacher();

-- คลาสวันนี้ที่เริ่มไปแล้ว: ผู้ปกครองเลือกเป็นคลาสชดเชยไม่ได้
select pg_temp.kid('l7') as k7 \gset
insert into public.student_accounts (student_id, account_id) values (:'k7', 'a0000000-0000-0000-0000-000000000005');
select pg_temp.sell(:'k7', '8 ครั้ง / 30 วัน') as p7 \gset
select pg_temp.book(:'p7', 3) as s7 \gset
select public.take_leave(:'s7', true);
reset role;
insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  values ('b0000000-0000-0000-0000-000000000001', pg_temp.today(), '00:00', '00:30', 'basic') returning id as started \gset
select pg_temp.parent();
select pg_temp.check(not exists (select 1 from jsonb_array_elements(public.makeup_options(pg_temp.right_of(:'s7'))) e
  where e ->> 'id' = :'started'), 'ผู้ปกครองไม่เห็นคลาสวันนี้ที่เริ่มแล้ว');
select pg_temp.teacher();
select pg_temp.check(exists (select 1 from jsonb_array_elements(public.makeup_options(pg_temp.right_of(:'s7'))) e
  where e ->> 'id' = :'started'), 'ครูยังเลือกคลาสที่เริ่มแล้วให้ได้');

-- ย้ายสาขา: สิทธิ์ที่ค้างอยู่ตามแพ็กเกจไป
reset role;
insert into public.branches (id, code, name) values ('b0000000-0000-0000-0000-000000000002', 'LV2', 'สาขาสอง');
update public.student_packages set branch_id = 'b0000000-0000-0000-0000-000000000002' where id = :'p7';
select pg_temp.check((select r.branch_id = p.branch_id and r.branch_id <> 'b0000000-0000-0000-0000-000000000001'
  from public.makeup_rights r join public.student_packages p on p.id = r.package_id where p.id = :'p7'), 'ย้ายสาขาแล้วสิทธิ์ย้ายตาม');
select pg_temp.teacher();

-- ============ ครูให้สิทธิ์ ============
select pg_temp.sell(:'k4', '8 ครั้ง / 30 วัน') as p4 \gset
select pg_temp.book(:'p4', 1) as g, pg_temp.book(:'p4', -1) as h \gset
select public.nightly_job();
select pg_temp.check(pg_temp.left_(:'p4') = 6, 'ก่อนให้สิทธิ์ เหลือจอง 6');
select pg_temp.parent();
select pg_temp.check(pg_temp.err(format('select public.grant_makeup(%L, %L)', :'g', 'ป่วย')) = 'FORBIDDEN', 'ผู้ปกครองให้สิทธิ์ตัวเองไม่ได้');
select pg_temp.teacher();
select pg_temp.check(pg_temp.err(format('select public.grant_makeup(%L, %L)', :'g', '  ')) = 'REASON_REQUIRED', 'ต้องใส่เหตุผล');
select public.grant_makeup(:'g', 'ป่วยกะทันหัน');
select public.grant_makeup(:'h', 'มีใบรับรองแพทย์');
select pg_temp.check(pg_temp.lost(:'p4') = 0 and pg_temp.left_(:'p4') = 6 and pg_temp.state(:'k4', :'g') = 'open'
  and pg_temp.state(:'k4', :'h') = 'open', 'ให้สิทธิ์คลาสที่เลยเวลาลาและที่ขาดแล้ว: ครั้งไม่หาย และไม่กินโควตาลา');
select pg_temp.check(pg_temp.err(format('select public.grant_makeup(%L, %L)', :'h', 'ซ้ำ')) = 'ALREADY_GRANTED', 'ให้สิทธิ์ซ้ำไม่ได้');
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, status, created_by)
select branch_id, student_id, id, pg_temp.sess(-3), 'absent', 'a0000000-0000-0000-0000-000000000003'
  from public.student_packages where id = :'p4';
select id as oldabs from public.bookings where student_id = :'k4' and class_session_id = pg_temp.sess(-3) \gset
select pg_temp.check(pg_temp.err(format('select public.grant_makeup(%L, %L)', :'oldabs', 'ย้อนหลัง')) = 'NOT_ALLOWED',
  'การขาดเก่าที่ไม่ได้หักครั้ง ให้สิทธิ์ไม่ได้');

-- ============ แพ็กไม่จำกัด ============
select pg_temp.sell(:'k5', (select name from public.package_templates where sessions is null and class_types = '{basic}' limit 1)) as pu \gset
select pg_temp.book(:'pu', 3) as u \gset
select pg_temp.parent();
select public.take_leave(:'u', true) as ul \gset
select pg_temp.check(:'ul'::jsonb ->> 'outcome' = 'free' and pg_temp.right_of(:'u') is null
  and (select not forfeited and left_at is not null from public.bookings where id = :'u'), 'แพ็กไม่จำกัด: ลาได้ ไม่มีสิทธิ์และไม่เสียอะไร');

-- ============ แพ็ก 90 วัน: เดือนละ 1 ============
select pg_temp.teacher();
select pg_temp.sell(:'k5', (select name from public.package_templates where duration_days = 90 and class_types = '{basic}' and sessions is not null order by sessions limit 1)) as p9 \gset
reset role;
update public.student_packages set starts_on = pg_temp.today() - 25, expires_on = pg_temp.today() + 64 where id = :'p9';
select pg_temp.book(:'p9', 2) as n1, pg_temp.book(:'p9', 4) as n2, pg_temp.book(:'p9', 8) as n3 \gset
select pg_temp.teacher();
select pg_temp.check((public.take_leave(:'n1', true) ->> 'outcome') = 'right'
  and (public.take_leave(:'n2', true) ->> 'outcome') = 'lost'
  and (public.take_leave(:'n3', true) ->> 'outcome') = 'right', 'แพ็ก 90 วัน: ช่วง 30 วันใหม่ได้สิทธิ์ใหม่');
select pg_temp.check((select (e ->> 'deadline')::date = pg_temp.today() + 11 from jsonb_array_elements(public.makeup_list(:'k5')) e
  where e ->> 'booking_id' = :'n1'), 'สิทธิ์ของช่วงแรกหมดเขต 7 วันหลังช่วงนั้นจบ');

select pg_temp.check(not has_function_privilege('authenticated', 'public._right_deadline(uuid,date,text,uuid)', 'execute'), 'คำนวณหมดเขตเรียกจาก API ไม่ได้');
-- รายชื่อติดตาม: ลาไม่ใช่ "ไม่มา"
select pg_temp.kid('l6') as k6 \gset
select pg_temp.teacher();
select pg_temp.sell(:'k6', '8 ครั้ง / 30 วัน') as p6 \gset
update public.student_packages set paid_on = pg_temp.today() - 20 where id = :'p6';
select pg_temp.book(:'p6', -5) as old6 \gset
select pg_temp.check(exists (select 1 from public.follow_up_list() where student_id = :'k6'), 'ก่อนบันทึกลา อยู่ในรายชื่อติดตาม');
update public.bookings set status = 'cancelled', left_at = now() where id = :'old6';
select pg_temp.check(not exists (select 1 from public.follow_up_list() where student_id = :'k6'), 'ลาเมื่อ 5 วันก่อน ไม่ถือว่าหายไป');

set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check((select count(*) from public.makeup_rights) = 0, 'ผู้ปกครองคนอื่นไม่เห็นสิทธิ์');
select pg_temp.parent();
select pg_temp.check((select count(*) from public.makeup_rights) > 0
  and pg_temp.err('update public.makeup_rights set revoked_at = now()') in ('NO ERROR', 'permission denied for table makeup_rights')
  and (select count(*) from public.makeup_rights where revoked_at is not null) = 0, 'ผู้ปกครองเห็นของตัวเอง แก้ตรงไม่ได้');
rollback;
