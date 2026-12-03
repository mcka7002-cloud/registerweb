-- Seed สำหรับ local dev + demo เท่านั้น (supabase db reset รันไฟล์นี้หลัง migrations)
-- ผู้ใช้ทดสอบ (local เท่านั้น) รหัสผ่านเดียวกันทุกคน: Demo#2026
--   admin@demo.test · admin2@demo.test (อนุมัติยกเลิกใบเสร็จที่ admin ขอ) · manager@demo.test · teacher@demo.test · parent@demo.test · kiosk@demo.test
--   newparent@demo.test (ผู้ปกครองที่ยังไม่มีนักเรียนในบัญชี: หน้า M1b)
-- ห้ามใช้ไฟล์นี้กับฐานข้อมูล production

-- ---------- สาขา ----------
-- เลขผู้เสียภาษีเดโม 0999999999999 ไม่ใช่เลขจริง (ให้ใบเสร็จเดโมครบทุกช่อง)
insert into public.branches (id, code, name, address, tax_id, legal_name, tax_branch_code) values
  ('11111111-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก', 'กรุงเทพมหานคร', '0999999999999', 'บริษัท ตัวอย่าง จำกัด', '00000');
-- ช่องทางชำระเงินเดโม: เลขพร้อมเพย์ 0000000000 ไม่ใช่บัญชีจริง ห้ามโอนเงินจริง
insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account) values
  ('11111111-0000-0000-0000-000000000001', true, true, 7, '0000000000', 'บัญชีเดโม (ไม่ใช่บัญชีจริง) ธนาคารตัวอย่าง 000-0-00000-0');

-- ตารางคลาสประจำสัปดาห์: จ./พ./ศ. 17:00–18:00 · ส. 10:00–11:00 (0 = อาทิตย์)
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity) values
  ('11111111-0000-0000-0000-000000000001', 1, '17:00', '18:00', 30),
  ('11111111-0000-0000-0000-000000000001', 3, '17:00', '18:00', 30),
  ('11111111-0000-0000-0000-000000000001', 5, '17:00', '18:00', 30),
  ('11111111-0000-0000-0000-000000000001', 6, '10:00', '11:00', 30);

-- ---------- ผู้ใช้ทดสอบ (auth.users + auth.identities · trigger สร้าง profiles) ----------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('Demo#2026', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name), now(), now(),
       '', '', '', ''
  from (values
    ('22222222-0000-0000-0000-000000000001'::uuid, 'admin@demo.test', 'ผู้ดูแล ทดสอบ'),
    ('22222222-0000-0000-0000-000000000002'::uuid, 'manager@demo.test', 'ผู้จัดการ ทดสอบ'),
    ('22222222-0000-0000-0000-000000000003'::uuid, 'teacher@demo.test', 'ครูสมชาย ทดสอบ'),
    ('22222222-0000-0000-0000-000000000004'::uuid, 'parent@demo.test', 'คุณแม่ ทดสอบ'),
    ('22222222-0000-0000-0000-000000000005'::uuid, 'kiosk@demo.test', 'เครื่องเช็คชื่อ สาขาหลัก'),
    ('22222222-0000-0000-0000-000000000006'::uuid, 'newparent@demo.test', 'คุณพ่อ บัญชีใหม่'),
    ('22222222-0000-0000-0000-000000000007'::uuid, 'admin2@demo.test', 'ผู้ดูแลคนที่สอง ทดสอบ')
  ) as u(id, email, full_name);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
  from auth.users u where u.email like '%@demo.test';

update public.profiles set role = 'admin' where id in ('22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000007');
update public.profiles set role = 'branch_manager' where id = '22222222-0000-0000-0000-000000000002';
update public.profiles set role = 'teacher' where id = '22222222-0000-0000-0000-000000000003';
update public.profiles set role = 'kiosk' where id = '22222222-0000-0000-0000-000000000005';
insert into public.profile_branches (profile_id, branch_id)
select id, '11111111-0000-0000-0000-000000000001' from public.profiles
 where id in ('22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000002',
              '22222222-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000005');
insert into public.teachers (profile_id, employment_status, daily_rate) values ('22222222-0000-0000-0000-000000000003', 'probation', 600);

-- ---------- คลาสสัปดาห์นี้และสัปดาห์หน้า (จันทร์ของสัปดาห์นี้ + 13 วัน) ----------
insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, capacity)
select cs.branch_id, cs.id, d::date, cs.starts_at, cs.ends_at, cs.capacity
  from public.class_schedules cs
 cross join generate_series(date_trunc('week', (now() at time zone 'Asia/Bangkok')::date),
                            date_trunc('week', (now() at time zone 'Asia/Bangkok')::date) + interval '13 days',
                            interval '1 day') d
 where cs.is_active and extract(dow from d) = cs.weekday
on conflict (branch_id, class_date, starts_at) do nothing;

-- Redesign 09: วันนี้มีคลาสเสมอ 2 รอบ (เครื่องเช็คชื่อ K1 คลาสตอนนี้ และ K1c เช็คชื่อเข้าคลาสอื่น) ไม่ว่าวันไหนของสัปดาห์
insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, capacity)
select '11111111-0000-0000-0000-000000000001', (now() at time zone 'Asia/Bangkok')::date, t.s, t.e, 30
  from (values (time '15:30', time '16:30'), (time '17:00', time '18:00')) t(s, e)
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
  (select array_agg(id) from (select id from public.class_sessions
                               where branch_id = '11111111-0000-0000-0000-000000000001'
                                 and class_date >= (now() at time zone 'Asia/Bangkok')::date
                               order by class_date, starts_at limit 4) s));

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
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000002","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000002', false);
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
select set_config('request.jwt.claims', '{"sub":"22222222-0000-0000-0000-000000000002","role":"authenticated"}', false);
select set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000002', false);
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
