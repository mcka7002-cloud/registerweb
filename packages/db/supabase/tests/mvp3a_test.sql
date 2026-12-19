-- ทดสอบ migration 20261206000001_mvp3a (ประเภทคลาส แพ็กเกจ นักเรียนเก่า QR ผู้ปกครอง ย้ายสาขา ผู้เรียนอายุ 20 ปีขึ้นไป)
-- สัญญางาน docs/mvp3a/contracts.md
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

-- 1 admin · 2 ครู BKK · 3 ครู BKK · 4 ครู TWO · 5–7 ผู้ปกครอง · 8 เครื่องเช็คชื่อ BKK · 9 เครื่องเช็คชื่อ TWO
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'teacher0@demo.test', '{"full_name":"ครูอีกคน"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}'),
  ('a0000000-0000-0000-0000-000000000008', 'kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}'),
  ('a0000000-0000-0000-0000-000000000009', 'kiosk2@demo.test', '{"full_name":"เครื่องเช็คชื่อ 2"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004');
update public.profiles set role = 'kiosk' where id in ('a0000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000009');
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id)
  select id, 'b0000000-0000-0000-0000-000000000001' from public.profiles
   where id in ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000008');
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000009', 'b0000000-0000-0000-0000-000000000002');

-- BKK มีแต่เบสิค · TWO มีเบสิค นักกีฬา พุมเซ่
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at, class_type, age_min, age_max) values
  ('c1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, '16:00', '17:30', 'basic', 4, 8),
  ('c1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 3, '16:00', '17:30', 'basic', null, null),
  ('c1000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 3, '17:30', '19:00', 'athletes', null, null),
  ('c1000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002', 6, '09:00', '10:30', 'poomsae', null, null);

create function pg_temp.sess(p_branch int, p_date date, p_time time, p_type public.class_type) returns uuid language sql as $$
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, p_date, p_time, p_time + interval '90 minutes', p_type)
  on conflict (branch_id, class_date, starts_at) do update set class_type = excluded.class_type returning id $$;
create function pg_temp.tpl(p_name text) returns uuid language sql stable as $$ select id from public.package_templates where name = p_name $$;
create function pg_temp.kid(p_branch int, p_name text) returns uuid language sql as $$
  insert into public.students (branch_id, code, first_name, last_name, birth_date, membership_expires_on)
  values (('b0000000-0000-0000-0000-00000000000' || p_branch)::uuid, upper(p_name), p_name, 'ทดสอบ', '2017-05-01', pg_temp.today() + 300)
  returning id $$;
create function pg_temp.sell(p_student uuid, p_name text) returns uuid language plpgsql as $$
begin
  perform public.sell_package(p_student, pg_temp.tpl(p_name), false, 'cash');
  return (select id from public.student_packages where student_id = p_student order by created_at desc limit 1);
end $$;
create function pg_temp.book(p_pkg uuid, variadic p_sessions uuid[]) returns text language plpgsql as $$
begin
  return public.book_sessions(p_pkg, p_sessions) ->> 'booked';
exception when others then return sqlerrm;
end $$;
create function pg_temp.scan(p_student uuid, p_session uuid) returns jsonb language sql as $$
  select public.record_checkin(gen_random_uuid(), s.branch_id, (select code from public.students where id = p_student), now(), s.id)
    from public.class_sessions s where s.id = p_session $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ============================================================
-- สิทธิ์เรียกฟังก์ชัน
-- ============================================================
select pg_temp.check((select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public.branch_teaches(uuid,public.class_type[])', 'public.branch_templates(uuid)', 'public.package_blocked_by(uuid,date)',
    'public.add_old_student(uuid,jsonb)', 'public.open_student_claim(uuid)', 'public.hide_student_claim(uuid)', 'public.kiosk_claim(uuid)',
    'public.claim_info(text)', 'public.claim_student(text,jsonb)', 'public.unlink_parent(uuid,uuid,boolean,text)',
    'public.move_student(uuid,uuid,boolean,text)', 'public.book_sessions(uuid,uuid[])', 'public.import_students(uuid,jsonb,boolean)']) f),
  'RPC ใหม่ grant ให้ authenticated เท่านั้น');
select pg_temp.check((select bool_and(not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public._import_rows(uuid,jsonb,boolean)', 'public._check_contacts(date,jsonb)', 'public._is_adult(date)',
    'public._fulfill_order(uuid)', 'public._create_package_order(uuid,uuid,boolean,public.order_status,public.payment_method,text)']) f),
  'ฟังก์ชันภายในเรียกจาก API ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select pg_temp.check((select count(*) = 0 from public.student_claims), 'อ่าน student_claims ตรงไม่ได้ แม้แต่ admin');
select pg_temp.check(pg_temp.err($q$insert into public.student_claims (student_id, token, created_by, expires_at)
  values (gen_random_uuid(), 'x', auth.uid(), now())$q$) like '%row-level security%', 'เขียน student_claims ตรงไม่ได้');

-- ============================================================
-- แพ็กเกจตามโปสเตอร์ และสาขาที่ขายได้
-- ============================================================
select pg_temp.check((select count(*) = 20 and bool_and(is_active) from public.package_templates), 'มีแพ็กเกจครบ 20 แบบ');
select pg_temp.check((select array_agg(weekly_limit order by sort_order) = array[1, 2, 3, null] from public.package_templates
  where class_types = '{basic}' and duration_days = 30), 'เบสิค 30 วัน: เพดาน 1, 2, 3 และไม่จำกัด');
select pg_temp.check((select bool_and(list_price > price and makeup_allowed = 3) and count(*) = 9 from public.package_templates where duration_days = 90), 'แพ็ก 90 วันมีราคาปกติ และชดเชย 3 ครั้ง');
select pg_temp.check((select sessions is null and weekly_limit = 5 from public.package_templates where name = 'นักกีฬา ไม่จำกัด / 30 วัน'), 'นักกีฬาบุฟเฟต์เพดาน 5 ครั้งต่อสัปดาห์');
select pg_temp.check((select bool_and(class_types = '{basic}') and count(*) = 8 from public.branch_templates('b0000000-0000-0000-0000-000000000001')), 'สาขาที่มีแต่เบสิคขายเฉพาะแพ็กเบสิค');
select pg_temp.check((select count(*) = 19 and bool_and(not 'run' = any (class_types)) from public.branch_templates('b0000000-0000-0000-0000-000000000002')), 'สาขาสองขายทุกแบบ ยกเว้นวิ่งเช้าที่ยังไม่มีคลาส');
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at, class_type) values
  ('c1000000-0000-0000-0000-000000000009', 'b0000000-0000-0000-0000-000000000002', 0, '06:30', '07:30', 'run');
select pg_temp.check((select count(*) = 20 from public.branch_templates('b0000000-0000-0000-0000-000000000002')), 'เพิ่มคลาสวิ่งเช้า แพ็กวิ่งเช้าขึ้นเอง');
update public.class_schedules set is_active = false where id = 'c1000000-0000-0000-0000-000000000009';
select pg_temp.check((select count(*) = 19 from public.branch_templates('b0000000-0000-0000-0000-000000000002')), 'ปิดคลาสวิ่งเช้า แพ็กวิ่งเช้าหายไป');
select pg_temp.check((select data -> 'new' ->> 'class_type' = 'run' from public.audit_logs where entity = 'class_schedules' and action = 'create_setting'
  and entity_id = 'c1000000-0000-0000-0000-000000000009'), 'เพิ่มคลาสมีประวัติพร้อมประเภท');
select pg_temp.check(pg_temp.err($q$update public.package_templates set class_types = '{}' where name = '4 ครั้ง / 30 วัน'$q$) like '%check constraint%'
  and pg_temp.err($q$update public.package_templates set list_price = 100 where name = '4 ครั้ง / 30 วัน'$q$) like '%package_templates_list_price%', 'แพ็กต้องมีอย่างน้อย 1 ประเภท และราคาปกติสูงกว่าราคาขาย');
reset role;

select pg_temp.kid(1, 'k1') as k1 \gset
select pg_temp.kid(2, 'k2') as k2 \gset
insert into public.student_accounts (student_id, account_id) values (:'k1', 'a0000000-0000-0000-0000-000000000005');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.sell_package(%L, %L, false, %L)', :'k1', pg_temp.tpl('นักกีฬา 4 ครั้ง / 30 วัน'), 'cash')) = 'CLASS_TYPE_UNAVAILABLE',
  'ขายแพ็กที่สาขาไม่มีคลาสไม่ได้');
select pg_temp.check((select bool_and(t ->> 'class_types' = '["basic"]') and count(*) = 8 and count(*) filter (where t ->> 'list_price' is not null) = 4
  from jsonb_array_elements(public.purchase_options(:'k1') -> 'templates') t), 'ตัวเลือกการซื้อ: เฉพาะแพ็กของสาขา มีประเภทและราคาปกติ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format('select public.request_package_purchase(%L, %L, false, %L, %L)', :'k1', pg_temp.tpl('เบสิค + นักกีฬา ไม่จำกัด / 30 วัน'), 'transfer',
  'a0000000-0000-0000-0000-000000000005/s.png')) = 'CLASS_TYPE_UNAVAILABLE', 'ผู้ปกครองซื้อแพ็กที่สาขาไม่มีคลาสไม่ได้');

-- ============================================================
-- ตารางเรียน → คลาส
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');   -- ตารางคลาสเป็นของเจ้าของ (MVP3b.3)
select public.generate_class_sessions('b0000000-0000-0000-0000-000000000001', pg_temp.wk(0, 0), pg_temp.wk(3, 6));
select pg_temp.check((select count(*) = 4 and bool_and(class_type = 'basic' and age_min = 4 and age_max = 8) from public.class_sessions
  where schedule_id = 'c1000000-0000-0000-0000-000000000001'), 'สร้างคลาส: ได้ประเภทและช่วงอายุจากตาราง');
update public.class_schedules set age_min = 9, age_max = null, capacity = 12 where id = 'c1000000-0000-0000-0000-000000000001';
select pg_temp.check((select bool_and(age_min = 9 and age_max is null and capacity = 12) from public.class_sessions where schedule_id = 'c1000000-0000-0000-0000-000000000001' and class_date >= pg_temp.today())
  and (select coalesce(bool_and(age_min = 4), true) from public.class_sessions where schedule_id = 'c1000000-0000-0000-0000-000000000001' and class_date < pg_temp.today()),
  'แก้ช่วงอายุและจำนวนรับในตาราง คลาสตั้งแต่วันนี้เปลี่ยนตาม คลาสที่ผ่านแล้วไม่เปลี่ยน');

-- ============================================================
-- จองคลาส
-- ============================================================
reset role;
select pg_temp.sess(2, pg_temp.wk(1, 0), '16:00', 'basic') as mon, pg_temp.sess(2, pg_temp.wk(1, 0), '17:30', 'athletes') as mon_a,
       pg_temp.sess(2, pg_temp.wk(1, 0), '19:00', 'basic') as mon2,
       pg_temp.sess(2, pg_temp.wk(1, 2), '16:00', 'basic') as wed, pg_temp.sess(2, pg_temp.wk(1, 2), '17:30', 'athletes') as wed_a,
       pg_temp.sess(2, pg_temp.wk(1, 5), '09:00', 'poomsae') as sat_p, pg_temp.sess(2, pg_temp.wk(1, 6), '10:30', 'basic') as sun,
       pg_temp.sess(2, pg_temp.wk(2, 0), '16:00', 'basic') as mon_n, pg_temp.sess(2, pg_temp.wk(2, 1), '16:00', 'basic') as tue_n,
       pg_temp.sess(2, pg_temp.wk(2, 2), '16:00', 'basic') as wed_n, pg_temp.sess(2, pg_temp.wk(1, 0), '16:30', 'basic') as mon_x \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.sell(:'k2', '8 ครั้ง / 30 วัน') as p8 \gset
select pg_temp.check((select class_types = '{basic}' and weekly_limit = 2 and not carried_over from public.student_packages where id = :'p8'), 'แพ็กที่ขายเก็บประเภทและเพดาน ณ วันขาย');
select pg_temp.check(pg_temp.book(:'p8', :'mon_a') = 'CLASS_TYPE_MISMATCH' and pg_temp.book(:'p8', :'sat_p') = 'CLASS_TYPE_MISMATCH', 'แพ็กเบสิคจองคลาสนักกีฬาหรือพุมเซ่ไม่ได้');
select pg_temp.check(pg_temp.book(:'p8', :'mon', :'mon_x') = 'TIME_OVERLAP', 'สองคลาสที่เวลาทับกันจองไม่ได้ (คำขอเดียวกัน)');
select pg_temp.check(pg_temp.book(:'p8', :'mon', :'wed', :'sun') = 'WEEKLY_LIMIT', 'เกินเพดานในคำขอเดียวกัน');
select pg_temp.check(pg_temp.book(:'p8', :'mon', :'sun', :'mon_n') = '3', 'อาทิตย์เป็นวันสุดท้ายของสัปดาห์ จันทร์ถัดไปเริ่มนับใหม่');
select pg_temp.check(pg_temp.book(:'p8', :'mon_x') = 'TIME_OVERLAP', 'เวลาทับกับที่จองไว้แล้วไม่ได้');
select pg_temp.check(pg_temp.book(:'p8', :'wed') = 'WEEKLY_LIMIT', 'สัปดาห์ที่จองครบแล้วจองเพิ่มไม่ได้');
select public.cancel_booking((select id from public.bookings where student_package_id = :'p8' and class_session_id = :'mon'));
select pg_temp.check(pg_temp.book(:'p8', :'mon2') = '1', 'ยกเลิกแล้ววันนั้นและสัปดาห์นั้นว่าง');
select pg_temp.check(pg_temp.book(:'p8', :'tue_n') = '1' and pg_temp.book(:'p8', :'wed_n') = 'WEEKLY_LIMIT', 'สัปดาห์ถัดไปมีเพดานของตัวเอง');
reset role;
update public.bookings set is_makeup = true where student_package_id = :'p8' and class_session_id = :'tue_n';
select pg_temp.check(pg_temp.book(:'p8', :'wed_n') = '1', 'คลาสชดเชยไม่นับในเพดาน');

-- แพ็กที่ขายก่อนรอบนี้: เบสิค ไม่มีเพดาน
select pg_temp.kid(2, 'k3') as k3 \gset
insert into public.student_packages (id, branch_id, student_id, name, price, sessions_total, duration_days, paid_on, must_start_by)
  values ('f0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', :'k3', 'แพ็กเดิม', 2500, 8, 30, pg_temp.today(), pg_temp.today() + 365);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.check(pg_temp.book('f0000000-0000-0000-0000-000000000003', :'mon', :'wed', :'sun', :'mon_n', :'tue_n', :'wed_n') = '6'
  and pg_temp.book('f0000000-0000-0000-0000-000000000003', :'wed_a') = 'CLASS_TYPE_MISMATCH', 'แพ็กที่ขายไปก่อน = เบสิค ไม่มีเพดานต่อสัปดาห์');
reset role;

-- บุฟเฟต์: หลายคลาสในวันเดียวได้ · รวมเบสิค + นักกีฬา · นักกีฬาสัปดาห์ละ 5
select pg_temp.kid(2, 'k4') as k4 \gset
select pg_temp.kid(2, 'k5') as k5 \gset
select array_agg(pg_temp.sess(2, pg_temp.wk(1, d), '20:30', 'athletes') order by d) as ath from generate_series(0, 6) d \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.sell(:'k4', 'เบสิค + นักกีฬา ไม่จำกัด / 30 วัน') as combo \gset
select pg_temp.check(pg_temp.book(:'combo', :'mon', :'mon_a', :'mon2') = '3' and pg_temp.book(:'combo', :'sat_p') = 'CLASS_TYPE_MISMATCH', 'บุฟเฟต์รวม: 3 คลาสในวันเดียวได้ พุมเซ่ไม่ได้');
select pg_temp.sell(:'k5', 'นักกีฬา ไม่จำกัด / 30 วัน') as abuf \gset
select pg_temp.check(public.book_sessions(:'abuf', (:'ath'::uuid[])[1:5]) ->> 'booked' = '5'
  and pg_temp.book(:'abuf', (:'ath'::uuid[])[6]) = 'WEEKLY_LIMIT', 'นักกีฬาบุฟเฟต์จองได้ 5 ครั้งต่อสัปดาห์ ครั้งที่ 6 ไม่ได้');

-- แก้ประเภทคลาสที่มีคนจองแล้ว
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err(format('update public.class_sessions set class_type = %L where id = %L', 'run', :'mon')) = 'SCHEDULE_BOOKED', 'เปลี่ยนประเภทคลาสที่มีคนจองด้วยแพ็กอื่นไม่ได้');
update public.class_sessions set schedule_id = 'c1000000-0000-0000-0000-000000000002' where id = :'wed';
select pg_temp.check(pg_temp.err($q$update public.class_schedules set class_type = 'poomsae' where id = 'c1000000-0000-0000-0000-000000000002'$q$) = 'SCHEDULE_BOOKED'
  and (select class_type = 'basic' from public.class_schedules where id = 'c1000000-0000-0000-0000-000000000002'), 'เปลี่ยนประเภทในตารางที่มีคนจองไม่ได้ และตารางไม่เปลี่ยน');
reset role;

-- ============================================================
-- ต่อแพ็กก่อนแพ็กเดิมหมด
-- ============================================================
select pg_temp.kid(2, 'k6') as k6 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.sell(:'k6', '4 ครั้ง / 30 วัน') as q1 \gset
select pg_temp.sell(:'k6', '4 ครั้ง / 30 วัน') as q2 \gset
select pg_temp.sell(:'k6', 'นักกีฬา 4 ครั้ง / 30 วัน') as qa \gset
select pg_temp.check(public.package_blocked_by(:'q2', pg_temp.today()) = :'q1' and public.package_blocked_by(:'q1', pg_temp.today()) is null
  and public.package_blocked_by(:'qa', pg_temp.today()) is null, 'แพ็กที่ต่อรอแพ็กเดิม · แพ็กนักกีฬาไม่ต้องรอแพ็กเบสิค');
select pg_temp.check(pg_temp.book(:'q2', :'mon') = 'PACKAGE_QUEUED', 'จองแพ็กใหม่ก่อนใช้แพ็กเดิมไม่ได้');
select pg_temp.check(pg_temp.book(:'qa', :'mon_a') = '1', 'แพ็กนักกีฬาจองได้เลย');
select pg_temp.check(pg_temp.book(:'q1', :'mon', :'mon_n') = '2' and pg_temp.book(:'q2', :'wed') = 'PACKAGE_QUEUED', 'แพ็กเดิมยังเหลือครั้งที่ไม่ได้จอง: แพ็กใหม่ยังรอ');
reset role;
select pg_temp.sess(2, pg_temp.wk(3, 0), '16:00', 'basic') as w3, pg_temp.sess(2, pg_temp.wk(4, 0), '16:00', 'basic') as w4,
       pg_temp.sess(2, pg_temp.wk(6, 0), '16:00', 'basic') as w6 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.check(pg_temp.book(:'q2', :'w6') = '1', 'วันหลังแพ็กเดิมหมดอายุจองแพ็กใหม่ได้');
select public.cancel_booking((select id from public.bookings where student_package_id = :'q2'));
select pg_temp.check(pg_temp.book(:'q1', :'w3', :'w4') = '2' and pg_temp.book(:'q2', :'wed') = '1', 'จองแพ็กเดิมครบทุกครั้งแล้ว จองแพ็กใหม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(public.package_blocked_by(:'q2', pg_temp.today()) is null, 'ครูสาขาอื่นถามไม่ได้คำตอบ');
reset role;
select pg_temp.kid(2, 'k7') as k7 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.sell(:'k7', '4 ครั้ง / 30 วัน') as v1 \gset
select pg_temp.sell(:'k7', '4 ครั้ง / 30 วัน') as v2 \gset
select public.request_void_document(d.id, 'ขายซ้ำ') from public.documents d join public.order_items i on i.order_id = d.order_id
  join public.student_packages p on p.order_item_id = i.id where p.id = :'v1';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.review_void_document(d.id, true, null) from public.documents d join public.order_items i on i.order_id = d.order_id
  join public.student_packages p on p.order_item_id = i.id where p.id = :'v1';
select pg_temp.check(public.package_blocked_by(:'v2', pg_temp.today()) is null and pg_temp.book(:'v2', :'mon') = '1', 'ยกเลิกใบเสร็จของแพ็กเดิมแล้ว แพ็กใหม่ไม่ต้องรอ');
reset role;
update public.student_packages set starts_on = pg_temp.today() - 40, expires_on = pg_temp.today() - 11 where id = :'q1';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(public.package_blocked_by(:'q2', pg_temp.today()) is null, 'แพ็กเดิมหมดอายุแล้ว (แม้งานทุกคืนยังไม่รัน) แพ็กใหม่ไม่ต้องรอ');

-- ============================================================
-- นับครั้งเพื่อสอบเฉพาะคลาสเบสิค
-- ============================================================
select pg_temp.kid(2, 'k8') as k8 \gset
select pg_temp.sess(2, pg_temp.today(), '16:00', 'basic') as t_b, pg_temp.sess(2, pg_temp.today(), '17:30', 'athletes') as t_a \gset
select pg_temp.sell(:'k8', 'เบสิค + นักกีฬา ไม่จำกัด / 30 วัน') as c8 \gset
select pg_temp.check(pg_temp.book(:'c8', :'t_b', :'t_a') = '2', 'จองคลาสวันนี้ทั้งสองประเภท');
select pg_temp.scan(:'k8', :'t_b') ->> 'status' as st_b \gset
select pg_temp.check(:'st_b' = 'ok' and (select exam_counter = 1 from public.students where id = :'k8'), 'เช็คชื่อเบสิค: นับเพื่อสอบ');
select pg_temp.scan(:'k8', :'t_a') ->> 'status' as st_a \gset
select pg_temp.check(:'st_a' = 'ok' and (select exam_counter = 1 from public.students where id = :'k8')
  and (select sessions_used = 2 from public.student_packages where id = :'c8'), 'เช็คชื่อนักกีฬา: ตัดครั้ง แต่ไม่นับเพื่อสอบ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.void_attendance((select id from public.attendances where student_id = :'k8' and class_session_id = :'t_a'), 'ทดสอบ');
select pg_temp.check((select exam_counter = 1 from public.students where id = :'k8'), 'ยกเลิกเช็คชื่อนักกีฬา: ตัวนับสอบไม่ลด');
select public.void_attendance((select id from public.attendances where student_id = :'k8' and class_session_id = :'t_b'), 'ทดสอบ');
select pg_temp.check((select exam_counter = 0 from public.students where id = :'k8')
  and (select starts_on is null and expires_on is null and sessions_used = 0 from public.student_packages where id = :'c8'), 'ยกเลิกเช็คชื่อเบสิค: ตัวนับลด แพ็กกลับเป็นยังไม่เริ่ม');

-- ============================================================
-- นำเข้านักเรียนเก่า
-- ============================================================
create function pg_temp.imp(p_row jsonb) returns jsonb language sql as $$
  select public.import_students('b0000000-0000-0000-0000-000000000001', jsonb_build_array('{"first_name":"เก่า","last_name":"หนึ่ง","birth_date":"2015-03-15"}'::jsonb || p_row), false) -> 'errors' $$;
grant execute on function pg_temp.imp(jsonb) to authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select pg_temp.check(pg_temp.imp('{}') = '[]', 'ไม่มีชื่ออังกฤษก็นำเข้าได้');
select pg_temp.check((select bool_and(e.got = e.want) from (values
   (pg_temp.imp('{"exam_count":"6x"}'), '[{"row":1,"field":"exam_count","code":"BAD_NUMBER"}]'::jsonb),
   (pg_temp.imp('{"sessions_left":"3"}'), '[{"row":1,"field":"package","code":"REQUIRED"}]'),
   (pg_temp.imp('{"package":"ไม่มีแพ็กนี้"}'), '[{"row":1,"field":"package","code":"BAD_PACKAGE"}]'),
   (pg_temp.imp('{"package":"นักกีฬา 4 ครั้ง / 30 วัน","sessions_left":"4"}'), '[{"row":1,"field":"package","code":"BAD_PACKAGE"}]'),
   (pg_temp.imp('{"package":"8 ครั้ง / 30 วัน"}'), '[{"row":1,"field":"sessions_left","code":"REQUIRED"}]'),
   (pg_temp.imp('{"package":"8 ครั้ง / 30 วัน","sessions_left":"0"}'), '[{"row":1,"field":"sessions_left","code":"BAD_NUMBER"}]'),
   (pg_temp.imp('{"package":"8 ครั้ง / 30 วัน","sessions_left":"9"}'), '[{"row":1,"field":"sessions_left","code":"BAD_NUMBER"}]'),
   (pg_temp.imp('{"package":"8 ครั้ง / 30 วัน","sessions_left":"3"}'), '[{"row":1,"field":"package_expires_on","code":"REQUIRED"}]'),
   (pg_temp.imp('{"package":"8 ครั้ง / 30 วัน","sessions_left":"8"}'), '[]'),
   (pg_temp.imp('{"package":"ไม่จำกัด / 30 วัน","sessions_left":"8"}'), '[{"row":1,"field":"sessions_left","code":"BAD_NUMBER"}]'),
   (pg_temp.imp(jsonb_build_object('package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', (pg_temp.today() - 1)::text)), '[{"row":1,"field":"package_expires_on","code":"BAD_DATE"}]'),
   (pg_temp.imp(jsonb_build_object('package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', (pg_temp.today() + 30)::text)), '[{"row":1,"field":"package_expires_on","code":"BAD_DATE"}]'),
   (pg_temp.imp(jsonb_build_object('package', ' 8  ครั้ง / 30 วัน ', 'sessions_left', '3', 'package_expires_on', (pg_temp.today() + 29)::text)), '[]')) e(got, want)),
  'ช่องใหม่ในไฟล์: ตรวจครบทุกแบบ');
select pg_temp.check((select public.import_students('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
    jsonb_build_object('code', 'OLD-1', 'first_name', 'เก่า', 'last_name', 'หนึ่ง', 'birth_date', '15/03/2558', 'belt', 'สายเหลือง 1', 'exam_count', '6',
      'package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', to_char(pg_temp.today() + 10, 'DD/MM/') || (extract(year from pg_temp.today() + 10)::int + 543)),
    jsonb_build_object('code', 'OLD-2', 'first_name', 'เก่า', 'last_name', 'สอง', 'birth_date', '2016-01-01')), true))
  = '{"total":2,"errors":[],"created":2}', 'นำเข้า 2 คน (ผลที่แอปได้เหมือนเดิม)');
reset role;
select id as old1 from public.students where code = 'OLD-1' \gset
select id as opkg from public.student_packages where student_id = :'old1' \gset
select pg_temp.check((select exam_counter = 6 and first_name_en is null and belt_rank_id = 1 from public.students where id = :'old1'), 'จำนวนครั้งก่อนสอบเข้ามาด้วย');
select pg_temp.check((select carried_over and price = 0 and order_item_id is null and sessions_total = 8 and sessions_used = 5 and weekly_limit = 2
  and expires_on = pg_temp.today() + 10 and starts_on = pg_temp.today() - 19 from public.student_packages where id = :'opkg')
  and not exists (select 1 from public.student_packages p join public.students s on s.id = p.student_id where s.code = 'OLD-2'), 'ยอดยกมา: เหลือ 3 จาก 8 ราคา 0 ไม่มีบิล');
select pg_temp.check((select data = '{"created":2,"carried":1}' from public.audit_logs where action = 'import_students'), 'ประวัติการนำเข้าบอกจำนวนยอดยกมา');

-- เช็คชื่อด้วยยอดยกมา แล้วยกเลิก: วันหมดอายุเดิมอยู่
select pg_temp.sess(1, pg_temp.today(), '18:00', 'basic') as b_now \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.book(:'opkg', :'b_now') as ob \gset
select pg_temp.scan(:'old1', :'b_now') ->> 'remaining' as orem \gset
select pg_temp.check(:'ob' = '1' and :'orem' = '2'
  and (select expires_on = pg_temp.today() + 10 from public.student_packages where id = :'opkg'), 'เช็คชื่อด้วยยอดยกมา: เหลือ 2 วันหมดอายุไม่เลื่อน');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.void_attendance((select id from public.attendances where student_id = :'old1'), 'ทดสอบ');
select pg_temp.check((select sessions_used = 5 and expires_on = pg_temp.today() + 10 and starts_on = pg_temp.today() - 19 from public.student_packages where id = :'opkg')
  and (select exam_counter = 6 from public.students where id = :'old1'), 'ยกเลิกเช็คชื่อครั้งแรกของยอดยกมา: กลับเป็นยอดที่ยกมา');

-- เพิ่มทีละคน
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(public.add_old_student('b0000000-0000-0000-0000-000000000001', '{"first_name":"ปลื้ม","birth_date":"99/99/2558"}')
  = '{"errors":[{"row":1,"field":"last_name","code":"REQUIRED"},{"row":1,"field":"birth_date","code":"BAD_DATE"}]}', 'เพิ่มทีละคน: ตรวจแบบเดียวกับไฟล์');
select (public.add_old_student('b0000000-0000-0000-0000-000000000001', jsonb_build_object('code', 'HACK', 'first_name', 'ปลื้ม', 'last_name', 'ตัวอย่าง', 'birth_date', '2015-03-15',
  'package', 'ไม่จำกัด / 30 วัน', 'package_expires_on', (pg_temp.today() + 5)::text)) ->> 'student_id') as plu \gset
select pg_temp.check((select code ~ '^S\d{5}$' and pdpa_consent_at is null and not publish_consent from public.students where id = :'plu')
  and (select sessions_total is null and carried_over from public.student_packages where student_id = :'plu'), 'ครูเพิ่มนักเรียนเก่า: ระบบตั้งรหัสเอง ยังไม่มีความยินยอม');
select pg_temp.check(pg_temp.err($q$select public.add_old_student('b0000000-0000-0000-0000-000000000002', '{}')$q$) = 'FORBIDDEN'
  and pg_temp.err($q$select public.import_students('b0000000-0000-0000-0000-000000000002', '[]', true)$q$) = 'FORBIDDEN'
  and pg_temp.err($q$select public.import_students('b0000000-0000-0000-0000-000000000001', '[]', true)$q$) = 'FORBIDDEN',
  'ครูเพิ่มที่สาขาอื่นไม่ได้ และนำเข้าทั้งไฟล์ไม่ได้ (เจ้าของเท่านั้น, MVP3b.3)');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err($q$select public.add_old_student('b0000000-0000-0000-0000-000000000001', '{"first_name":"x","last_name":"y","birth_date":"2015-01-01"}')$q$) = 'FORBIDDEN', 'ผู้ปกครองเพิ่มไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select actor_id = 'a0000000-0000-0000-0000-000000000003' and data ->> 'package' = 'ไม่จำกัด / 30 วัน' and data ? 'package_expires_on'
  from public.audit_logs where action = 'add_old_student' and entity_id = :'plu'), 'ประวัติบอกว่าใครใส่ยอดยกมาให้ใคร');
select pg_temp.check(not exists (select 1 from public.documents d join public.order_items i on i.order_id = d.order_id where i.student_id in (:'old1', :'plu'))
  and not exists (select 1 from public.sales_month(pg_temp.today(), 'b0000000-0000-0000-0000-000000000001', false)), 'ยอดยกมาไม่มีใบเสร็จและไม่อยู่ในยอดขาย');
reset role;

-- ============================================================
-- QR ให้ผู้ปกครอง
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.open_student_claim(%L)', :'plu')) = 'FORBIDDEN', 'ครูสาขาอื่นเปิด QR ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000008');
select pg_temp.check(pg_temp.err(format('select public.open_student_claim(%L)', :'plu')) = 'FORBIDDEN', 'เครื่องเช็คชื่อเปิด QR เองไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select (public.open_student_claim(:'plu') ->> 'token') as tok \gset
select pg_temp.check(:'tok' ~ '^[0-9a-f]{32}$' and public.open_student_claim(:'plu') ->> 'token' = :'tok', 'เปิดซ้ำได้ QR เดิม');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000008');
select pg_temp.check((select k ->> 'token' = :'tok' and k ->> 'name' = 'ปลื้ม' and k ->> 'adult' = 'false' from public.kiosk_claim('b0000000-0000-0000-0000-000000000001') k), 'เครื่องเช็คชื่อของสาขาเห็น QR');
select pg_temp.check(pg_temp.err($q$select public.kiosk_claim('b0000000-0000-0000-0000-000000000002')$q$) = 'FORBIDDEN', 'เครื่องเช็คชื่อดู QR ของสาขาอื่นไม่ได้');
select public.hide_student_claim(:'plu');
select pg_temp.check(public.kiosk_claim('b0000000-0000-0000-0000-000000000001') is null, 'ปิดบน iPad แล้วไม่แสดง');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.open_student_claim(:'plu');
select public.open_student_claim(:'old1');
select pg_temp.check(public.kiosk_claim('b0000000-0000-0000-0000-000000000001') ->> 'student_id' = :'old1', 'เปิดของอีกคน iPad แสดงคนล่าสุดคนเดียว');
select public.hide_student_claim(:'old1');
select pg_temp.check(public.kiosk_claim('b0000000-0000-0000-0000-000000000001') is null, 'ปิดแล้ว QR ของคนก่อนไม่กลับมา');

-- สัญญาณ push ให้เครื่องเช็คชื่อ (แทนการถามทุก 5 วินาที): ไม่มีข้อมูลในสัญญาณ และเฉพาะคนของสาขาฟังได้
reset role;  -- อ่าน realtime.messages ทั้งตาราง (RLS กรองตาม topic)
select pg_temp.check((select count(*) > 0 and bool_and(topic = 'kiosk-claim:b0000000-0000-0000-0000-000000000001' and event = 'changed' and payload = '{}'::jsonb and private)
  from realtime.messages), 'เปิด/ปิด QR ส่งสัญญาณไปช่องของสาขาเท่านั้น');
select count(*) as sent from realtime.messages \gset
select public.hide_student_claim(:'old1');
select pg_temp.check((select count(*) from realtime.messages) = :sent, 'ปิดซ้ำไม่มีอะไรเปลี่ยน ไม่ส่งสัญญาณ');
create function pg_temp.hears(p_user text, p_topic text) returns boolean language plpgsql as $$
declare n bigint;
begin
  perform pg_temp.as_user(p_user);
  perform set_config('realtime.topic', p_topic, true);
  set local role authenticated;
  select count(*) into n from realtime.messages;
  reset role;
  return n > 0;
end $$;
select pg_temp.check(pg_temp.hears('a0000000-0000-0000-0000-000000000008', 'kiosk-claim:b0000000-0000-0000-0000-000000000001'), 'เครื่องเช็คชื่อฟังช่องสาขาตัวเองได้');
select pg_temp.check(not pg_temp.hears('a0000000-0000-0000-0000-000000000009', 'kiosk-claim:b0000000-0000-0000-0000-000000000001'), 'เครื่องสาขาอื่นฟังไม่ได้');
select pg_temp.check(not pg_temp.hears('a0000000-0000-0000-0000-000000000005', 'kiosk-claim:b0000000-0000-0000-0000-000000000001'), 'ผู้ปกครองฟังไม่ได้');
select pg_temp.check(not pg_temp.hears('a0000000-0000-0000-0000-000000000008', 'kiosk-claim:not-a-uuid'), 'ชื่อช่องผิดรูปแบบ ไม่ได้และไม่ error');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;

-- ผู้ปกครองสแกน
select pg_temp.check(pg_temp.err(format('select public.claim_student(%L, %L)', :'tok', '{}')) = 'FORBIDDEN', 'บัญชีครูเชื่อมเป็นผู้ปกครองไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check((select i = '{"name":"ปลื้ม ตัวอย่าง","nickname":null,"branch":"สาขาหลัก","belt_rank_id":0,"adult":false,"needs_names":true,"needs_consent":true}'
  from public.claim_info(:'tok') i), 'ก่อนยืนยันเห็นแค่ชื่อ สาขา สาย ไม่มีวันเกิดหรือข้อมูลสุขภาพ');
select pg_temp.check(pg_temp.err($q$select public.claim_info('00000000000000000000000000000000')$q$) = 'CLAIM_INVALID', 'รหัสมั่ว CLAIM_INVALID');
create function pg_temp.claim(p_token text, p_patch jsonb) returns text language plpgsql as $$
begin
  return public.claim_student(p_token, '{"first_name_en":"Pluem","last_name_en":"Tuayang","nickname":"ปลื้ม","guardian":{"full_name":"คุณพ่อ ตัวอย่าง","relation":"พ่อ","phones":["081-111-2222"]},
    "medical_notes":"แพ้ถั่ว","pdpa":true,"health":true,"publish":false,"version":"2026-12"}'::jsonb || p_patch) ->> 'student_id';
exception when others then return sqlerrm;
end $$;
select pg_temp.check((select bool_and(g = w) from (values
   (pg_temp.claim(:'tok', '{"first_name_en":" "}'), 'FIELDS_REQUIRED'), (pg_temp.claim(:'tok', '{"guardian":null}'), 'GUARDIAN_REQUIRED'),
   (pg_temp.claim(:'tok', '{"guardian":{"full_name":"ก","relation":"พ่อ","phones":[""]}}'), 'GUARDIAN_REQUIRED'),
   (pg_temp.claim(:'tok', '{"pdpa":false}'), 'PDPA_REQUIRED'), (pg_temp.claim(:'tok', '{"health":false}'), 'HEALTH_CONSENT_REQUIRED')) t(g, w)), 'กรอกไม่ครบ: บอกเหตุผลแต่ละแบบ และ QR ยังไม่ถูกใช้');
reset role;
select count(*) as sent from realtime.messages \gset
set local role authenticated;
select pg_temp.claim(:'tok', '{}') as cl1 \gset
reset role;
select pg_temp.check((select count(*) from realtime.messages) = :sent + 1, 'ผู้ปกครองสแกน: ส่งสัญญาณให้เครื่องเช็คชื่อ');
set local role authenticated;
select pg_temp.check(:'cl1' = :'plu', 'ผู้ปกครองเชื่อมสำเร็จ ' || :'cl1');
select pg_temp.check((select first_name_en = 'Pluem' and nickname = 'ปลื้ม' and medical_notes = 'แพ้ถั่ว' and pdpa_consent_at is not null and health_consent_at is not null and not publish_consent
  from public.students where id = :'plu'), 'ผู้ปกครองเห็นลูก และข้อมูลที่กรอกอยู่ในระบบ');
select pg_temp.check((select string_agg(kind || granted, ',' order by kind) = 'healthtrue,pdpatrue,publishfalse' and bool_and(version = '2026-12' and given_by = auth.uid())
  from public.consent_log where student_id = :'plu'), 'เก็บความยินยอมครบ 3 เรื่องพร้อมรุ่น');
select pg_temp.check((select full_name = 'คุณพ่อ ตัวอย่าง' and phones = array['0811112222'] and account_id = auth.uid() from public.guardians where student_id = :'plu'), 'เพิ่มผู้ปกครองพร้อมเบอร์');
select pg_temp.check(pg_temp.claim(:'tok', '{}') = 'CLAIM_INVALID' and pg_temp.err(format('select public.claim_info(%L)', :'tok')) = 'CLAIM_INVALID', 'QR ใช้ได้ครั้งเดียว');
-- ผู้ปกครองคนที่ 2 ไม่แก้ความยินยอมของคนแรก
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select (public.open_student_claim(:'plu') ->> 'token') as tok2 \gset
select pg_temp.check(:'tok2' <> :'tok', 'ใช้ไปแล้วเปิดใหม่ได้รหัสใหม่');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check(pg_temp.claim(:'tok2', '{}') = 'ALREADY_LINKED', 'คนเดิมสแกนอีกครั้ง ALREADY_LINKED');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(not (public.claim_info(:'tok2') ->> 'needs_consent')::boolean and not (public.claim_info(:'tok2') ->> 'needs_names')::boolean, 'คนที่ 2 ไม่ต้องกรอกซ้ำ');
select pg_temp.claim(:'tok2', '{"pdpa":false,"health":false,"medical_notes":"อื่น","nickname":"เปลี่ยน","publish":true,"guardian":{"full_name":"คนอื่น","relation":"ป้า","phones":["0899999999"]}}') as cl2 \gset
select pg_temp.check(:'cl2' = :'plu'
  and (select medical_notes = 'แพ้ถั่ว' and nickname = 'ปลื้ม' and not publish_consent and health_consent_at is not null from public.students where id = :'plu')
  and (select count(*) = 3 from public.consent_log where student_id = :'plu') and (select count(*) = 2 from public.guardians where student_id = :'plu'), 'คนที่ 2 ไม่แก้ข้อมูลและความยินยอมเดิม');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(pg_temp.err(format('select public.open_student_claim(%L)', :'plu')) = 'ACCOUNT_LIMIT', 'ครบ 2 บัญชีแล้วเปิด QR ไม่ได้');

-- สแกนผิดคน
select pg_temp.check(pg_temp.err(format('select public.unlink_parent(%L, %L, true, %L)', :'plu', 'a0000000-0000-0000-0000-000000000007', ' ')) = 'REASON_REQUIRED'
  and pg_temp.err(format('select public.unlink_parent(%L, %L, true, %L)', :'plu', 'a0000000-0000-0000-0000-000000000005', 'x')) = 'NOT_LINKED', 'ยกเลิกการเชื่อม: ต้องมีเหตุผล และต้องเชื่อมอยู่จริง');
select public.unlink_parent(:'plu', 'a0000000-0000-0000-0000-000000000007', true, 'สแกนแทนกัน');
select pg_temp.check((select medical_notes = 'แพ้ถั่ว' and health_consent_at is not null and nickname = 'ปลื้ม' from public.students where id = :'plu')
  and (select count(*) = 1 from public.guardians where student_id = :'plu'), 'เอาคนที่ 2 ออก: ข้อมูลที่คนแรกให้ไว้ยังอยู่');
select public.unlink_parent(:'plu', 'a0000000-0000-0000-0000-000000000006', true, 'สแกนผิดคน');
select pg_temp.check((select medical_notes is null and health_consent_at is null and pdpa_consent_at is null and nickname is null and first_name_en is null from public.students where id = :'plu')
  and not exists (select 1 from public.guardians where student_id = :'plu')
  and (select string_agg(kind || granted, ',' order by kind) = 'healthfalse,pdpafalse,publishfalse' from (select distinct on (kind) kind, granted from public.consent_log where student_id = :'plu' order by kind, id desc) l),
  'สแกนผิดคน: ข้อมูลและความยินยอมที่คนนั้นให้ไว้ถูกลบ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check(not exists (select 1 from public.students where id = :'plu'), 'คนที่ถูกยกเลิกไม่เห็นเด็กแล้ว');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select (public.open_student_claim(:'plu') ->> 'token') as tok3 \gset
reset role;
update public.student_claims set expires_at = now() - interval '1 second' where token = :'tok3';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
set local role authenticated;
select pg_temp.check(pg_temp.claim(:'tok3', '{}') = 'CLAIM_INVALID', 'QR หมดอายุใช้ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(public.open_student_claim(:'plu') ->> 'token' <> :'tok3', 'หมดอายุแล้วเปิดใหม่ได้');
-- เหตุผลอื่น: เก็บข้อมูลไว้ · ผู้ปกครองที่โรงเรียนมีเบอร์อยู่แล้วไม่ซ้ำแถว
reset role;
insert into public.guardians (student_id, full_name, relation, phones) values (:'old1', 'มาลี ตัวอย่าง', 'แม่', array['0800000000']);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select (public.open_student_claim(:'old1') ->> 'token') as tok4 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.claim(:'tok4', '{"guardian":{"full_name":"มาลี","relation":"แม่","phones":["080-000-0000"]}}') as cl4 \gset
select pg_temp.check(:'cl4' = :'old1'
  and (select count(*) = 1 and bool_and(account_id = auth.uid() and full_name = 'มาลี ตัวอย่าง') from public.guardians where student_id = :'old1'), 'เบอร์ที่โรงเรียนมีอยู่แล้ว: ใช้แถวเดิม');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.unlink_parent(:'old1', 'a0000000-0000-0000-0000-000000000006', false, 'เปลี่ยนบัญชี Google');
select pg_temp.check((select medical_notes = 'แพ้ถั่ว' and first_name_en = 'Pluem' and pdpa_consent_at is not null from public.students where id = :'old1')
  and (select account_id is null from public.guardians where student_id = :'old1'), 'เหตุผลอื่น: ข้อมูลสุขภาพและความยินยอมยังอยู่');

-- ============================================================
-- ใครติดต่อได้ (ฟอร์มสมัคร)
-- ============================================================
create function pg_temp.reg(p jsonb) returns text language plpgsql as $$
begin
  insert into public.registrations (branch_id, account_id, payload, pdpa_consent)
  values ('b0000000-0000-0000-0000-000000000001', auth.uid(), '{"first_name":"ก","last_name":"ข","first_name_en":"A","last_name_en":"B"}'::jsonb || p, true);
  return 'ok';
exception when others then return sqlerrm;
end $$;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((select bool_and(g = w) from (values
   (pg_temp.reg('{}'), 'FIELDS_REQUIRED'), (pg_temp.reg('{"birth_date":"2017-01-01"}'), 'GUARDIAN_REQUIRED'),
   (pg_temp.reg('{"birth_date":"2017-01-01","guardians":[{"full_name":"แม่","relation":"แม่","phones":[]}]}'), 'GUARDIAN_REQUIRED'),
   (pg_temp.reg('{"birth_date":"2017-01-01","guardians":[{"full_name":"แม่","relation":"แม่","phones":["0812345678"]},{"full_name":"พ่อ","relation":"พ่อ","phones":["0812345679"]}]}'), 'ok'),
   (pg_temp.reg('{"birth_date":"1997-01-01","phone":"0812345678"}'), 'EMERGENCY_REQUIRED'),
   (pg_temp.reg('{"birth_date":"1997-01-01","emergency_name":"เอ","emergency_phone":"0812345670"}'), 'EMERGENCY_REQUIRED'),
   (pg_temp.reg('{"birth_date":"1997-01-01","phone":"0812345678","emergency_name":"เอ","emergency_phone":"0812345670"}'), 'ok'),
   (pg_temp.reg(jsonb_build_object('birth_date', (pg_temp.today() - interval '20 years')::date)), 'EMERGENCY_REQUIRED'),
   (pg_temp.reg(jsonb_build_object('birth_date', (pg_temp.today() - interval '20 years')::date + 1)), 'GUARDIAN_REQUIRED')) t(g, w)), 'เด็กต้องมีผู้ปกครอง · ครบ 20 ปีวันนี้ต้องมีเบอร์ตัวเองและผู้ติดต่อฉุกเฉิน');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(pg_temp.err($q$select public.approve_registration((select id from public.registrations where payload ->> 'birth_date' = '2017-01-01'), '{"guardians":[]}')$q$) = 'GUARDIAN_REQUIRED'
  and pg_temp.err($q$select public.approve_registration((select id from public.registrations where payload ->> 'birth_date' = '1997-01-01'), '{"emergency_phone":""}')$q$) = 'EMERGENCY_REQUIRED', 'ตอนอนุมัติก็เอาผู้ปกครองของเด็ก หรือผู้ติดต่อฉุกเฉินของผู้ใหญ่ออกไม่ได้');
select (public.approve_registration((select id from public.registrations where payload ->> 'birth_date' = '1997-01-01'), '{}') ->> 'student_id') as adult \gset
select pg_temp.check((select phone = '0812345678' and emergency_name = 'เอ' and emergency_phone = '0812345670' from public.students where id = :'adult')
  and not exists (select 1 from public.guardians where student_id = :'adult'), 'อนุมัติผู้ใหญ่: เก็บเบอร์ตัวเองและผู้ติดต่อฉุกเฉิน ไม่มีผู้ปกครอง');
select (public.approve_registration((select id from public.registrations where payload ->> 'birth_date' = '2017-01-01'), '{}') ->> 'student_id') as twog \gset
select pg_temp.check((select string_agg(full_name, ',' order by sort_order) = 'แม่,พ่อ' from public.guardians where student_id = :'twog'), 'อนุมัติแล้วเก็บผู้ปกครองทั้ง 2 คน');
select public.update_student(:'adult', '{"phone":"0899999999"}');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select data = '{"changes":{"phone":true}}' from public.audit_logs where action = 'update' and entity_id = :'adult'), 'แก้เบอร์โทร: ประวัติไม่เก็บเบอร์');

-- ============================================================
-- ย้ายสาขา
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as m1 \gset
select pg_temp.check(pg_temp.book(:'m1', (select id from public.class_sessions where schedule_id = 'c1000000-0000-0000-0000-000000000001' and class_date = pg_temp.wk(1, 0))) = '1', 'จองคลาสที่สาขาเดิม');
select pg_temp.check(pg_temp.err(format('select public.move_student(%L, %L, true, %L)', :'k1', 'b0000000-0000-0000-0000-000000000002', 'ย้ายบ้าน')) = 'FORBIDDEN', 'ครูย้ายไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.move_student(%L, %L, true, %L)', :'k1', 'b0000000-0000-0000-0000-000000000002', 'ย้ายบ้าน')) = 'FORBIDDEN', 'ครูสาขาย้ายไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select bool_and(pg_temp.err(format('select public.move_student(%L, %L, %L, %L)', :'k1', t.b, t.p, t.r)) = t.w) from (values
   ('b0000000-0000-0000-0000-000000000002', false, 'ย้ายบ้าน', 'PACKAGE_ACTIVE'), ('b0000000-0000-0000-0000-000000000002', true, ' ', 'REASON_REQUIRED'),
   ('b0000000-0000-0000-0000-000000000001', true, 'ย้ายบ้าน', 'SAME_BRANCH')) t(b, p, r, w)), 'ยังมีแพ็กเหลือ ไม่มีเหตุผล หรือสาขาเดิม: ไม่ให้ย้าย');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select public.request_package_purchase(:'k1', pg_temp.tpl('4 ครั้ง / 30 วัน'), false, 'transfer', 'a0000000-0000-0000-0000-000000000005/m.png') ->> 'order_id' as slip \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err(format('select public.move_student(%L, %L, true, %L)', :'k1', 'b0000000-0000-0000-0000-000000000002', 'ย้ายบ้าน')) = 'ORDER_PENDING', 'มีสลิปรอตรวจ: ไม่ให้ย้าย');
select public.review_order(:'slip', false, 'ยอดไม่ตรง');
select pg_temp.check(public.move_student(:'k1', 'b0000000-0000-0000-0000-000000000002', true, 'ย้ายบ้าน') = '{"cancelled":1,"packages":1}', 'ย้ายทั้งคอร์สได้');
select pg_temp.check((select branch_id = 'b0000000-0000-0000-0000-000000000002' and code = 'K1' and membership_expires_on = pg_temp.today() + 300 from public.students where id = :'k1')
  and (select branch_id = 'b0000000-0000-0000-0000-000000000002' from public.student_packages where id = :'m1')
  and (select bool_and(status = 'cancelled') from public.bookings where student_id = :'k1'), 'แพ็กไปด้วย คลาสเดิมถูกยกเลิก รหัสและสมาชิกเหมือนเดิม');
select pg_temp.check((select data = '{"from_branch":"b0000000-0000-0000-0000-000000000001","to_branch":"b0000000-0000-0000-0000-000000000002","reason":"ย้ายบ้าน","moved_packages":1,"cancelled":1}'
  and actor_id = auth.uid() from public.audit_logs where action = 'move_student'), 'ประวัติบอกว่าใครย้าย จากไหนไปไหน เพราะอะไร');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(not exists (select 1 from public.students where id = :'k1') and exists (select 1 from public.bookings where student_id = :'k1')
  and exists (select 1 from public.documents d join public.order_items i on i.order_id = d.order_id where i.student_id = :'k1'), 'ครูสาขาเดิมไม่เห็นนักเรียน แต่รายชื่อคลาสเก่าและใบเสร็จยังครบ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(pg_temp.book(:'m1', :'mon') = '1', 'ครูสาขาใหม่จองด้วยแพ็กเดิมได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err(format('select public.move_student(%L, %L, true, %L)', :'k5', 'b0000000-0000-0000-0000-000000000001', 'ย้ายบ้าน')) = 'CLASS_TYPE_UNAVAILABLE'
  and (select branch_id = 'b0000000-0000-0000-0000-000000000002' from public.students where id = :'k5'), 'แพ็กนักกีฬาย้ายไปสาขาที่ไม่มีคลาสนักกีฬาไม่ได้');
reset role;
update public.student_packages set sessions_used = sessions_total where student_id = :'k2';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select public.move_student(:'k2', 'b0000000-0000-0000-0000-000000000001', false, 'เรียนหมดแล้ว') ->> 'packages' as mp \gset
select pg_temp.check(:'mp' = '0'
  and (select branch_id = 'b0000000-0000-0000-0000-000000000002' from public.student_packages where id = :'p8'), 'เรียนคอร์สเดิมหมดแล้วย้ายได้เลย แพ็กเก่าอยู่ที่สาขาเดิม');
reset role;

-- เช็คชื่อวันนี้แล้วย้าย แล้วยกเลิกการเช็คชื่อ: ครั้งกลับเข้าแพ็ก แต่ไม่เหลือที่จองค้างที่สาขาเดิม
select pg_temp.kid(1, 'k9') as k9 \gset
select pg_temp.sess(1, pg_temp.today(), '20:00', 'basic') as t_k9 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k9', '8 ครั้ง / 30 วัน') as m9 \gset
select pg_temp.book(:'m9', :'t_k9') as b9 \gset
select pg_temp.scan(:'k9', :'t_k9') ->> 'status' as s9 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.move_student(:'k9', 'b0000000-0000-0000-0000-000000000002', true, 'ย้ายบ้าน') ->> 'cancelled' as c9 \gset
select public.void_attendance((select id from public.attendances where student_id = :'k9'), 'สแกนผิดคน');
select pg_temp.check(:'b9' = '1' and :'s9' = 'ok' and :'c9' = '0'
  and (select status = 'cancelled' from public.bookings where student_id = :'k9')
  and (select sessions_used = 0 and starts_on is null from public.student_packages where id = :'m9'), 'ยกเลิกเช็คชื่อของสาขาเดิมหลังย้าย: คืนครั้ง ไม่กลับมาเป็นจองที่สาขาเดิม');
reset role;

rollback;
