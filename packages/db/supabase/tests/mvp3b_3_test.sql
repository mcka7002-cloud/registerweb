-- ทดสอบ migration 20261214000001–3 (MVP3b.3): สิทธิ์เงิน สต็อก ตารางคลาส และนำเข้า กลับเป็นของเจ้าของ (คำถาม Story ข้อ 155)
-- ประกาศสำคัญมีได้ 1 อันต่อผู้ปกครองกลุ่มเดียวกัน · บันทึกการบาดเจ็บถูกเอาออกทั้งหมด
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
-- จำนวนแถวที่คำสั่งเขียนแตะ (RLS กรองแถวที่ไม่มีสิทธิ์ออก จึงได้ 0 โดยไม่ error)
create function pg_temp.touched(q text) returns int language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('test.uid', u, true) $$;
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 เจ้าของ · 2 ครู BKK · 3 ครูสาขาสอง · 4 ผู้ปกครอง (ลูกอยู่ BKK)
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('a0000000-0000-0000-0000-000000000002', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'parent@demo.test', '{"full_name":"คุณแม่"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002');
insert into public.students (id, branch_id, code, first_name, last_name, birth_date)
  values ('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'K1', 'ก', 'ทดสอบ', '2017-03-15');
insert into public.student_accounts (student_id, account_id) values ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004');
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at)
  values ('c3000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00');
insert into public.class_sessions (id, branch_id, class_date, starts_at, ends_at)
  values ('c4000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', pg_temp.today() + 1, '17:00', '18:00');
-- ใบสั่งซื้อที่รับเงินแล้ว 2 รายการ: ครูรับเอง 1 เจ้าของรับ 1
insert into public.orders (id, branch_id, account_id, created_by, status, subtotal, total)
  values ('e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'approved', 100, 100),
         ('e0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'approved', 200, 200);
insert into public.payments (branch_id, order_id, method, amount, received_by)
  values ('b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'cash', 100, 'a0000000-0000-0000-0000-000000000002'),
         ('b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'cash', 200, 'a0000000-0000-0000-0000-000000000001');

-- ============================================================
-- การเงิน: ครูเห็นเฉพาะเงินที่ตัวเองรับ · เจ้าของเห็นทั้งหมด
-- ============================================================
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check((select array_agg(amount::int) from public.payments) = array[100], 'ครูเห็นเฉพาะเงินที่ตัวเองรับ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from public.payments) = 0, 'ครูสาขาอื่นไม่เห็นเงินของ BKK');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.payments) = 2, 'เจ้าของเห็นการชำระเงินทั้งหมด');

-- ============================================================
-- ตารางคลาส: ครูอ่านได้ แก้ไม่ได้ · เจ้าของแก้ได้
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err($q$insert into public.class_schedules (branch_id, weekday, starts_at, ends_at)
  values ('b0000000-0000-0000-0000-000000000001', 2, '17:00', '18:00')$q$) like '%row-level security%', 'ครูเพิ่มตารางคลาสไม่ได้');
select pg_temp.check(pg_temp.touched($q$update public.class_schedules set capacity = 5$q$) = 0
  and pg_temp.touched($q$delete from public.class_schedules$q$) = 0
  and pg_temp.touched($q$update public.class_sessions set cancelled = true$q$) = 0, 'ครูแก้หรือลบตารางและคลาสไม่ได้');
select pg_temp.check((select count(*) from public.class_schedules) = 1 and (select count(*) from public.class_sessions) = 1, 'ครูยังอ่านตารางและคลาสได้');
select pg_temp.check(pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 6)) = 'FORBIDDEN',
  'ครูสร้างคลาสล่วงหน้าไม่ได้');
select pg_temp.check(pg_temp.err($q$select public.set_session_teachers('c4000000-0000-0000-0000-000000000001', array['a0000000-0000-0000-0000-000000000002']::uuid[], false)$q$) = 'NO ERROR',
  'ครูยังกำหนดครูประจำคลาสของสาขาตัวเองได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.touched($q$update public.class_schedules set capacity = 5$q$) = 1
  and pg_temp.err(format('select public.generate_class_sessions(%L, %L, %L)', 'b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 6)) = 'NO ERROR',
  'เจ้าของแก้ตารางและสร้างคลาสได้');

-- ============================================================
-- นำเข้านักเรียน: เจ้าของเท่านั้น
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err($q$select public.import_students('b0000000-0000-0000-0000-000000000001', '[]', false)$q$) = 'FORBIDDEN', 'ครูนำเข้าไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err($q$select public.import_students('b0000000-0000-0000-0000-000000000001', '[]', false)$q$) <> 'FORBIDDEN', 'เจ้าของนำเข้าได้');

-- ============================================================
-- วันสอนของครู: เห็นของตัวเอง · เจ้าของเห็นทั้งหมด
-- ============================================================
reset role;
insert into public.teachers (profile_id) values ('a0000000-0000-0000-0000-000000000002'), ('a0000000-0000-0000-0000-000000000003');
insert into public.teacher_day_claims (branch_id, teacher_id, work_date) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', pg_temp.today()),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', pg_temp.today());
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) = 1 and bool_and(teacher_id = 'a0000000-0000-0000-0000-000000000002') from public.teacher_day_claims), 'ครูเห็นวันสอนของตัวเองเท่านั้น');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.teacher_day_claims) = 2, 'เจ้าของเห็นวันสอนของครูทุกคน');

-- ============================================================
-- ประกาศสำคัญ: 1 อันต่อผู้ปกครองกลุ่มเดียวกัน
-- ============================================================
select pg_temp.check(has_function_privilege('authenticated', 'public.post_notice(uuid,text,date,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.post_notice(uuid,text,date,boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public._check_important(uuid,uuid)', 'execute'), 'สิทธิ์เรียกฟังก์ชันประกาศ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select (public.post_notice('b0000000-0000-0000-0000-000000000001', 'ประกาศธรรมดา', pg_temp.today() + 5) ->> 'id') as n_plain \gset
select (public.post_notice('b0000000-0000-0000-0000-000000000001', 'สำคัญ BKK', pg_temp.today() + 5, true) ->> 'id') as n_bkk \gset
select pg_temp.check((select important from public.notices where id = :'n_bkk') and not (select important from public.notices where id = :'n_plain'),
  'ครูติ๊กประกาศสำคัญของสาขาตัวเองได้ ไม่ติ๊กคือประกาศธรรมดา');
select pg_temp.check(pg_temp.err(format('select public.post_notice(%L, %L, %L, true)', 'b0000000-0000-0000-0000-000000000001', 'อีกอัน', pg_temp.today())) = 'IMPORTANT_EXISTS',
  'สาขาเดียวกันมีประกาศสำคัญซ้อนไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L, true)', :'n_plain', 'ประกาศธรรมดา', pg_temp.today() + 5)) = 'IMPORTANT_EXISTS',
  'แก้ประกาศธรรมดาเป็นสำคัญซ้อนไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select (public.post_notice('b0000000-0000-0000-0000-000000000002', 'สำคัญสาขาสอง', pg_temp.today() + 5, true) ->> 'id') as n_two \gset
select pg_temp.check((select count(*) from public.notices where important) = 1, 'สาขาสองมีประกาศสำคัญของตัวเองได้ (ครูสาขาสองเห็นของสาขาตัวเอง)');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err(format('select public.post_notice(null, %L, %L, true)', 'สำคัญทุกสาขา', pg_temp.today())) = 'IMPORTANT_EXISTS',
  'ประกาศสำคัญทุกสาขาชนกับของสาขาใดสาขาหนึ่ง');
select public.take_down_notice(:'n_two');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select public.edit_notice(:'n_bkk', 'สำคัญ BKK', pg_temp.today() + 5, false);
select pg_temp.check(not (select important from public.notices where id = :'n_bkk'), 'เอาติ๊กสำคัญออกได้ (นับเป็นการแก้)');
select pg_temp.check((select edit_count = 1 and edits -> 0 ->> 'before_important' = 'true' from public.list_notices() where id = :'n_bkk'),
  'ประวัติการแก้บอกว่าก่อนหน้านั้นเป็นประกาศสำคัญ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select (public.post_notice(null, 'สำคัญทุกสาขา', pg_temp.today() + 2, true) ->> 'id') as n_all \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format('select public.post_notice(%L, %L, %L, true)', 'b0000000-0000-0000-0000-000000000001', 'x', pg_temp.today())) = 'IMPORTANT_EXISTS',
  'มีประกาศสำคัญทุกสาขาอยู่ สาขาตั้งซ้อนไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'สำคัญ BKK แก้คำ', pg_temp.today() + 5)) = 'NO ERROR'
  and not (select important from public.notices where id = :'n_bkk'), 'แก้โดยไม่ส่งค่า "สำคัญ" = คงค่าเดิม');
reset role;
update public.notices set show_until = pg_temp.today() - 1 where id = :'n_all';
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.post_notice(%L, %L, %L, true)', 'b0000000-0000-0000-0000-000000000001', 'หลังอันเก่าหมดวัน', pg_temp.today())) = 'NO ERROR',
  'อันเก่าหมดวันแสดงแล้ว ตั้งอันใหม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.notices where important) = 1, 'ผู้ปกครองเห็นประกาศสำคัญ 1 อัน');

-- ============================================================
-- บันทึกการบาดเจ็บถูกเอาออกทั้งหมด
-- ============================================================
reset role;
select pg_temp.check(to_regclass('public.injury_reports') is null and to_regclass('public.injury_report_edits') is null
  and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname = 'public' and p.proname in ('record_injury', 'edit_injury', 'student_injuries', '_injury_fields')),
  'ไม่มีตารางและฟังก์ชันบันทึกการบาดเจ็บ');

rollback;
