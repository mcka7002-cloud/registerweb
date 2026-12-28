-- ทดสอบ migration 20261229090000_parent_day_booking (ผู้ปกครองแพ็กรายสัปดาห์จองแยกวันเองได้ ข้อ 174, 182)
-- สัญญางาน docs/mvp3b/contracts.md หัวข้อ MVP3b.5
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

-- 3 ครู BKK · 5 ผู้ปกครองของ k1 · 6 ของ k2 · 7 ของ k3 · 8 ของ k4
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent3@demo.test', '{"full_name":"คนอื่น"}'),
  ('a0000000-0000-0000-0000-000000000008', 'parent4@demo.test', '{"full_name":"คุณป้า"}');
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000003';
insert into public.branches (id, code, name) values ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก');
insert into public.branch_settings (branch_id, vat_enabled) values ('b0000000-0000-0000-0000-000000000001', false);
insert into public.profile_branches (profile_id, branch_id)
  values ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001');

-- เบสิคทุกวัย จ. พ. ศ. 17:00 · เบสิค 4–8 ปี ส. 10:00 (เด็กในเทสต์อายุ 9)
insert into public.class_schedules (id, branch_id, weekday, starts_at, ends_at, class_type, age_min, age_max) values
  ('c5000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00', 'basic', null, null),
  ('c5000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 3, '17:00', '18:00', 'basic', null, null),
  ('c5000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 5, '17:00', '18:00', 'basic', null, null),
  ('c5000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 6, '10:00', '11:00', 'basic', 4, 8);
\set mon '\'c5000000-0000-0000-0000-000000000001\''
\set wed '\'c5000000-0000-0000-0000-000000000002\''
\set sat '\'c5000000-0000-0000-0000-000000000004\''

create function pg_temp.tpl(p_name text) returns uuid language sql stable as $$ select id from public.package_templates where name = p_name $$;
create function pg_temp.kid(p_name text) returns uuid language sql as $$
  insert into public.students (branch_id, code, first_name, last_name, birth_date, membership_expires_on)
  values ('b0000000-0000-0000-0000-000000000001', upper(p_name), p_name, 'ทดสอบ',
          pg_temp.today() - interval '9 years 3 months', pg_temp.today() + 300)
  returning id $$;
create function pg_temp.sell(p_student uuid, p_name text) returns uuid language plpgsql as $$
begin
  perform public.sell_package(p_student, pg_temp.tpl(p_name), false, 'cash');
  return (select id from public.student_packages where student_id = p_student order by created_at desc limit 1);
end $$;
-- คลาสจริงของคาบ ณ วันที่ d
create function pg_temp.sess(p_schedule uuid, p_date date) returns uuid language sql as $$
  insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, class_type, age_min, age_max)
  select branch_id, id, p_date, starts_at, ends_at, class_type, age_min, age_max from public.class_schedules where id = p_schedule
  on conflict (branch_id, class_date, starts_at) do update set schedule_id = excluded.schedule_id returning id $$;
create function pg_temp.listed(p_pkg uuid, p_session uuid) returns jsonb language sql stable as $$
  select e from jsonb_array_elements(public.bookable_sessions(p_pkg) -> 'sessions') e where e ->> 'id' = p_session::text $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.kid('d1') as k1 \gset
select pg_temp.kid('d2') as k2 \gset
select pg_temp.kid('d3') as k3 \gset
select pg_temp.kid('d4') as k4 \gset
insert into public.student_accounts (student_id, account_id) values
  (:'k1', 'a0000000-0000-0000-0000-000000000005'), (:'k2', 'a0000000-0000-0000-0000-000000000006'),
  (:'k3', 'a0000000-0000-0000-0000-000000000007'), (:'k4', 'a0000000-0000-0000-0000-000000000008');

select pg_temp.sess(:mon, pg_temp.wk(1, 0)) as m1, pg_temp.sess(:wed, pg_temp.wk(1, 2)) as w1,
       pg_temp.sess('c5000000-0000-0000-0000-000000000003', pg_temp.wk(1, 4)) as f1,
       pg_temp.sess(:sat, pg_temp.wk(1, 5)) as s1, pg_temp.sess(:sat, pg_temp.wk(2, 5)) as s2,
       pg_temp.sess(:mon, pg_temp.wk(2, 0)) as m2, pg_temp.sess(:wed, pg_temp.wk(2, 2)) as w2,
       pg_temp.sess('c5000000-0000-0000-0000-000000000003', pg_temp.wk(2, 4)) as f2 \gset

select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.sell(:'k1', '8 ครั้ง / 30 วัน') as p1 \gset

select pg_temp.check(not has_function_privilege('authenticated', 'public._own_regular(public.student_packages,uuid)', 'execute')
  and not has_function_privilege('anon', 'public._own_regular(public.student_packages,uuid)', 'execute'), 'ฟังก์ชันภายในเรียกจาก API ไม่ได้');

-- ============================================================
-- แพ็กรายสัปดาห์: ผู้ปกครองจองทีละวันได้ ตามเพดานและครั้งที่เหลือ
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((public.bookable_sessions(:'p1') ->> 'left')::int = 8
  and pg_temp.listed(:'p1', :'m1') is not null and pg_temp.listed(:'p1', :'s1') is null,
  'ผู้ปกครองแพ็กรายสัปดาห์เห็นคลาสที่อายุตรง ครั้งคงเหลือ 8');
select public.portal_book_session(:'p1', :'m1') as one \gset
-- bookable_sessions เป็น stable: ต้องถามคนละคำสั่งกับที่จอง ถึงจะเห็นแถวใหม่
select pg_temp.check((:'one'::jsonb ->> 'booked')::int = 1
  and (pg_temp.listed(:'p1', :'m1') ->> 'mine')::boolean
  and (public.bookable_sessions(:'p1') ->> 'left')::int = 7, 'จองทีละวันได้ ครั้งคงเหลือลดลง');
select public.portal_book_sessions(:'p1', array[:'w1', :'f1']::uuid[]) as many \gset
select pg_temp.check((:'many'::jsonb ->> 'booked')::int = 1 and :'many'::jsonb ->> 'stopped_by' = 'WEEKLY_LIMIT',
  'จองหลายวันหยุดที่เพดาน 2 ครั้งต่อสัปดาห์');
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p1', :'s1')) = 'AGE_MISMATCH',
  'คลาสที่อายุไม่ตรงและไม่ใช่คาบเดิมจองไม่ได้');
select pg_temp.check(pg_temp.err(format('select public.choose_regular_classes(%L, array[%L, %L]::uuid[], %L, false)',
  :'p1', :mon, :wed, pg_temp.wk(2, 0))) = 'ALREADY_CHOSEN', 'จองแยกวันแล้ว เลือกคาบประจำเองไม่ได้');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format('select public.bookable_sessions(%L)', :'p1')) = 'FORBIDDEN'
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p1', :'m2')) = 'FORBIDDEN',
  'ผู้ปกครองคนอื่นดูและจองไม่ได้');

reset role;
update public.student_packages set sessions_used = 5 where id = :'p1';  -- จองไว้ 2 เหลือ 1
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select public.portal_book_session(:'p1', :'m2') as last \gset
select pg_temp.check((:'last'::jsonb ->> 'booked')::int = 1
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p1', :'w2')) = 'TOO_MANY',
  'ครั้งหมดแล้วจองเพิ่มไม่ได้');

-- แพ็กที่ขายก่อน MVP3a (ไม่มีเพดานสัปดาห์): ครูจองให้เหมือนเดิม
reset role;
update public.student_packages set weekly_limit = null, sessions_used = 0 where id = :'p1';
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.bookable_sessions(%L)', :'p1')) = 'NOT_SINGLE'
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p1', :'w2')) = 'NOT_SINGLE',
  'แพ็กเก่าที่ครูจองให้ ผู้ปกครองยังจองเองไม่ได้');
reset role;
update public.student_packages set weekly_limit = 2 where id = :'p1';

-- ============================================================
-- คาบเดิมของเด็กจองได้แม้อายุไม่ตรง (ข้อ 86) เฉพาะแพ็กรายสัปดาห์
-- ============================================================
update public.student_packages set regular_schedules = array[:sat, :mon]::uuid[] where id = :'p1';
set local role authenticated;
select pg_temp.check(pg_temp.listed(:'p1', :'s2') is not null, 'คาบประจำของแพ็กนี้ขึ้นแม้อายุไม่ตรง');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k2', '8 ครั้ง / 30 วัน') as p2old \gset
reset role;
update public.student_packages set created_at = now() - interval '40 days', status = 'expired',
       regular_schedules = array[:sat, :mon]::uuid[] where id = :'p2old';
set local role authenticated;
select pg_temp.sell(:'k2', '8 ครั้ง / 30 วัน') as p2 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check(pg_temp.listed(:'p2', :'s1') is not null
  and (public.portal_book_session(:'p2', :'s1') ->> 'booked')::int = 1,
  'ต่อแพ็กแล้วจองคาบเดิมได้แม้อายุไม่ตรง');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k2', 'ไม่จำกัด / 90 วัน') as p2buf \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.check(pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p2buf', :'s2')) = 'AGE_MISMATCH',
  'แพ็กบุฟเฟต์ใช้กฎอายุเดิม');

-- คลาสที่ครูจองให้ไว้ต้องขึ้นในรายการ ไม่งั้นตัวนับต่อสัปดาห์บนจอผิด
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k3', '8 ครั้ง / 30 วัน') as p3 \gset
select public.book_sessions(:'p3', array[:'s1']::uuid[]);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check((pg_temp.listed(:'p3', :'s1') ->> 'mine')::boolean and pg_temp.listed(:'p3', :'s2') is null
  and pg_temp.err(format('select public.portal_book_session(%L, %L)', :'p3', :'s2')) = 'AGE_MISMATCH',
  'คลาสอายุไม่ตรงที่ครูจองให้: เห็นว่าจองแล้ว แต่จองคลาสอื่นของคาบนั้นเองไม่ได้');

-- ============================================================
-- เลือกคาบประจำก่อน แล้วจองครั้งที่ว่างแยกวันได้ (ข้อ 182)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k4', '8 ครั้ง / 30 วัน') as p4 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000008');
select public.choose_regular_classes(:'p4', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), true);
select pg_temp.check((public.bookable_sessions(:'p4') ->> 'left')::int = 0, 'เลือกคาบประจำแล้วครั้งถูกจองครบ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.cancel_booking((select id from public.bookings where student_package_id = :'p4' and class_session_id = :'w2'));
select pg_temp.as_user('a0000000-0000-0000-0000-000000000008');
select pg_temp.check((public.portal_book_session(:'p4', :'f2') ->> 'booked')::int = 1,
  'ครั้งที่ครูยกเลิกให้ ผู้ปกครองจองวันอื่นแทนได้');

-- ============================================================
-- จองแยกวันไว้แล้ว ครูยังตั้งคาบประจำให้ได้: คลาสที่จองตั้งแต่วันเริ่มถูกแทนด้วยคาบใหม่
-- ============================================================
reset role;
select pg_temp.kid('d5') as k5 \gset
insert into public.student_accounts (student_id, account_id) values (:'k5', 'a0000000-0000-0000-0000-000000000007');
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.sell(:'k5', '8 ครั้ง / 30 วัน') as p5 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select public.portal_book_sessions(:'p5', array[:'m1', :'f1']::uuid[]);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.change_regular_classes(:'p5', array[:mon, :wed]::uuid[], pg_temp.wk(1, 0), true) as chg \gset
select pg_temp.check((:'chg'::jsonb ->> 'cancelled')::int = 2 and (:'chg'::jsonb ->> 'booked')::int = 8,
  'ครูตั้งคาบประจำทับ: ยกเลิกที่จองแยกวัน 2 ครั้ง จองตามคาบใหม่ 8 ครั้ง');
select pg_temp.check(
  (select count(*) from public.bookings where student_package_id = :'p5' and status = 'booked') = 8
  and exists (select 1 from public.bookings where student_package_id = :'p5' and class_session_id = :'m1' and status = 'booked')
  and not exists (select 1 from public.bookings where student_package_id = :'p5' and class_session_id = :'f1' and status = 'booked'),
  'คลาสที่ตรงคาบใหม่ยังจองอยู่ คลาสวันศุกร์ที่จองเองถูกยกเลิก');

rollback;
