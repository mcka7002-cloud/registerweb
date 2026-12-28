-- ทดสอบ migration 20270101000002: วันหยุดหลายวัน การจองคืนเข้าแพ็ก วันหยุดซ้อน และการเอาออก
-- ทุกวันที่นับจากวันนี้ ผลจึงไม่ขึ้นกับวันที่รัน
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

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2000000-0000-0000-0000-000000000001', 'hol-admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('a2000000-0000-0000-0000-000000000002', 'hol-teacher@demo.test', '{"full_name":"ครู"}'),
  ('a2000000-0000-0000-0000-000000000004', 'hol-parent@demo.test', '{"full_name":"คุณแม่"}');
update public.profiles set role = 'admin' where id = 'a2000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a2000000-0000-0000-0000-000000000002';
insert into public.branches (id, code, name) values ('b2000000-0000-0000-0000-000000000001', 'HOL', 'สาขาวันหยุด');
insert into public.branch_settings (branch_id, vat_enabled) values ('b2000000-0000-0000-0000-000000000001', false);
insert into public.students (id, branch_id, code, first_name, last_name, birth_date, status, membership_expires_on)
  values ('d2000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'HOL1', 'ก', 'ทดสอบ', '2017-03-15', 'active', pg_temp.today() + 300);
insert into public.student_accounts (student_id, account_id)
  values ('d2000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000004');
insert into public.class_sessions (id, branch_id, class_date, starts_at, ends_at) values
  ('c2000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', pg_temp.today() + 5, '17:00', '18:00'),
  ('c2000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', pg_temp.today() + 200, '17:00', '18:00');
insert into public.package_templates (id, name, price, sessions, duration_days)
  values ('f3000000-0000-0000-0000-000000000001', 'รายครั้ง', 1000, 4, 365);
insert into public.student_packages (id, branch_id, student_id, template_id, name, price, sessions_total, duration_days,
  status, class_types, must_start_by, paid_on)
  values ('f4000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
          'f3000000-0000-0000-0000-000000000001', 'รายครั้ง', 1000, 4, 365, 'active', array['basic']::public.class_type[],
          pg_temp.today() + 300, pg_temp.today());
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select 'b2000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000001', id,
       'a2000000-0000-0000-0000-000000000001' from public.class_sessions where branch_id = 'b2000000-0000-0000-0000-000000000001';

set local role authenticated;
select pg_temp.as_user('a2000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err($q$select public.add_holidays(array[pg_temp.today() + 5], null, 'x')$q$) = 'FORBIDDEN', 'ครูลงวันหยุดไม่ได้');
select pg_temp.as_user('a2000000-0000-0000-0000-000000000001');
select pg_temp.check(pg_temp.err($q$insert into public.holidays (holiday_date) values (pg_temp.today() + 9)$q$) like '%row-level security%',
  'เขียนตารางวันหยุดตรง ๆ ไม่ได้');
select pg_temp.check(pg_temp.err($q$select public.add_holidays(array[pg_temp.today() - 1], null, 'x')$q$) = 'IN_PAST', 'ลงย้อนหลังไม่ได้');
select public.preview_holidays(array[pg_temp.today() + 5, pg_temp.today() + 200], 'b2000000-0000-0000-0000-000000000001') as p \gset
select pg_temp.check(:'p'::jsonb ->> 'classes' = '2' and :'p'::jsonb ->> 'children' = '1' and :'p'::jsonb ->> 'bookings' = '2'
  and (select count(*) from public.holidays where holiday_date > pg_temp.today()
         and branch_id = 'b2000000-0000-0000-0000-000000000001') = 0, 'ดูผลกระทบโดยยังไม่เปลี่ยนอะไร');

select public.add_holidays(array[pg_temp.today() + 5, pg_temp.today() + 200], 'b2000000-0000-0000-0000-000000000001', 'หยุดยาว') as r \gset
select pg_temp.check(:'r'::jsonb ->> 'classes' = '2' and :'r'::jsonb ->> 'notified' = '1'
  and (select count(*) from public.bookings where student_id = 'd2000000-0000-0000-0000-000000000001' and status = 'cancelled') = 2
  and (select bool_and(cancelled and cancel_reason = 'holiday') from public.class_sessions
        where branch_id = 'b2000000-0000-0000-0000-000000000001'),
  'ปิดคลาสและการจองทั้งสองวัน รวมวันที่เกิน 3 เดือน แจ้งรายการเดียว');
select pg_temp.as_user('a2000000-0000-0000-0000-000000000004');
select pg_temp.check((select data ->> 'count' = '2' and jsonb_array_length(data -> 'dates') = 2 and data ->> 'name' = 'หยุดยาว'
  from public.class_notices), 'ผู้ปกครองเห็นวันที่หยุดและจำนวนครั้ง');

-- วันหยุดทุกสาขาซ้อนวันเดียวกัน: เอาของสาขาออกแล้วคลาสยังปิด
select pg_temp.as_user('a2000000-0000-0000-0000-000000000001');
select public.add_holidays(array[pg_temp.today() + 5], null, 'ทั้งโรงเรียน');
select id as h_branch from public.holidays where branch_id = 'b2000000-0000-0000-0000-000000000001' and holiday_date = pg_temp.today() + 5 \gset
select id as h_all from public.holidays where branch_id is null and holiday_date = pg_temp.today() + 5 \gset
select public.remove_holiday(:'h_branch');
select pg_temp.check((select cancelled from public.class_sessions where id = 'c2000000-0000-0000-0000-000000000001'),
  'ยังมีวันหยุดอีกอันครอบ คลาสยังปิด');
select public.remove_holiday(:'h_all') as r \gset
select pg_temp.check(:'r'::jsonb ->> 'restored' = '1'
  and (select not cancelled from public.class_sessions where id = 'c2000000-0000-0000-0000-000000000001')
  and (select status = 'booked' and not holiday_closed from public.bookings where class_session_id = 'c2000000-0000-0000-0000-000000000001'),
  'เอาวันหยุดออกครบ คลาสกลับมาและคืนการจอง');
select pg_temp.check((select cancelled from public.class_sessions where id = 'c2000000-0000-0000-0000-000000000002'),
  'วันหยุดอีกวันยังอยู่');

-- คลาสชดเชยที่ถูกวันหยุดปิด: สิทธิ์กลับมา และเมื่อเอาวันหยุดออกต้องกลับไปใช้สิทธิ์เดิม ไม่ใช่กินครั้งปกติ
reset role;
insert into public.class_sessions (id, branch_id, class_date, starts_at, ends_at) values
  ('c2000000-0000-0000-0000-000000000010', 'b2000000-0000-0000-0000-000000000001', pg_temp.today() + 10, '17:00', '18:00'),
  ('c2000000-0000-0000-0000-000000000012', 'b2000000-0000-0000-0000-000000000001', pg_temp.today() + 12, '17:00', '18:00');
insert into public.bookings (id, branch_id, student_id, student_package_id, class_session_id, created_by)
  values ('e2000000-0000-0000-0000-000000000010', 'b2000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
          'f4000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000010', 'a2000000-0000-0000-0000-000000000001');
set local role authenticated;
select pg_temp.as_user('a2000000-0000-0000-0000-000000000001');
select public.grant_makeup('e2000000-0000-0000-0000-000000000010', 'ป่วย');
select id as right_id from public.makeup_rights where booking_id = 'e2000000-0000-0000-0000-000000000010' \gset
select public.book_makeup(:'right_id', 'c2000000-0000-0000-0000-000000000012');
reset role;
select public._package_left('f4000000-0000-0000-0000-000000000001') as left_before \gset
set local role authenticated;
select public.add_holidays(array[pg_temp.today() + 12], 'b2000000-0000-0000-0000-000000000001', 'หยุด');
select pg_temp.check((select makeup_booking_id is null from public.makeup_rights where id = :'right_id'),
  'วันหยุดปิดคลาสชดเชย สิทธิ์กลับมา');
select id as h_makeup from public.holidays where branch_id = 'b2000000-0000-0000-0000-000000000001' and holiday_date = pg_temp.today() + 12 \gset
select public.remove_holiday(:'h_makeup') as r \gset
reset role;
select pg_temp.check(:'r'::jsonb ->> 'restored' = '1'
  and (select status = 'booked' and is_makeup from public.bookings where class_session_id = 'c2000000-0000-0000-0000-000000000012')
  and (select makeup_booking_id is not null from public.makeup_rights where id = :'right_id')
  and public._package_left('f4000000-0000-0000-0000-000000000001') = :left_before,
  'เอาวันหยุดออก คลาสชดเชยกลับมาใช้สิทธิ์เดิม ครั้งคงเหลือไม่เปลี่ยน');
rollback;
