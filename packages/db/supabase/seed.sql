-- Seed สำหรับ local dev + demo เท่านั้น (supabase db reset รันไฟล์นี้หลัง migrations)
-- ผู้ใช้ทดสอบ (local เท่านั้น) รหัสผ่านเดียวกันทุกคน: Demo#2026
--   admin@demo.test · admin2@demo.test (อนุมัติยกเลิกใบเสร็จที่ admin ขอ) · teacher@demo.test · parent@demo.test · kiosk@demo.test
--   newparent@demo.test (ผู้ปกครองที่ยังไม่มีนักเรียนในบัญชี: หน้า M1b และสแกน QR เชื่อมกับลูก) · teacher2@demo.test (ครูสาขาสอง)
-- ห้ามใช้ไฟล์นี้กับฐานข้อมูล production

-- ---------- สาขา ----------
-- เลขผู้เสียภาษีเดโม 0999999999999 ไม่ใช่เลขจริง (ให้ใบเสร็จเดโมครบทุกช่อง)
insert into public.branches (id, code, name, address, tax_id, legal_name, tax_branch_code) values
  ('11111111-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก', 'กรุงเทพมหานคร', '0999999999999', 'บริษัท ตัวอย่าง จำกัด', '00000'),
  ('11111111-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง', 'กรุงเทพมหานคร', '0999999999999', 'บริษัท ตัวอย่าง จำกัด', '00001');
-- ช่องทางชำระเงินเดโม: เลขพร้อมเพย์ 0000000000 ไม่ใช่บัญชีจริง ห้ามโอนเงินจริง
insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account) values
  ('11111111-0000-0000-0000-000000000001', true, true, 7, '0000000000', 'บัญชีเดโม (ไม่ใช่บัญชีจริง) ธนาคารตัวอย่าง 000-0-00000-0'),
  ('11111111-0000-0000-0000-000000000002', true, true, 7, '0000000000', 'บัญชีเดโม (ไม่ใช่บัญชีจริง) ธนาคารตัวอย่าง 000-0-00000-0');
-- #117: สาขาหลักเปิด "เพิ่มนักเรียนเดิม" ที่คีออส (สาขาสองปิด ไว้ลองสวิตช์)
update public.branch_settings set old_student_kiosk_enabled = true where branch_id = '11111111-0000-0000-0000-000000000001';

-- ตารางคลาสประจำสัปดาห์ (0 = อาทิตย์) · สาขาหลักมีแต่เบสิค: จ./พ./ศ. 17:00–18:00 ทุกวัย · ส. 10:00–11:00 อายุ 4–8 ปี
-- สาขาสองมีครบทุกประเภท (แบบ JAS Green Village) จึงขายแพ็กเกจได้ทุกแบบ
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity, class_type, age_min, age_max) values
  ('11111111-0000-0000-0000-000000000001', 1, '17:00', '18:00', 30, 'basic', null, null),
  ('11111111-0000-0000-0000-000000000001', 3, '17:00', '18:00', 30, 'basic', null, null),
  ('11111111-0000-0000-0000-000000000001', 3, '18:15', '19:15', 30, 'basic', null, null),
  ('11111111-0000-0000-0000-000000000001', 5, '17:00', '18:00', 30, 'basic', null, null),
  ('11111111-0000-0000-0000-000000000001', 6, '10:00', '11:00', 30, 'basic', 4, 8),
  ('11111111-0000-0000-0000-000000000002', 3, '16:00', '17:30', 20, 'basic', null, null),
  ('11111111-0000-0000-0000-000000000002', 3, '17:30', '19:00', 15, 'athletes', null, null),
  ('11111111-0000-0000-0000-000000000002', 5, '17:30', '19:00', 15, 'athletes', null, null),
  ('11111111-0000-0000-0000-000000000002', 6, '09:00', '10:30', null, 'poomsae', null, null),
  ('11111111-0000-0000-0000-000000000002', 6, '10:30', '12:00', 20, 'basic', 4, 8),
  ('11111111-0000-0000-0000-000000000002', 6, '14:30', '16:00', 20, 'basic', 9, null),
  ('11111111-0000-0000-0000-000000000002', 0, '06:30', '07:30', null, 'run', null, null);

-- ---------- ผู้ใช้ทดสอบ (auth.users + auth.identities · trigger สร้าง profiles) ----------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('Demo#2026', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name), now(), now(),
       '', '', '', ''
  from (values
    ('22222222-0000-0000-0000-000000000001'::uuid, 'admin@demo.test', 'เจ้าของ ทดสอบ'),
    ('22222222-0000-0000-0000-000000000003'::uuid, 'teacher@demo.test', 'ครูสมชาย ทดสอบ'),
    ('22222222-0000-0000-0000-000000000004'::uuid, 'parent@demo.test', 'คุณแม่ ทดสอบ'),
    ('22222222-0000-0000-0000-000000000005'::uuid, 'kiosk@demo.test', 'เครื่องเช็คชื่อ สาขาหลัก'),
    ('22222222-0000-0000-0000-000000000006'::uuid, 'newparent@demo.test', 'คุณพ่อ บัญชีใหม่'),
    ('22222222-0000-0000-0000-000000000007'::uuid, 'admin2@demo.test', 'เจ้าของคนที่สอง ทดสอบ'),
    ('22222222-0000-0000-0000-000000000008'::uuid, 'teacher2@demo.test', 'ครูสมหญิง ทดสอบ')
  ) as u(id, email, full_name);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
  from auth.users u where u.email like '%@demo.test';

update public.profiles set role = 'admin' where id in ('22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000007');
update public.profiles set role = 'teacher' where id in ('22222222-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000008');
update public.profiles set role = 'kiosk' where id = '22222222-0000-0000-0000-000000000005';
insert into public.profile_branches (profile_id, branch_id)
select id, '11111111-0000-0000-0000-000000000001' from public.profiles
 where id in ('22222222-0000-0000-0000-000000000001',
              '22222222-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000005');
insert into public.profile_branches (profile_id, branch_id) values
  ('22222222-0000-0000-0000-000000000008', '11111111-0000-0000-0000-000000000002');
insert into public.teachers (profile_id, employment_status, daily_rate) values
  ('22222222-0000-0000-0000-000000000003', 'probation', 600), ('22222222-0000-0000-0000-000000000008', 'probation', 600);

-- ---------- คลาสสัปดาห์นี้และสัปดาห์หน้า (จันทร์ของสัปดาห์นี้ + 13 วัน) ----------
insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, capacity, class_type, age_min, age_max)
select cs.branch_id, cs.id, d::date, cs.starts_at, cs.ends_at, cs.capacity, cs.class_type, cs.age_min, cs.age_max
  from public.class_schedules cs
 cross join generate_series(date_trunc('week', (now() at time zone 'Asia/Bangkok')::date),
                            date_trunc('week', (now() at time zone 'Asia/Bangkok')::date) + interval '13 days',
                            interval '1 day') d
 where cs.is_active and extract(dow from d) = cs.weekday
on conflict (branch_id, class_date, starts_at) do nothing;

-- Redesign 09: วันนี้มีคลาสเสมอ 2 รอบ (เครื่องเช็คชื่อ K1 คลาสตอนนี้ และ K1c เช็คชื่อเข้าคลาสอื่น) ไม่ว่าวันไหนของสัปดาห์
-- MVP3a: สาขาสองมีเบสิคและนักกีฬาวันนี้เสมอ (ทดสอบว่านับครั้งเพื่อสอบเฉพาะเบสิค)
insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, capacity, class_type)
select t.b::uuid, (now() at time zone 'Asia/Bangkok')::date, t.s, t.e, t.c, t.k::public.class_type
  from (values ('11111111-0000-0000-0000-000000000001', time '15:30', time '16:30', 30, 'basic'),
               ('11111111-0000-0000-0000-000000000001', time '17:00', time '18:00', 30, 'basic'),
               ('11111111-0000-0000-0000-000000000002', time '16:00', time '17:30', 20, 'basic'),
               ('11111111-0000-0000-0000-000000000002', time '17:30', time '19:00', 15, 'athletes')) t(b, s, e, c, k)
on conflict (branch_id, class_date, starts_at) do nothing;

-- ---------- ใบสมัครของผู้ปกครอง ----------
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, created_at) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ช.ภูมิ","last_name":"ทดสอบ","first_name_en":"Phum","last_name_en":"Thodsob","nickname":"ภูมิ",
     "birth_date":"2017-03-15","gender":"male","height_cm":128,"medical_notes":"",
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}', true, true, now() - interval '7 days'),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ญ.ใบเตย","last_name":"ทดสอบ","first_name_en":"Baitoey","last_name_en":"Thodsob","nickname":"เตย",
     "birth_date":"2019-08-01","gender":"female",
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}', true, false, now());

-- ---------- ผู้เรียนตัวอย่าง: ครูอนุมัติ → ขายแพ็กเกจ + สมาชิก → จองคลาส (ผ่าน RPC จริงในนามครู) ----------
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);

select public.approve_registration('33333333-0000-0000-0000-000000000001', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000001'),
  (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'),
  true, 'cash');
select public.book_sessions(
  (select sp.id from public.student_packages sp join public.registrations r on r.student_id = sp.student_id
    where r.id = '33333333-0000-0000-0000-000000000001' limit 1),
  -- แพ็ก 8 ครั้ง: สัปดาห์ละไม่เกิน 2 ครั้ง (วันเดียวกันสองเวลาได้ถ้าไม่ทับกัน)
  (select array_agg(id) from (
     select id from (select id, class_date, row_number() over (partition by date_trunc('week', class_date::timestamp) order by class_date) as n
                       from (select distinct on (class_date) id, class_date from public.class_sessions
                              where branch_id = '11111111-0000-0000-0000-000000000001'
                                and class_date >= (now() at time zone 'Asia/Bangkok')::date
                              order by class_date, starts_at desc) d) w
      where n <= 2 order by class_date limit 4) s));

select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- MVP2: ใบสมัครนัดทดลองเรียน + ครูประจำคลาส (ผ่าน RPC จริง) ----------
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, created_at) values
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ช.กล้า","last_name":"ทดสอบ","first_name_en":"Kla","last_name_en":"Thodsob","nickname":"กล้า",
     "birth_date":"2018-11-20","gender":"male",
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}', true, false, now() - interval '1 day');

select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.book_trial('33333333-0000-0000-0000-000000000003',
  (select id from public.class_sessions where branch_id = '11111111-0000-0000-0000-000000000001'
      and class_date >= (now() at time zone 'Asia/Bangkok')::date and not cancelled
    order by class_date, starts_at limit 1));

-- ผู้จัดการตั้ง "ครูสมชาย" เป็นครูประจำทุกคลาส
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.set_session_teachers(s.id, array['22222222-0000-0000-0000-000000000003']::uuid[], false)
  from public.class_sessions s where s.branch_id = '11111111-0000-0000-0000-000000000001';

select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- Redesign 09: สลิปที่ไม่ผ่าน (หน้าแรกผู้ปกครอง M2b) ผ่าน RPC จริง ----------
-- ผู้ปกครองส่งสลิปซื้อ 4 ครั้งให้ภูมิ (ไฟล์สลิปไม่มีจริง) แล้วครูปฏิเสธพร้อมเหตุผล
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000004","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000004', false);
select public.request_package_purchase(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000001'),
  (select id from public.package_templates where name = '4 ครั้ง / 30 วัน'),
  false, 'promptpay', '22222222-0000-0000-0000-000000000004/demo-slip-rejected.png');

select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.review_order(
  (select o.id from public.orders o where o.slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-rejected.png'),
  false, 'ยอดไม่ตรง: โอนมา 1,000.00 บาท ยังขาด 800.00 บาท กรุณาโอนส่วนที่ขาดแล้วส่งสลิปใหม่');

select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- MVP2.2: มะลิ (มีข้อควรระวัง + ยินยอมข้อมูลสุขภาพ) · สลิปโอนสิ้นเดือนก่อน · ใบเสร็จเดือนก่อนที่ยกเลิกเดือนนี้ ----------
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, health_consent, consent_version, created_at) values
  ('33333333-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ญ.มะลิ","last_name":"ทดสอบ","first_name_en":"Mali","last_name_en":"Thodsob","nickname":"มะลิ",
     "birth_date":"2016-02-10","gender":"female","height_cm":133,"medical_notes":"หอบหืด พกยาพ่นในกระเป๋าสีแดง",
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}', true, false, true, '2026-12', now() - interval '45 days');

select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.approve_registration('33333333-0000-0000-0000-000000000004', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000004'),
  (select id from public.package_templates where sessions is null and is_active order by sort_order limit 1), true, 'transfer');
select public.book_sessions(
  (select sp.id from public.student_packages sp join public.registrations r on r.student_id = sp.student_id
    where r.id = '33333333-0000-0000-0000-000000000004' limit 1),
  (select array_agg(id) from (select id from public.class_sessions
                               where branch_id = '11111111-0000-0000-0000-000000000001'
                                 and class_date >= (now() at time zone 'Asia/Bangkok')::date
                               order by class_date, starts_at limit 4) s));

-- ผู้ปกครองส่งสลิปเมื่อเดือนก่อน (ตั้งวันที่ส่งและวันที่โอนย้อนหลัง) → ครูยืนยัน → ผู้จัดการขอยกเลิก → admin อนุมัติวันนี้
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000004","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000004', false);
select public.request_package_purchase(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000004'),
  (select id from public.package_templates where name = '4 ครั้ง / 30 วัน'),
  false, 'transfer', '22222222-0000-0000-0000-000000000004/demo-slip-last-month.png');
update public.orders set created_at = date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok' - interval '9 days',
       transferred_on = (date_trunc('month', now() at time zone 'Asia/Bangkok') - interval '10 days')::date
 where slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-last-month.png';
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.review_order((select id from public.orders where slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-last-month.png'), true, null);
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.request_void_document((select d.id from public.documents d join public.orders o on o.id = d.order_id
  where o.slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-last-month.png'), 'ผู้ปกครองซื้อซ้ำ');
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000001","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000001', false);
select public.review_void_document((select d.id from public.documents d join public.orders o on o.id = d.order_id
  where o.slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-last-month.png'), true, null);

-- สลิปที่ยังรอตรวจ: โอนวันสุดท้ายของเดือนก่อน
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000004","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000004', false);
select public.request_package_purchase(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000004'),
  (select id from public.package_templates where name = '4 ครั้ง / 30 วัน'),
  false, 'promptpay', '22222222-0000-0000-0000-000000000004/demo-slip-month-end.png');
update public.orders set created_at = date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok' - interval '2 hours',
       transferred_on = (date_trunc('month', now() at time zone 'Asia/Bangkok') - interval '1 day')::date
 where slip_path = '22222222-0000-0000-0000-000000000004/demo-slip-month-end.png';

select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- MVP3a: ณัท (สาขาสอง เรียนเบสิค + นักกีฬา) · ใบบัว (นักเรียนเก่าที่นำเข้า ยังไม่มีผู้ปกครอง) ----------
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
  ('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ช.ณัท","last_name":"ทดสอบ","first_name_en":"Nat","last_name_en":"Thodsob","nickname":"ณัท",
     "birth_date":"2014-06-10","gender":"male","height_cm":148,
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]},{"full_name":"คุณพ่อ ทดสอบ","relation":"พ่อ","phones":["0823456789"]}]}',
   true, true, '2026-12', now() - interval '20 days');

select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000008","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000008', false);
select public.approve_registration('33333333-0000-0000-0000-000000000005', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000005'),
  (select id from public.package_templates where name = 'เบสิค + นักกีฬา ไม่จำกัด / 30 วัน'), true, 'transfer');
select public.book_sessions(
  (select sp.id from public.student_packages sp join public.registrations r on r.student_id = sp.student_id
    where r.id = '33333333-0000-0000-0000-000000000005' limit 1),
  (select array_agg(id) from public.class_sessions
    where branch_id = '11111111-0000-0000-0000-000000000002' and class_type in ('basic', 'athletes')
      and class_date between (now() at time zone 'Asia/Bangkok')::date and (now() at time zone 'Asia/Bangkok')::date + 6));

-- เจ้าของตั้งครูสาขาสองและนำเข้านักเรียนเก่า 1 คน: เหลือ 3 จาก 8 ครั้ง มาเรียนแล้ว 6 ครั้งตั้งแต่สอบครั้งล่าสุด
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000001","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000001', false);
select public.set_session_teachers(s.id, array['22222222-0000-0000-0000-000000000008']::uuid[], false)
  from public.class_sessions s where s.branch_id = '11111111-0000-0000-0000-000000000002';
select public.import_students('11111111-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object(
  'code', 'OLD-101', 'first_name', 'ด.ญ.ใบบัว', 'last_name', 'ตัวอย่าง', 'nickname', 'ใบบัว', 'birth_date', '2016-09-12', 'gender', 'หญิง',
  'belt', 'สายเหลือง 1', 'membership_expires_on', ((now() at time zone 'Asia/Bangkok')::date + 120)::text, 'exam_count', '6',
  'package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', ((now() at time zone 'Asia/Bangkok')::date + 14)::text)), true);

select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- MVP3b: ต้นน้ำ (จ่ายแล้ว ยังไม่เลือกวันเรียน) · ณัทซื้อวิ่งเช้า · ประกาศ · รายชื่อติดตาม ----------
-- คลาส 4 สัปดาห์ข้างหน้าของทุกสาขา เหมือนงานทุกคืน (ผู้ปกครองเลือกวันได้ถึงวันที่ +27)
select public._generate_sessions(id, (now() at time zone 'Asia/Bangkok')::date, (now() at time zone 'Asia/Bangkok')::date + 27)
  from public.branches;

-- ต้นน้ำ 10 ขวบ: ไม่เห็นคลาสเสาร์ 4–8 ปี (ข้อ 57)
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
  ('33333333-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ช.ต้นน้ำ","last_name":"ทดสอบ","first_name_en":"Tonnam","last_name_en":"Thodsob","nickname":"ต้นน้ำ",
     "birth_date":"2016-02-10","gender":"male","height_cm":138,
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}',
   true, false, '2026-12', now() - interval '3 days');
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.approve_registration('33333333-0000-0000-0000-000000000006', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000006'),
  (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), true, 'cash');

-- ส้มโอ (MVP3b.5): จ่ายแพ็ก 8 ครั้งแล้ว ไว้ลองจองทีละวันแทนการเลือกวันเรียนประจำ (ข้อ 174)
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
  ('33333333-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ญ.ส้มโอ","last_name":"ทดสอบ","first_name_en":"Somo","last_name_en":"Thodsob","nickname":"ส้มโอ",
     "birth_date":"2015-05-20","gender":"female","height_cm":142,
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}',
   true, false, '2026-12', now() - interval '2 days');
select public.approve_registration('33333333-0000-0000-0000-000000000007', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000007'),
  (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), true, 'cash');

-- ณัท (สาขาสอง) ซื้อวิ่งเช้า 5 ครั้ง: ผู้ปกครองเลือกทีละครั้ง
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000008","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000008', false);
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000005'),
  (select id from public.package_templates where name = 'วิ่งเช้า 5 ครั้ง / 30 วัน'), false, 'cash');

-- ประกาศ: ครูลงของสาขาหลักเป็นประกาศสำคัญ (ขึ้นหน้าแรกผู้ปกครอง) · เจ้าของลงทุกสาขาและสาขาสองแบบธรรมดา
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.post_notice('11111111-0000-0000-0000-000000000001', 'ที่จอดรถหน้ายิมปิดซ่อมถึงวันที่ 20 ธ.ค. กรุณาจอดที่ลานด้านหลังอาคาร',
                          (now() at time zone 'Asia/Bangkok')::date + 14, true);
-- แก้ข้อความหนึ่งครั้ง ให้รายการประกาศมีประวัติการแก้ให้ดู (ข้อ 145)
select public.edit_notice((select id from public.notices where body = 'ที่จอดรถหน้ายิมปิดซ่อมถึงวันที่ 20 ธ.ค. กรุณาจอดที่ลานด้านหลังอาคาร'),
                          'ที่จอดรถหน้ายิมปิดซ่อมถึงสิ้นเดือน กรุณาจอดที่ลานด้านหลังอาคาร', (now() at time zone 'Asia/Bangkok')::date + 14);
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000001","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000001', false);
select public.post_notice(null, 'รับชุดเทควันโดที่สั่งไว้ได้ที่เคาน์เตอร์ ตั้งแต่วันจันทร์หน้า', (now() at time zone 'Asia/Bangkok')::date + 20);
select public.post_notice('11111111-0000-0000-0000-000000000002', 'เปิดรับสมัครแข่งรายการเยาวชน แจ้งชื่อกับครูภายในสัปดาห์นี้',
                          (now() at time zone 'Asia/Bangkok')::date + 7);
select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- รายชื่อติดตาม (ข้อ 123): ข้อมูลย้อนหลังใส่ตรง เพราะคลาสในอดีตไม่มีในตาราง
--   แพรวา ไม่มา 20 วัน · ณดล แพ็กหมด 9 วัน (ครูโทรแล้ว ไม่รับสาย) · มะปราง จ่ายแล้วไม่เคยมา 15 วัน · ต้นกล้า สาขาสอง ไม่มา 16 วัน
with kid(code, br, first, last, nick, birth, paid, started, expires, used, came, phones, rel, status) as (values
  ('590001', '11111111-0000-0000-0000-000000000001', 'ด.ญ.แพรวา', 'ตั้งใจ', 'แพรวา', date '2017-01-20', 30, 28, 1, 2, 20, array['0815550101', '0815550102'], 'พ่อ', 'active'),
  ('590002', '11111111-0000-0000-0000-000000000001', 'ด.ช.ณดล', 'รักเรียน', 'ณดล', date '2015-07-02', 40, 38, -9, 6, 12, array['0892223344'], 'แม่', 'expired'),
  ('590003', '11111111-0000-0000-0000-000000000001', 'ด.ญ.มะปราง', 'สายใจ', 'มะปราง', date '2018-04-11', 15, null, null, 0, null, array['0843210000'], 'แม่', 'active'),
  ('590004', '11111111-0000-0000-0000-000000000002', 'ด.ช.ต้นกล้า', 'ใจดี', 'ต้นกล้า', date '2016-10-30', 25, 23, 6, 1, 16, array['0867778899'], 'แม่', 'active')
), st as (
  insert into public.students (branch_id, code, first_name, last_name, nickname, birth_date, membership_expires_on)
  select br::uuid, code, first, last, nick, birth, (now() at time zone 'Asia/Bangkok')::date + 200 from kid
  returning id, code
), g as (
  insert into public.guardians (student_id, full_name, relation, phones)
  select st.id, 'ผู้ปกครองของ' || kid.nick, kid.rel, kid.phones from st join kid using (code)
), pk as (
  insert into public.student_packages (branch_id, student_id, template_id, name, price, sessions_total, sessions_used, duration_days,
                                       paid_on, starts_on, expires_on, must_start_by, status, class_types, weekly_limit)
  select kid.br::uuid, st.id, (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), '8 ครั้ง / 30 วัน', 2500, 8,
         kid.used, 30, (now() at time zone 'Asia/Bangkok')::date - kid.paid,
         (now() at time zone 'Asia/Bangkok')::date - kid.started, (now() at time zone 'Asia/Bangkok')::date + kid.expires,
         (now() at time zone 'Asia/Bangkok')::date - kid.paid + 365, kid.status::public.package_status, '{basic}', 2
    from st join kid using (code)
  returning id, student_id, branch_id
)
insert into public.attendances (branch_id, student_id, student_package_id, client_uuid, scanned_at, method)
select pk.branch_id, pk.student_id, pk.id, gen_random_uuid(),
       (((now() at time zone 'Asia/Bangkok')::date - kid.came) + time '17:05') at time zone 'Asia/Bangkok', 'scan'
  from pk join st on st.id = pk.student_id join kid using (code) where kid.came is not null;
insert into public.follow_up_calls (student_id, branch_id, result, called_by, called_at)
select id, branch_id, 'no_answer', '22222222-0000-0000-0000-000000000003', now() - interval '2 days'
  from public.students where code = '590002';

-- MVP3c รอบ 1: ขุนเขา ขาดคลาสเมื่อวาน ครั้งนั้นหาย (แพ็ก 8 ครั้ง เหลือ 7) · ผูกกับ parent@demo.test
with st as (
  insert into public.students (branch_id, code, first_name, last_name, nickname, birth_date, membership_expires_on)
  values ('11111111-0000-0000-0000-000000000001', '590009', 'ด.ช.ขุนเขา', 'ใจดี', 'ขุนเขา', date '2016-03-15',
          (now() at time zone 'Asia/Bangkok')::date + 300)
  returning id, branch_id
), acc as (
  insert into public.student_accounts (student_id, account_id) select id, '22222222-0000-0000-0000-000000000004' from st
), pk as (
  insert into public.student_packages (branch_id, student_id, template_id, name, price, sessions_total, duration_days,
                                       paid_on, starts_on, expires_on, must_start_by, class_types, weekly_limit)
  select branch_id, id, (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), '8 ครั้ง / 30 วัน', 2500, 8, 30,
         (now() at time zone 'Asia/Bangkok')::date - 8, (now() at time zone 'Asia/Bangkok')::date - 8,
         (now() at time zone 'Asia/Bangkok')::date + 21, (now() at time zone 'Asia/Bangkok')::date + 357, '{basic}', 2
    from st
  returning id, student_id, branch_id
), se as (
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  select branch_id, (now() at time zone 'Asia/Bangkok')::date - 1, time '09:00', time '10:00', 'basic' from st
  returning id
)
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select pk.branch_id, pk.student_id, pk.id, se.id, '22222222-0000-0000-0000-000000000003' from pk, se;
-- เปลี่ยนเป็นขาดแบบเดียวกับงานกลางคืน (trigger จะนับว่าเสียครั้ง)
update public.bookings b set status = 'absent'
  from public.students st where st.id = b.student_id and st.code = '590009' and b.status = 'booked';
-- MVP3c รอบ 2: คลาสที่จองไว้ พรุ่งนี้ (ลาไม่ทัน) อีก 3 และ 5 วัน (ลาได้)
with se as (
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  select '11111111-0000-0000-0000-000000000001', (now() at time zone 'Asia/Bangkok')::date + n, time '08:00', time '09:00', 'basic'
    from unnest(array[1, 3, 5]) n
  returning id, branch_id
)
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select se.branch_id, st.id, p.id, se.id, '22222222-0000-0000-0000-000000000003'
  from se, public.students st join public.student_packages p on p.student_id = st.id
 where st.code = '590009';

-- ---------- MVP3c รอบ 3: ขุนเขามีคลาสอีก 10 วัน ไว้ลองลงวันหยุดแล้วได้สิทธิ์ชดเชย ----------
with se as (
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
  values ('11111111-0000-0000-0000-000000000001', (now() at time zone 'Asia/Bangkok')::date + 10, '07:00', '08:00', 'basic')
  returning id, branch_id
)
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select se.branch_id, st.id, p.id, se.id, '22222222-0000-0000-0000-000000000003'
  from se, public.students st join public.student_packages p on p.student_id = st.id
 where st.code = '590009';

-- ---------- MVP3c ข้อ 9: ฟ้าใส จ่ายแพ็ก 8 ครั้งแล้ว ยังไม่เลือกวันเรียน · ไว้ลองเลือกคาบที่ติดวันหยุด ----------
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
  ('33333333-0000-0000-0000-000000000009', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000004',
   '{"first_name":"ด.ญ.ฟ้าใส","last_name":"ทดสอบ","first_name_en":"Fahsai","last_name_en":"Thodsob","nickname":"ฟ้าใส",
     "birth_date":"2016-04-08","gender":"female","height_cm":136,
     "guardians":[{"full_name":"คุณแม่ ทดสอบ","relation":"แม่","phones":["0812345678"]}]}',
   true, false, '2026-12', now() - interval '1 day');
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000003","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000003', false);
select public.approve_registration('33333333-0000-0000-0000-000000000009', '{}');
select public.sell_package(
  (select student_id from public.registrations where id = '33333333-0000-0000-0000-000000000009'),
  (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), true, 'cash');
select set_config('request.jwt.claims', '', false);
select set_config('request.jwt.claim.sub', '', false);

-- ---------- #133: คลาส 3 เดือนข้างหน้า และวันหยุดตัวอย่าง (อีก 45 วัน ทุกสาขา) ----------
insert into public.holidays (branch_id, holiday_date, name)
  values (null, (now() at time zone 'Asia/Bangkok')::date + 45, 'วันหยุดตัวอย่าง');
update public.class_sessions set cancelled = true, cancel_reason = 'holiday'
 where class_date = (now() at time zone 'Asia/Bangkok')::date + 45;
select public._generate_sessions(id, (now() at time zone 'Asia/Bangkok')::date, public._horizon((now() at time zone 'Asia/Bangkok')::date))
  from public.branches;
