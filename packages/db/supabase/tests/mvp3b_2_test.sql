-- ทดสอบ migration 20261212000002_teacher_is_manager (รวม role ผู้จัดการสาขาเข้ากับครู · คำถาม Story ข้อ 155–156)
-- กรณีที่ย้ายไปอยู่ในไฟล์เดิมของแต่ละรอบ (ครูสร้างคลาส ตั้งครูประจำคลาส เช็คชื่อแทน นำเข้านักเรียน ลง/แก้ประกาศ) ดู mvp1, mvp2, mvp3a, mvp3b, mvp3b_1
-- ไฟล์นี้ตรวจตัวช่วยสิทธิ์ ข้อห้ามกำหนด role เดิม และสิ่งที่ยังเป็นของแอดมินอย่างเดียว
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
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 admin · 2 ครู BKK · 3 ครูสาขาสอง · 4 ผู้ปกครอง · 5 เครื่องเช็คชื่อ BKK
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000005', 'kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');
update public.profiles set role = 'kiosk' where id = 'a0000000-0000-0000-0000-000000000005';
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000001');

-- ============================================================
-- ไม่มี role ผู้จัดการอีก
-- ============================================================
select pg_temp.check(pg_temp.err($q$update public.profiles set role = 'branch_manager' where id = 'a0000000-0000-0000-0000-000000000002'$q$) like '%profiles_role_no_manager%',
  'กำหนด role ผู้จัดการให้ใครไม่ได้อีก (ค่า branch_manager ยังอยู่ใน enum แต่ถูกห้ามด้วย check)');
select pg_temp.check((select role = 'teacher' from public.profiles where id = 'a0000000-0000-0000-0000-000000000002')
  and not exists (select 1 from public.profiles where role = 'branch_manager'), 'ไม่มีบัญชีไหนเป็นผู้จัดการ');

-- ============================================================
-- ตัวช่วยสิทธิ์: แอดมินและครูเป็น staff และ manager · ผู้ปกครองและเครื่องเช็คชื่อไม่ใช่
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(public.is_staff() and public.is_manager(), 'แอดมิน: is_staff และ is_manager');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(public.is_staff() and public.is_manager(), 'ครู: is_staff และ is_manager (สิทธิ์ของผู้จัดการรวมเข้ามาแล้ว)');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(not public.is_staff() and not public.is_manager(), 'ผู้ปกครอง: ไม่ใช่ staff ไม่ใช่ manager');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(not public.is_staff() and not public.is_manager(), 'เครื่องเช็คชื่อ: ไม่ใช่ staff ไม่ใช่ manager');

-- ============================================================
-- สร้างคลาสล่วงหน้า: ครูของสาขาได้ · ครูสาขาอื่น เครื่องเช็คชื่อ ผู้ปกครองไม่ได้
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 6)) = 'NO ERROR'
  and pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000002', pg_temp.today(), pg_temp.today() + 6)) = 'FORBIDDEN',
  'ครู BKK สร้างคลาสของ BKK ได้ ของสาขาอื่นไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 6)) = 'FORBIDDEN',
  'เครื่องเช็คชื่อสร้างคลาสไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 6)) = 'FORBIDDEN',
  'ผู้ปกครองสร้างคลาสไม่ได้');

-- ============================================================
-- ยังเป็นของแอดมินอย่างเดียว: ยกเลิกการเช็คชื่อ · บัญชีโรงเรียน · กำหนดนโยบาย role
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.void_attendance(%L, %L)', gen_random_uuid(), 'x')) = 'FORBIDDEN', 'ครูยกเลิกการเช็คชื่อไม่ได้ (แอดมินเท่านั้น)');
insert into public.transactions (branch_id, type, category, amount, occurred_on)
  values ('b0000000-0000-0000-0000-000000000001', 'income', 'ทดสอบ', 100, pg_temp.today());
set local role authenticated;
select pg_temp.check((select count(*) from public.transactions) = 0, 'ครูไม่เห็นบัญชีโรงเรียน (transactions)');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.transactions) = 1, 'แอดมินเห็นบัญชีโรงเรียน');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err($q$update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000002'$q$) in ('FORBIDDEN', 'NO ERROR')
  and (select role = 'teacher' from public.profiles where id = 'a0000000-0000-0000-0000-000000000002'),
  'ครูเลื่อน role ตัวเองไม่ได้ (ไม่มี policy ให้แก้ หรือ trigger ห้าม)');
reset role;

rollback;
