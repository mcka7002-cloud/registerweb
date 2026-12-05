-- ทดสอบ supabase/dev/test_panel.sql (หน้าทดสอบในเครื่อง /dev): ข้อมูลทดสอบแต่ละชุดต้องให้ผลตามที่บอกไว้
-- ไฟล์นั้นไม่ใช่ migration จึงโหลดที่นี่ภายใน transaction แล้ว rollback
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

-- stub ใช้ test.uid แต่ Supabase จริงอ่านจาก JWT claim
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

\ir ../dev/test_panel.sql

select pg_temp.check(pg_temp.err($$select public.dev_setup('ready')$$) = 'DEV_ONLY', 'dev: ไม่มีผู้ใช้ทดสอบ → dev_setup ไม่ทำงาน');
select pg_temp.check(pg_temp.err($$select public.dev_nightly(current_date)$$) = 'DEV_ONLY', 'dev: ไม่มีผู้ใช้ทดสอบ → dev_nightly ไม่ทำงาน');

insert into auth.users (id, email, raw_user_meta_data) values
  ('d0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('d0000000-0000-0000-0000-000000000002', 'manager@demo.test', '{"full_name":"ผู้จัดการ"}'),
  ('d0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครู"}'),
  ('d0000000-0000-0000-0000-000000000004', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('d0000000-0000-0000-0000-000000000005', 'kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}');
update public.profiles set role = 'admin' where email = 'admin@demo.test';
update public.profiles set role = 'branch_manager' where email = 'manager@demo.test';
update public.profiles set role = 'teacher' where email = 'teacher@demo.test';
update public.profiles set role = 'kiosk' where email = 'kiosk@demo.test';
insert into public.branches (id, code, name) values ('d1000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก');
insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate)
  values ('d1000000-0000-0000-0000-000000000001', true, true, 7);
insert into public.profile_branches (profile_id, branch_id)
  select id, 'd1000000-0000-0000-0000-000000000001' from public.profiles where role <> 'customer';
-- สาขาขายได้เฉพาะแพ็กเกจที่มีคลาสประเภทนั้นในตารางเรียน (MVP3a)
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at)
  values ('d1000000-0000-0000-0000-000000000001', 1, '17:00', '18:00');

-- สแกนบัตรที่คลาสตอนนี้ในนามเครื่องเช็คชื่อ
create function pg_temp.scan(p_setup jsonb) returns jsonb language plpgsql as $$
declare v_class uuid; v jsonb;
begin
  select id into v_class from public.class_sessions
   where class_date = public.bkk_today() and ends_at > (now() at time zone 'Asia/Bangkok')::time
   order by starts_at limit 1;
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000005', true);
  v := public.record_checkin(gen_random_uuid(), 'd1000000-0000-0000-0000-000000000001', p_setup ->> 'code', now(), v_class);
  perform set_config('request.jwt.claim.sub', '', true);
  return v;
end $$;

select pg_temp.check(public.dev_setup('class_now') ? 'class_time', 'dev class_now: คืนเวลาคลาส');
select pg_temp.check(public.dev_setup('class_now') = public.dev_setup('class_now')
  and (select count(*) from public.class_sessions) = 1, 'dev class_now: กดซ้ำใช้คลาสเดิม');
select pg_temp.check((select count(*) from public.class_session_teachers t join public.profiles p on p.id = t.teacher_id
  where p.email = 'teacher@demo.test') = 1, 'dev class_now: ครูทดสอบเป็นครูประจำคลาส');

-- ผู้ทดสอบเปลี่ยนครูประจำคลาสเอง แล้วสร้างข้อมูลชุดอื่นต่อ: ครูที่ตั้งไว้ต้องอยู่
update public.class_session_teachers set teacher_id = 'd0000000-0000-0000-0000-000000000002';
select pg_temp.check(pg_temp.scan(public.dev_setup('ready')) ->> 'status' = 'ok', 'dev ready: เช็คชื่อได้');
select pg_temp.check((select array_agg(teacher_id) = array['d0000000-0000-0000-0000-000000000002'::uuid]
  from public.class_session_teachers), 'dev ready: ไม่เปลี่ยนครูที่ผู้ทดสอบตั้งไว้');
select pg_temp.check(pg_temp.scan(public.dev_setup('no_sessions')) ->> 'problem' = 'ครั้งคงเหลือ = 0', 'dev no_sessions: ครั้งหมด');
select pg_temp.check(pg_temp.scan(public.dev_setup('expired')) ->> 'problem' = 'แพ็กเกจหมดอายุ', 'dev expired: แพ็กเกจหมดอายุ');
select pg_temp.check(pg_temp.scan(public.dev_setup('other_branch')) ->> 'problem' = 'แพ็กเกจของสาขาอื่น', 'dev other_branch: แพ็กเกจของสาขาอื่น');
select pg_temp.check(pg_temp.scan(public.dev_setup('other_branch')) ->> 'problem' = 'แพ็กเกจของสาขาอื่น'
  and (select count(*) from public.branches) = 2, 'dev other_branch: กดซ้ำได้ ไม่สร้างสาขาเพิ่ม');

create temp table s as select public.dev_setup('membership_expired') j;
select pg_temp.check((select membership_expires_on = public.bkk_today() - 1 from public.students
  where code = (select j ->> 'code' from s)), 'dev membership_expired: สมาชิกหมดเมื่อวาน');
select set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000004', true);
select pg_temp.check((public.purchase_options((select (j ->> 'student_id')::uuid from s)) ->> 'membership_required')::boolean,
  'dev membership_expired: ผู้ปกครองต้องต่อสมาชิก');
select set_config('request.jwt.claim.sub', '', true);

truncate s;
insert into s select public.dev_setup('slip_waiting');
select pg_temp.check((select o.status = 'pending_review' and o.account_id = 'd0000000-0000-0000-0000-000000000004'
  from public.orders o where o.slip_path = (select j ->> 'slip_path' from s)), 'dev slip_waiting: สลิปรอครูตรวจ');

truncate s;
insert into s select public.dev_setup('exam_ready');
select pg_temp.check(public.exam_eligible((select (j ->> 'student_id')::uuid from s)), 'dev exam_ready: สอบเลื่อนสายได้');

truncate s;
insert into s select public.dev_setup('pick_days');
select pg_temp.check((select p.regular_schedules is null and p.weekly_limit = 2 and p.status = 'active'
                        and not exists (select 1 from public.bookings b where b.student_package_id = p.id)
                        from public.student_packages p where p.student_id = (select (j ->> 'student_id')::uuid from s)),
  'dev pick_days: จ่ายแล้ว ยังไม่มีวันเรียน ให้ผู้ปกครองเลือกเอง');

select pg_temp.check(pg_temp.err($$select public.dev_setup('nope')$$) = 'BAD_INPUT', 'dev: ชื่อชุดไม่รู้จัก = BAD_INPUT');
select pg_temp.check(coalesce(auth.uid()::text, '') = '', 'dev: ไม่ค้างเป็นผู้ใช้อื่นหลังทำเสร็จ');

-- งานทุกคืนของวันพรุ่งนี้: จองวันนี้แล้วไม่มา = ขาด 4 (ครั้งหมด, หมดอายุ, สาขาอื่น 2) · แพ็กเกจหมดอายุ 1
-- สมาชิกไม่มีผล 2 (membership_expired และ slip_waiting ที่ยังไม่ได้จ่ายค่าสมาชิก)
create temp table nightly as select public.dev_nightly(public.bkk_today() + 1) j;
select pg_temp.check((select j from nightly) = '{"absent": 4, "expired": 1, "inactive": 2}',
  'dev_nightly: คืนจำนวนที่เปลี่ยน ' || (select j::text from nightly));
select pg_temp.check((select count(*) from public.bookings where status = 'absent') = 4, 'dev_nightly: จองแล้วไม่มา = ขาด');

set local role anon;
select pg_temp.check(pg_temp.err($$select public._dev_act_as('d0000000-0000-0000-0000-000000000001')$$) like 'permission denied%',
  'dev: API เรียกฟังก์ชันภายในไม่ได้');
reset role;

rollback;
