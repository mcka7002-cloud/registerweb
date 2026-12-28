-- ทดสอบ migration 20261228000001_record_checkin_branch_scope
-- record_checkin ต้องไม่ตอบชื่อนักเรียนของสาขาอื่น: รหัสของสาขาอื่น = ไม่พบรหัสนักเรียน เหมือนรหัสที่ไม่มีอยู่จริง
begin;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('test.uid', u, true) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 admin · 2 เครื่องเช็คชื่อ BKK · 3 เครื่องเช็คชื่อ TWO · 4 ครู BKK (มีทั้งเช็คตรงและเช็คแทน)
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}'),
  ('a0000000-0000-0000-0000-000000000003', 'kiosk2@demo.test', '{"full_name":"เครื่องเช็คชื่อ 2"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'kiosk' where id in ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000004';
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001');

-- เด็ก BKK (S00001) กับเด็ก TWO (S00002) · คลาสของวันนี้ของทั้งสองสาขา
insert into public.students (id, branch_id, code, first_name, last_name, nickname, birth_date, membership_expires_on) values
  ('f0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'S00001', 'เอ', 'หนึ่ง', 'น้องเอ', '2017-05-01', pg_temp.today() + 300),
  ('f0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'S00002', 'บี', 'สอง', 'น้องบี', '2017-05-01', pg_temp.today() + 300);
insert into public.class_sessions (id, branch_id, class_date, starts_at, ends_at) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), '16:00', '17:30'),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', pg_temp.today(), '16:00', '17:30');
-- เด็ก TWO จองคลาสของ TWO ไว้แล้ว (ถ้าไล่หารหัสข้ามสาขาได้ ก็จะเดินต่อถึงด่านแพ็กเกจ)
insert into public.student_packages (id, branch_id, student_id, name, price, sessions_total, duration_days, paid_on, must_start_by) values
  ('f1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '4 ครั้ง', 100, 4, 30, pg_temp.today(), pg_temp.today() + 365),
  ('f1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', '4 ครั้ง', 100, 4, 30, pg_temp.today(), pg_temp.today() + 365);
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by) values
  ('b0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000002',
   'c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');

-- ---------- เครื่องเช็คชื่อ BKK สแกนรหัสเด็ก TWO ----------
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
-- คลาสสุ่ม (ไม่มีจริง)
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00002', now(), gen_random_uuid()) as r1 \gset
select pg_temp.check((:'r1'::jsonb ->> 'status') = 'rejected' and (:'r1'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน'
  and (:'r1'::jsonb ->> 'student') is null and (:'r1'::jsonb ->> 'student_name') is null
  and :'r1' not like '%บี%' and :'r1' not like '%สอง%', 'รหัสเด็กสาขาอื่น (คลาสสุ่ม): ไม่พบรหัส ไม่มีชื่อ');
-- คลาสจริงของ BKK
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00002', now(),
  'c0000000-0000-0000-0000-000000000001') as r2 \gset
select pg_temp.check((:'r2'::jsonb ->> 'status') = 'rejected' and (:'r2'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน'
  and (:'r2'::jsonb ->> 'student') is null and (:'r2'::jsonb ->> 'student_name') is null, 'รหัสเด็กสาขาอื่น (คลาสจริงของสาขาตัวเอง): ไม่พบรหัส ไม่มีชื่อ');
-- คลาสของ TWO ที่เด็กจองไว้ ส่งด้วยสาขาของตัวเอง
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00002', now(),
  'c0000000-0000-0000-0000-000000000002') as r3 \gset
select pg_temp.check((:'r3'::jsonb ->> 'status') = 'rejected' and (:'r3'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน'
  and (:'r3'::jsonb ->> 'student') is null and (:'r3'::jsonb ->> 'student_name') is null, 'คลาสของสาขาอื่น: ไม่พบรหัส ไม่มีชื่อ');
-- หน้าตาเหมือนรหัสที่ไม่มีอยู่จริง
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S99999', now(), gen_random_uuid()) as r4 \gset
select pg_temp.check((:'r1'::jsonb) = (:'r4'::jsonb), 'รหัสเด็กสาขาอื่นตอบเหมือนรหัสที่ไม่มีอยู่จริง');
-- offline_sync: เข้าคิวโดยไม่ผูก student_id ของเด็กสาขาอื่น
select public.record_checkin('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'S00002', now(),
  gen_random_uuid(), 'offline_sync') as r5 \gset
select pg_temp.check((:'r5'::jsonb ->> 'status') = 'queued' and (:'r5'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน', 'offline รหัสเด็กสาขาอื่น: เข้าคิว ไม่พบรหัส');
reset role;
select pg_temp.check((select student_id is null and barcode = 'S00002' and branch_id = 'b0000000-0000-0000-0000-000000000001'
                        from public.checkin_review_queue where client_uuid = 'd0000000-0000-0000-0000-000000000001'),
  'แถวในคิวไม่ผูกกับเด็กสาขาอื่น');

-- ---------- เด็กสาขาตัวเอง: ผลเหมือนเดิม ----------
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
-- ปฏิเสธ: ยังได้ชื่อไว้แสดงบนหน้าจอ
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00001', now(), gen_random_uuid()) as o1 \gset
select pg_temp.check((:'o1'::jsonb ->> 'status') = 'rejected' and (:'o1'::jsonb ->> 'problem') = 'ไม่พบคลาสของวันนี้'
  and (:'o1'::jsonb ->> 'student') = 'น้องเอ' and (:'o1'::jsonb ->> 'student_name') = 'เอ หนึ่ง', 'เด็กสาขาตัวเอง ถูกปฏิเสธ: ยังได้ชื่อ');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00001', now(),
  'c0000000-0000-0000-0000-000000000001') as o2 \gset
select pg_temp.check((:'o2'::jsonb ->> 'problem') = 'ไม่ได้จองคลาสนี้' and (:'o2'::jsonb ->> 'student') = 'น้องเอ', 'เด็กสาขาตัวเอง ไม่ได้จอง: ยังได้ชื่อ');
select public.record_checkin('d0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'S00001', now(),
  gen_random_uuid(), 'offline_sync') as o3 \gset
reset role;
select pg_temp.check((:'o3'::jsonb ->> 'status') = 'queued'
  and (select student_id = 'f0000000-0000-0000-0000-000000000001' from public.checkin_review_queue where client_uuid = 'd0000000-0000-0000-0000-000000000002'),
  'offline เด็กสาขาตัวเอง: เข้าคิวพร้อม student_id');
-- ผ่าน: จองแล้วเช็คชื่อได้ตามเดิม
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by) values
  ('b0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00001', now(),
  'c0000000-0000-0000-0000-000000000001') as o4 \gset
select pg_temp.check((:'o4'::jsonb ->> 'status') = 'ok' and (:'o4'::jsonb ->> 'student') = 'น้องเอ'
  and (:'o4'::jsonb ->> 'student_name') = 'เอ หนึ่ง' and (:'o4'::jsonb ->> 'remaining')::int = 3, 'เด็กสาขาตัวเอง เช็คชื่อผ่าน: ได้ชื่อและครั้งคงเหลือ');

-- ---------- สาขา TWO และ admin ----------
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000002', 'S00001', now(), gen_random_uuid()) as t1 \gset
select pg_temp.check((:'t1'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน' and (:'t1'::jsonb ->> 'student') is null
  and (:'t1'::jsonb ->> 'student_name') is null, 'เครื่องเช็คชื่อ TWO สแกนรหัสเด็ก BKK: ไม่พบรหัส ไม่มีชื่อ');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000002', 'S00002', now(), gen_random_uuid()) as t2 \gset
select pg_temp.check((:'t2'::jsonb ->> 'problem') = 'ไม่พบคลาสของวันนี้' and (:'t2'::jsonb ->> 'student') = 'น้องบี', 'เครื่องเช็คชื่อ TWO สแกนเด็กสาขาตัวเอง: ยังได้ชื่อ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00002', now(), gen_random_uuid()) as a1 \gset
select pg_temp.check((:'a1'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน' and (:'a1'::jsonb ->> 'student') is null
  and (:'a1'::jsonb ->> 'student_name') is null, 'admin เลือกสาขา BKK สแกนรหัสเด็ก TWO: ไม่พบรหัส ไม่มีชื่อ');
reset role;

-- ---------- ครูสาขา BKK: ทั้งเรียกตรงและเช็คชื่อแทน (staff_checkin) ----------
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select public.record_checkin(gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'S00002', now(), gen_random_uuid()) as k1 \gset
select pg_temp.check((:'k1'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน' and (:'k1'::jsonb ->> 'student') is null
  and (:'k1'::jsonb ->> 'student_name') is null, 'ครู BKK ใส่รหัสเด็ก TWO: ไม่พบรหัส ไม่มีชื่อ');
select public.staff_checkin(gen_random_uuid(), 'c0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000002', 'ทดสอบ') as k2 \gset
select pg_temp.check((:'k2'::jsonb ->> 'status') = 'rejected' and (:'k2'::jsonb ->> 'problem') = 'ไม่พบรหัสนักเรียน'
  and (:'k2'::jsonb ->> 'student') is null and (:'k2'::jsonb ->> 'student_name') is null,
  'ครู BKK เช็คชื่อแทนด้วย id เด็ก TWO: ไม่พบรหัส ไม่มีชื่อ');
reset role;

rollback;
