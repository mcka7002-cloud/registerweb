-- ทดสอบ migration 20261231000001 (#133): สร้างคลาส 3 เดือน ปิดเปิดคาบประจำ แก้เฉพาะวัน และแจ้งเตือน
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

-- 1 เจ้าของ · 2 ครู · 4 ผู้ปกครองของ ก · 5 ผู้ปกครองอื่น · นักเรียน ข ไม่มีบัญชีผู้ปกครอง
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-0000-0000-000000000001', 'cal-admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('a1000000-0000-0000-0000-000000000002', 'cal-teacher@demo.test', '{"full_name":"ครู"}'),
  ('a1000000-0000-0000-0000-000000000004', 'cal-parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a1000000-0000-0000-0000-000000000005', 'cal-other@demo.test', '{"full_name":"คุณพ่อบ้านอื่น"}');
update public.profiles set role = 'admin' where id = 'a1000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a1000000-0000-0000-0000-000000000002';
insert into public.branches (id, code, name) values ('b1000000-0000-0000-0000-000000000001', 'CAL', 'สาขาปฏิทิน');
insert into public.branch_settings (branch_id, vat_enabled) values ('b1000000-0000-0000-0000-000000000001', false);
insert into public.profile_branches (profile_id, branch_id)
  values ('a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001');
insert into public.students (id, branch_id, code, first_name, last_name, birth_date, status, membership_expires_on) values
  ('d1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'CAL1', 'ก', 'ทดสอบ', '2017-03-15', 'active', pg_temp.today() + 300),
  ('d1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'CAL2', 'ข', 'ทดสอบ', '2017-03-15', 'active', pg_temp.today() + 300);
insert into public.student_accounts (student_id, account_id)
  values ('d1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000004');

set local role authenticated;
select pg_temp.as_user('a1000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err($q$select public.add_class_schedule('b1000000-0000-0000-0000-000000000001', 1, '17:00', '18:00',
  'basic', null, null, null)$q$) = 'FORBIDDEN', 'ครูเพิ่มคาบประจำไม่ได้');
select pg_temp.as_user('a1000000-0000-0000-0000-000000000001');
-- คาบประจำของวันในสัปดาห์ของ "พรุ่งนี้"
select public.add_class_schedule('b1000000-0000-0000-0000-000000000001', extract(dow from pg_temp.today() + 1)::int,
  '17:00', '18:00', 'basic', null, null, 10) ->> 'id' as sched \gset
select pg_temp.check((select count(*) from public.class_sessions where schedule_id = :'sched') between 13 and 14
  and (select max(class_date) from public.class_sessions where schedule_id = :'sched') > pg_temp.today() + 80,
  'เพิ่มคาบประจำแล้วได้คลาสครบ 3 เดือนทันที');
select id as s1 from public.class_sessions where schedule_id = :'sched' and class_date = pg_temp.today() + 1 \gset
select id as s2 from public.class_sessions where schedule_id = :'sched' and class_date = pg_temp.today() + 8 \gset
reset role;

-- แพ็กคาบประจำ 1 วันต่อสัปดาห์ของ ก และ ข · จองคลาสพรุ่งนี้
insert into public.package_templates (id, name, price, sessions, weekly_limit, duration_days)
  values ('f1000000-0000-0000-0000-000000000001', 'สัปดาห์ละครั้ง', 1000, 4, 1, 60);
insert into public.student_packages (id, branch_id, student_id, template_id, name, price, sessions_total, weekly_limit, duration_days,
  status, class_types, must_start_by, paid_on)
select p.id, 'b1000000-0000-0000-0000-000000000001', p.student, 'f1000000-0000-0000-0000-000000000001', 'สัปดาห์ละครั้ง', 1000, 4, 1, 60,
       'active', array['basic']::public.class_type[], pg_temp.today() + 100, pg_temp.today()
  from (values ('f2000000-0000-0000-0000-000000000001'::uuid, 'd1000000-0000-0000-0000-000000000001'::uuid),
               ('f2000000-0000-0000-0000-000000000002'::uuid, 'd1000000-0000-0000-0000-000000000002'::uuid)) p(id, student);
insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  values ('b1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', :'s1', 'a1000000-0000-0000-0000-000000000001'),
         ('b1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000002', :'s1', 'a1000000-0000-0000-0000-000000000001');

-- ============================================================
-- แก้เฉพาะวันที่มีคนจอง: เวลาและประเภท
-- ============================================================
set local role authenticated;
select pg_temp.as_user('a1000000-0000-0000-0000-000000000002');
select pg_temp.check(pg_temp.err(format($q$select public.override_class_session(%L, '09:00', '10:00', 'basic', null, null, 10)$q$, :'s1'))
  = 'FORBIDDEN', 'ครูแก้เฉพาะวันไม่ได้');
select pg_temp.as_user('a1000000-0000-0000-0000-000000000001');
select public.override_class_session(:'s1', '09:00', '10:00', 'athletes', null, null, 10) as r \gset
select pg_temp.check(:'r'::jsonb ->> 'notified' = '1' and :'r'::jsonb -> 'no_account' = '["ข ทดสอบ"]'::jsonb,
  'แจ้ง 1 บัญชี และบอกชื่อเด็กที่ไม่มีบัญชีผู้ปกครอง');
select pg_temp.check((select (starts_at, class_type, is_override) = ('09:00'::time, 'athletes'::public.class_type, true)
  from public.class_sessions where id = :'s1')
  and (select count(*) from public.bookings where class_session_id = :'s1' and status = 'booked') = 2,
  'เปลี่ยนเวลาและประเภทได้แม้มีคนจอง การจองยังอยู่');

-- งานทุกคืนและการแก้ทุกสัปดาห์ไม่ทับ
reset role;
select public.nightly_job();
set local role authenticated;
update public.class_schedules set capacity = 20 where id = :'sched';
select pg_temp.check((select count(*) from public.class_sessions where schedule_id = :'sched' and class_date = pg_temp.today() + 1) = 1,
  'คลาสที่ย้ายเวลาไม่ถูกสร้างซ้ำ');
select pg_temp.check((select capacity from public.class_sessions where id = :'s1') = 10
  and (select capacity from public.class_sessions where id = :'s2') = 20, 'การแก้ทุกสัปดาห์ไม่ทับวันที่แก้เฉพาะ');

-- ผู้ปกครอง: เห็นแจ้งเตือนของตัวเองเท่านั้น
select pg_temp.as_user('a1000000-0000-0000-0000-000000000004');
select pg_temp.check((select (kind, data -> 'from' ->> 'starts_at', data -> 'to' ->> 'starts_at') = ('class_changed', '17:00', '09:00')
  from public.class_notices), 'ผู้ปกครองของ ก เห็นแจ้งเตือนเวลาเดิมและเวลาใหม่');
select pg_temp.check(pg_temp.err($q$insert into public.class_notices (account_id, kind, class_date)
  values ('a1000000-0000-0000-0000-000000000004', 'class_changed', current_date)$q$) like '%row-level security%', 'เขียนแจ้งเตือนเองไม่ได้');
select pg_temp.as_user('a1000000-0000-0000-0000-000000000005');
select pg_temp.check((select count(*) from public.class_notices) = 0, 'ผู้ปกครองคนอื่นไม่เห็น');

-- เช็คชื่อ: การจองที่ประเภทไม่ตรงแพ็กแล้วยังเข้าเรียนได้
reset role;
select pg_temp.check((select not (cs.class_type = any (p.class_types)) from public.bookings b
  join public.class_sessions cs on cs.id = b.class_session_id join public.student_packages p on p.id = b.student_package_id
  where b.class_session_id = :'s1' and b.student_id = 'd1000000-0000-0000-0000-000000000001'), 'การจองมีประเภทไม่ตรงแพ็กจริง');
set local role authenticated;
select pg_temp.as_user('a1000000-0000-0000-0000-000000000001');

-- เวลาชน
select id as s3 from public.class_sessions where schedule_id = :'sched' and class_date = pg_temp.today() + 15 \gset
reset role;
insert into public.class_sessions (branch_id, class_date, starts_at, ends_at)
  values ('b1000000-0000-0000-0000-000000000001', pg_temp.today() + 15, '10:00', '11:00');
set local role authenticated;
select pg_temp.check(pg_temp.err(format($q$select public.override_class_session(%L, '10:00', '11:00', 'basic', null, null, 20)$q$, :'s3'))
  = 'TIME_TAKEN', 'ย้ายไปชนคลาสอื่นไม่ได้');

-- ============================================================
-- คาบประจำของผู้ปกครองข้ามวันที่ย้าย: จับคู่คลาสที่ย้าย ไม่สร้างใหม่
-- ============================================================
select public.override_class_session(:'s2', '12:00', '13:00', 'basic', null, null, 20);
reset role;
select pg_temp.check((select (session_id, starts_at) = (:'s2'::uuid, '12:00'::time) from public._regular_plan(
  'f2000000-0000-0000-0000-000000000001', array[:'sched']::uuid[], pg_temp.today() + 8, 1, pg_temp.today() + 8, null)),
  'แผนคาบประจำใช้คลาสและเวลาที่ย้ายแล้ว');
select pg_temp.check(public._session_of(:'sched', pg_temp.today() + 8) = :'s2', 'จองตามแผนหาแถวที่ย้ายเจอ');

-- ============================================================
-- กลับเป็นรายสัปดาห์
-- ============================================================
set local role authenticated;
select public.revert_class_session(:'s1') as r \gset
select pg_temp.check((select (starts_at, class_type, is_override) = ('17:00'::time, 'basic'::public.class_type, false)
  and capacity = 20 from public.class_sessions where id = :'s1')
  and (select count(*) from public.bookings where class_session_id = :'s1') = 2 and :'r'::jsonb ->> 'notified' = '1',
  'กลับเป็นรายสัปดาห์ได้แถวเดิม การจองยังอยู่ และแจ้งอีกครั้ง');
select pg_temp.check(pg_temp.err(format($q$select public.revert_class_session(%L)$q$, :'s1')) = 'NOT_OVERRIDDEN',
  'คลาสที่ไม่ได้แก้เฉพาะวันย้อนกลับไม่ได้');

-- ============================================================
-- ปิดและเปิดคาบประจำ
-- ============================================================
select public.set_class_schedule_active(:'sched', false) as r \gset
select pg_temp.check(:'r'::jsonb ->> 'kept' = '1'
  and (select not cancelled from public.class_sessions where id = :'s1')
  and (select cancelled and cancel_reason = 'schedule_off' from public.class_sessions where id = :'s2'),
  'ปิดคาบประจำ: คลาสที่ไม่มีคนจองถูกปิด ที่มีคนจองยังอยู่');
select public.set_class_schedule_active(:'sched', true);
select pg_temp.check((select not cancelled and cancel_reason is null from public.class_sessions where id = :'s2'),
  'เปิดอีกครั้งคลาสกลับมา');
-- คาบใหม่ในช่องของคาบที่ปิดแล้ว ได้คลาสจริง
select public.set_class_schedule_active(:'sched', false);
select public.add_class_schedule('b1000000-0000-0000-0000-000000000001', extract(dow from pg_temp.today() + 1)::int,
  '17:00', '18:30', 'run', null, null, null) ->> 'id' as sched2 \gset
select pg_temp.check((select count(*) from public.class_sessions where schedule_id = :'sched2' and not cancelled
  and class_date >= pg_temp.today() + 8) >= 11, 'คาบใหม่ใช้ช่องของคาบที่ปิดแล้วได้');
rollback;
