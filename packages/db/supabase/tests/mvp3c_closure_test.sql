-- ทดสอบ migration 20270102000001: วันหยุดให้สิทธิ์ชดเชย · ทุกวันที่นับจากวันนี้ ผลจึงไม่ขึ้นกับวันที่รัน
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
  ('a3000000-0000-0000-0000-000000000001', 'clo-admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('a3000000-0000-0000-0000-000000000004', 'clo-parent@demo.test', '{"full_name":"คุณแม่"}');
update public.profiles set role = 'admin' where id = 'a3000000-0000-0000-0000-000000000001';
insert into public.branches (id, code, name) values ('b3000000-0000-0000-0000-000000000001', 'CLO', 'สาขาปิด');
insert into public.branch_settings (branch_id, vat_enabled) values ('b3000000-0000-0000-0000-000000000001', false);
-- 01 = แพ็กนับครั้ง · 02 = บุฟเฟต์
insert into public.students (id, branch_id, code, first_name, last_name, birth_date, status, membership_expires_on)
select ('d3000000-0000-0000-0000-00000000000' || n)::uuid, 'b3000000-0000-0000-0000-000000000001', 'CLO' || n, 'เด็ก' || n, 'ทดสอบ',
       '2017-03-15', 'active', pg_temp.today() + 300 from generate_series(1, 2) n;
insert into public.student_accounts (student_id, account_id)
select id, 'a3000000-0000-0000-0000-000000000004' from public.students where branch_id = 'b3000000-0000-0000-0000-000000000001';
insert into public.package_templates (id, name, price, sessions, duration_days)
  values ('f3300000-0000-0000-0000-000000000001', '8 ครั้ง', 1000, 8, 30);
insert into public.student_packages (id, branch_id, student_id, template_id, name, price, sessions_total, duration_days,
  status, class_types, must_start_by, paid_on, starts_on, expires_on)
select ('f4300000-0000-0000-0000-00000000000' || n)::uuid, 'b3000000-0000-0000-0000-000000000001',
       ('d3000000-0000-0000-0000-00000000000' || n)::uuid, 'f3300000-0000-0000-0000-000000000001', 'แพ็ก' || n, 1000,
       case when n = 1 then 8 end, 30, 'active', array['basic']::public.class_type[], pg_temp.today() + 300, pg_temp.today(),
       pg_temp.today(), pg_temp.today() + 29
  from generate_series(1, 2) n;
-- วัน +5 มีสองคลาส · +8 +10 +12 คลาสเดียว · +13 ไว้ชดเชย
insert into public.class_sessions (id, branch_id, class_date, starts_at, ends_at)
select ('c3000000-0000-0000-0000-0000000000' || k)::uuid, 'b3000000-0000-0000-0000-000000000001', pg_temp.today() + d, t::time, t::time + interval '1 hour'
  from (values ('05', 5, '10:00'), ('06', 5, '17:00'), ('08', 8, '17:00'), ('10', 10, '17:00'), ('12', 12, '17:00'), ('13', 13, '17:00'), ('60', 60, '17:00')) v(k, d, t);
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
select 'b3000000-0000-0000-0000-000000000001', ('d3000000-0000-0000-0000-00000000000' || n)::uuid,
       ('f4300000-0000-0000-0000-00000000000' || n)::uuid, ('c3000000-0000-0000-0000-0000000000' || k)::uuid,
       'a3000000-0000-0000-0000-000000000001'
  from generate_series(1, 2) n, unnest(array['05', '06', '08', '10']) k;
select public._package_left('f4300000-0000-0000-0000-000000000001') as left0 \gset
select pg_temp.check(:left0 = 4, 'เริ่มต้น จองได้อีก 4');

set local role authenticated;
select pg_temp.as_user('a3000000-0000-0000-0000-000000000001');
select public.preview_holidays(array[pg_temp.today() + 5], 'b3000000-0000-0000-0000-000000000001') as p \gset
select pg_temp.check(:'p'::jsonb ->> 'rights' = '1' and :'p'::jsonb ->> 'bookings' = '4', 'ดูผลกระทบ: 1 สิทธิ์ (วันละ 1 ต่อเด็ก บุฟเฟต์ไม่ได้)');
select public.add_holidays(array[pg_temp.today() + 5], 'b3000000-0000-0000-0000-000000000001', 'หยุด') as r \gset
select pg_temp.check(:'r'::jsonb ->> 'rights' = '1'
  and (select count(*) from public.makeup_rights where source = 'closure' and student_id = 'd3000000-0000-0000-0000-000000000001') = 1
  and (select count(*) from public.makeup_rights where student_id = 'd3000000-0000-0000-0000-000000000002') = 0, 'ให้สิทธิ์ตามกฎ');
select pg_temp.as_user('a3000000-0000-0000-0000-000000000004');
select pg_temp.check((select data ->> 'rights' = '1' and data ->> 'count' = '2' from public.class_notices
  where student_id = 'd3000000-0000-0000-0000-000000000001'), 'แจ้งเตือนบอกจำนวนสิทธิ์');
select id as right_id from public.makeup_rights where source = 'closure' \gset
select pg_temp.check((public.makeup_list('d3000000-0000-0000-0000-000000000001') -> 0 ->> 'deadline')::date = pg_temp.today() + 43,
  'หมดเขต 14 วันหลังแพ็กหมด');
reset role;
select pg_temp.check(public._package_left('f4300000-0000-0000-0000-000000000001') = :left0 + 1, 'สองคลาสวันเดียว: 1 คลาสคืนแพ็ก 1 เป็นสิทธิ์');

-- เอาออกโดยยังไม่ใช้สิทธิ์
set local role authenticated;
select pg_temp.as_user('a3000000-0000-0000-0000-000000000001');
select id as h from public.holidays where holiday_date = pg_temp.today() + 5 and branch_id = 'b3000000-0000-0000-0000-000000000001' \gset
select public.remove_holiday(:'h') as r \gset
select pg_temp.check(:'r'::jsonb ->> 'restored' = '4' and (select revoked_at is not null from public.makeup_rights where id = :'right_id'),
  'เอาวันหยุดออก: สิทธิ์ยกเลิก คืนการจองครบ');
reset role;
select pg_temp.check(public._package_left('f4300000-0000-0000-0000-000000000001') = :left0, 'ครั้งคงเหลือกลับเท่าเดิม');

-- ใช้สิทธิ์แล้วค่อยเอาวันหยุดออก: ไม่คืนคลาสเดิม และจองกลับเองไม่ได้
set local role authenticated;
select public.add_holidays(array[pg_temp.today() + 8], 'b3000000-0000-0000-0000-000000000001', 'หยุด');
select id as right8 from public.makeup_rights where source = 'closure' and revoked_at is null \gset
select public.book_makeup(:'right8', 'c3000000-0000-0000-0000-000000000012');
select id as h from public.holidays where holiday_date = pg_temp.today() + 8 and branch_id = 'b3000000-0000-0000-0000-000000000001' \gset
select public.remove_holiday(:'h') as r \gset
select pg_temp.check(:'r'::jsonb -> 'kept' = '["เด็ก1 ทดสอบ"]'::jsonb and :'r'::jsonb ->> 'restored' = '1'
  and (select status = 'cancelled' and left_at is not null from public.bookings
        where student_id = 'd3000000-0000-0000-0000-000000000001' and class_session_id = 'c3000000-0000-0000-0000-000000000008'),
  'สิทธิ์ที่ใช้แล้วคงไว้ คลาสเดิมไม่คืน เด็กอีกคนได้คลาสคืน');
reset role;
select pg_temp.check(pg_temp.err($q$select public._book_sessions('f4300000-0000-0000-0000-000000000001', array['c3000000-0000-0000-0000-000000000008'::uuid])$q$) = 'ON_LEAVE',
  'จองคลาสเดิมกลับไม่ได้');
select pg_temp.check(public._package_left('f4300000-0000-0000-0000-000000000001') = :left0, 'ใช้สิทธิ์แล้ว ครั้งคงเหลือไม่เปลี่ยน');

-- คลาสชดเชยที่โดนวันหยุด: สิทธิ์เดิมกลับมา ไม่ได้สิทธิ์ซ้อน และยืดเขต
update public.makeup_rights set source = 'staff' where id = :'right8';
set local role authenticated;
select public.add_holidays(array[pg_temp.today() + 12], 'b3000000-0000-0000-0000-000000000001', 'ปิดชดเชย') as r \gset
select pg_temp.check(:'r'::jsonb ->> 'rights' = '0'
  and (select makeup_booking_id is null and makeup_closed from public.makeup_rights where id = :'right8'), 'สิทธิ์เดิมกลับมา ไม่ได้สิทธิ์ซ้อน');
select pg_temp.check((select (x ->> 'deadline')::date from jsonb_array_elements(public.makeup_list('d3000000-0000-0000-0000-000000000001')) x
   where x ->> 'id' = :'right8') = pg_temp.today() + 43, 'ยืดเขตเป็น 14 วันหลังแพ็กหมด');
select pg_temp.as_user('a3000000-0000-0000-0000-000000000004');
select pg_temp.check((select data ->> 'rights' = '1' and data ->> 'count' = '1' from public.class_notices
   where kind = 'holiday' and student_id = 'd3000000-0000-0000-0000-000000000001' and data ->> 'name' = 'ปิดชดเชย'),
  'แจ้งเตือนคลาสชดเชยที่โดนปิดบอกให้เลือกใหม่');
select pg_temp.as_user('a3000000-0000-0000-0000-000000000001');
-- แพ็กยังไม่เริ่ม แล้ววันแรกเลื่อนออกไป: เขตต้องเลื่อนตาม ไม่ค้างค่าเดิม
reset role;
update public.student_packages set starts_on = pg_temp.today() + 3, expires_on = pg_temp.today() + 32
 where id = 'f4300000-0000-0000-0000-000000000001';
select pg_temp.check((select public._booking_deadline(r) from public.makeup_rights r where r.id = :'right8') = pg_temp.today() + 46,
  'วันหมดแพ็กเลื่อน เขตเลื่อนตาม');
update public.student_packages set starts_on = pg_temp.today(), expires_on = pg_temp.today() + 29
 where id = 'f4300000-0000-0000-0000-000000000001';
set local role authenticated;

-- คืนการจองไม่ได้ (คลาสเต็ม): สิทธิ์ยังอยู่
select public.add_holidays(array[pg_temp.today() + 10], 'b3000000-0000-0000-0000-000000000001', 'หยุด');
reset role;
update public.class_sessions set capacity = 1 where id = 'c3000000-0000-0000-0000-000000000010';
set local role authenticated;
select id as h from public.holidays where holiday_date = pg_temp.today() + 10 and branch_id = 'b3000000-0000-0000-0000-000000000001' \gset
select public.remove_holiday(:'h') as r \gset
-- เด็ก2 (บุฟเฟต์ ไม่มีสิทธิ์) กับ เด็ก1 ชิงที่นั่งเดียว: เรียงตาม id การจอง จึงตรวจเป็นคู่
select pg_temp.check(:'r'::jsonb ->> 'restored' = '1'
  and jsonb_array_length(:'r'::jsonb -> 'right_left') + jsonb_array_length(:'r'::jsonb -> 'not_restored') = 1
  and (select count(*) from public.makeup_rights r join public.bookings b on b.id = r.booking_id
        where b.class_session_id = 'c3000000-0000-0000-0000-000000000010' and r.revoked_at is null)
      = jsonb_array_length(:'r'::jsonb -> 'right_left'), 'คลาสเต็ม: คนที่คืนไม่ได้ยังมีสิทธิ์ (ถ้าเคยได้)');

-- หมดเขตแล้วไม่ใช้ = เสียครั้ง
reset role;
select public._package_left('f4300000-0000-0000-0000-000000000001') as left_open \gset
select public.nightly_job(pg_temp.today() + 100);
select pg_temp.check((select bool_and(b.forfeited) from public.makeup_rights r join public.bookings b on b.id = r.booking_id
   where r.revoked_at is null and r.makeup_booking_id is null), 'สิทธิ์หมดเขต นับเป็นครั้งที่เสีย');
rollback;
