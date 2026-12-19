-- ทดสอบ migration 20261219000001_kiosk_old_students (คำถาม Story ข้อ 163–170)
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
create function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('test.uid', 'c0000000-0000-0000-0000-00000000000' || u, true) $$;
create function pg_temp.token(n text) returns text language sql as $$
  select token from public.old_student_invites where first_name = n $$;
create function pg_temp.invite(n text) returns uuid language sql as $$
  select id from public.old_student_invites where first_name = n $$;
grant usage on schema public, auth to anon, authenticated;

-- 1 เจ้าของ · 2 ครูสาขา K · 3 ผู้ปกครอง · 4 เครื่องเช็คชื่อ K · 5 ครูสาขาอื่น
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000001', 'k-admin@demo.test', '{"full_name":"เจ้าของ"}'),
  ('c0000000-0000-0000-0000-000000000002', 'k-teacher@demo.test', '{"full_name":"ครู"}'),
  ('c0000000-0000-0000-0000-000000000003', 'k-parent@demo.test', '{"full_name":"แม่"}'),
  ('c0000000-0000-0000-0000-000000000004', 'k-kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}'),
  ('c0000000-0000-0000-0000-000000000005', 'k-other@demo.test', '{"full_name":"ครูอื่น"}');
update public.profiles set role = 'admin' where id = 'c0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id in ('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005');
update public.profiles set role = 'kiosk' where id = 'c0000000-0000-0000-0000-000000000004';
insert into public.branches (id, code, name) values
  ('c1000000-0000-0000-0000-000000000001', 'KOS', 'สาขาคีออส'), ('c1000000-0000-0000-0000-000000000002', 'KOT', 'สาขาอื่น');
insert into public.profile_branches (profile_id, branch_id) values
  ('c0000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000005', 'c1000000-0000-0000-0000-000000000002');

insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, class_type) values
  ('c1000000-0000-0000-0000-000000000001', 1, '16:00', '17:30', 'basic');

-- เที่ยงคืนไทย (ข้อ 166)
select pg_temp.check(public._bkk_next_midnight('2026-12-19 23:50+07') = '2026-12-20 00:00+07', 'สร้าง 23:50 หมดเที่ยงคืนคืนนั้น');
select pg_temp.check(public._bkk_next_midnight('2026-12-19 00:00+07') = '2026-12-20 00:00+07', 'สร้างเที่ยงคืนตรง ใช้ได้ทั้งวัน');
select pg_temp.check(public._bkk_next_midnight('2026-12-19 18:00+00') = '2026-12-21 00:00+07', 'คิดตามวันไทย ไม่ใช่วัน UTC');

-- สวิตช์เริ่มต้นปิด
select pg_temp.as_user('4');
select pg_temp.check(pg_temp.err($$ select public.add_kiosk_student('c1000000-0000-0000-0000-000000000001', 'ก', 'ข') $$) = 'KIOSK_OLD_OFF', 'ปิดอยู่เพิ่มไม่ได้');
insert into public.branch_settings (branch_id, old_student_kiosk_enabled) values ('c1000000-0000-0000-0000-000000000001', true)
  on conflict (branch_id) do update set old_student_kiosk_enabled = true;

-- สิทธิ์
select pg_temp.check(pg_temp.err($$ select public.add_kiosk_student('c1000000-0000-0000-0000-000000000001', ' ', 'ข') $$) = 'NAME_REQUIRED', 'ต้องมีชื่อ');
select pg_temp.as_user('3');
select pg_temp.check(pg_temp.err($$ select public.add_kiosk_student('c1000000-0000-0000-0000-000000000001', 'ก', 'ข') $$) = 'FORBIDDEN', 'ผู้ปกครองเพิ่มไม่ได้');
select pg_temp.check(pg_temp.err($$ select public.kiosk_students('c1000000-0000-0000-0000-000000000001') $$) = 'FORBIDDEN', 'ผู้ปกครองดูรายการไม่ได้');
select pg_temp.as_user('5');
select pg_temp.check(pg_temp.err($$ select public.kiosk_students('c1000000-0000-0000-0000-000000000001') $$) = 'FORBIDDEN', 'ครูสาขาอื่นดูไม่ได้');

select pg_temp.as_user('4');
select public.add_kiosk_student('c1000000-0000-0000-0000-000000000001', 'เด็กหนึ่ง', 'ใจดี');
select public.add_kiosk_student('c1000000-0000-0000-0000-000000000001', 'เด็กสอง', 'ใจดี');
select pg_temp.check(jsonb_array_length(public.kiosk_students('c1000000-0000-0000-0000-000000000001') -> 'items') = 2, 'เครื่องเช็คชื่อเห็นรายการ');
select pg_temp.check(pg_temp.err(format($$ select public.delete_kiosk_student(%L) $$, pg_temp.invite('เด็กสอง'))) = 'FORBIDDEN', 'เครื่องเช็คชื่อลบไม่ได้');

-- ออก QR ใหม่: ของเดิมใช้ไม่ได้
create temp table old_token as select pg_temp.token('เด็กสอง') as t;
select public.renew_kiosk_student(pg_temp.invite('เด็กสอง'));
select pg_temp.as_user('3');
select pg_temp.check(pg_temp.err(format($$ select public.kiosk_student_info(%L) $$, (select t from old_token))) = 'INVITE_INVALID', 'QR เดิมใช้ไม่ได้หลังออกใหม่');

-- ลบ: QR ใช้ไม่ได้ทันที
create temp table gone as select pg_temp.token('เด็กสอง') as t;
select pg_temp.as_user('2');
select public.delete_kiosk_student(pg_temp.invite('เด็กสอง'));
select pg_temp.as_user('3');
select pg_temp.check(pg_temp.err(format($$ select public.kiosk_student_info(%L) $$, (select t from gone))) = 'INVITE_INVALID', 'ลบแล้ว QR ใช้ไม่ได้');

-- ปิดสวิตช์: เพิ่มใหม่และออก QR ใหม่ไม่ได้ แต่ QR เดิมยังใช้ได้ (ข้อ 169)
update public.branch_settings set old_student_kiosk_enabled = false where branch_id = 'c1000000-0000-0000-0000-000000000001';
select pg_temp.as_user('4');
select pg_temp.check(pg_temp.err(format($$ select public.renew_kiosk_student(%L) $$, pg_temp.invite('เด็กหนึ่ง'))) = 'KIOSK_OLD_OFF', 'ปิดแล้วออก QR ใหม่ไม่ได้');
select pg_temp.as_user('3');
select pg_temp.check(public.kiosk_student_info(pg_temp.token('เด็กหนึ่ง')) ->> 'first_name' = 'เด็กหนึ่ง', 'ปิดแล้ว QR เดิมยังเปิดได้');

select pg_temp.check(pg_temp.err(format($$ select public.submit_kiosk_registration(%L, '{"birth_date":"2018-01-01"}', false, false, 'v1') $$,
  pg_temp.token('เด็กหนึ่ง'))) = 'GUARDIAN_REQUIRED', 'เด็กต้องมีผู้ปกครอง');
select public.submit_kiosk_registration(pg_temp.token('เด็กหนึ่ง'),
  '{"first_name":"ปลอม","last_name":"ปลอม","first_name_en":"Dek","last_name_en":"Jaidee","birth_date":"2018-01-01",
    "guardians":[{"full_name":"แม่","relation":"แม่","phones":["0812345678"]}]}', false, false, 'v1');
select pg_temp.check((select r.old_student and r.status = 'pending' and r.payload ->> 'first_name' = 'เด็กหนึ่ง'
  from public.registrations r join public.old_student_invites i on i.registration_id = r.id), 'เข้าคิวอนุมัติ ชื่อมาจากรายการ');
select pg_temp.check((select count(*) = 3 from public.consent_log c join public.old_student_invites i on i.registration_id = c.registration_id), 'บันทึกความยินยอม');
select pg_temp.check(pg_temp.err(format($$ select public.submit_kiosk_registration(%L, '{}', false, false, 'v1') $$,
  pg_temp.token('เด็กหนึ่ง'))) = 'INVITE_INVALID', 'QR ใช้ได้ครั้งเดียว');

-- อนุมัติพร้อมสายและสมาชิก
create temp table reg as select registration_id as id from public.old_student_invites where first_name = 'เด็กหนึ่ง';
select pg_temp.check(pg_temp.err(format($$ select public.approve_old_registration(%L, '{}', '{}') $$, (select id from reg))) = 'FORBIDDEN', 'ผู้ปกครองอนุมัติไม่ได้');
select pg_temp.as_user('2');
select pg_temp.check(jsonb_array_length(public.approve_old_registration((select id from reg), '{}', '{"belt":"99"}') -> 'errors') = 1, 'สายผิดไม่อนุมัติ');
select pg_temp.check((select status = 'pending' from public.registrations where id = (select id from reg)), 'ยังรออนุมัติ');
select public.approve_old_registration((select id from reg), '{}',
  jsonb_build_object('belt', '1', 'exam_count', '5', 'membership_expires_on', (public.bkk_today() + 100)::text,
    'package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', (public.bkk_today() + 10)::text));
select pg_temp.check((select p.sessions_total = 8 and p.sessions_used = 5 and p.price = 0 and p.carried_over
  from public.student_packages p join public.registrations r on r.student_id = p.student_id where r.id = (select id from reg)), 'ยกแพ็กเกจมา ไม่มีใบเสร็จ');
select pg_temp.check((select s.belt_rank_id = 1 and s.exam_counter = 5 and s.membership_expires_on = public.bkk_today() + 100
  from public.students s join public.registrations r on r.student_id = s.id where r.id = (select id from reg)), 'ใส่สาย จำนวนครั้ง และอายุสมาชิก');
select pg_temp.check((select count(*) = 1 from public.student_accounts a join public.registrations r on r.student_id = a.student_id
  where r.id = (select id from reg) and a.account_id = 'c0000000-0000-0000-0000-000000000003'), 'ผู้ปกครองเชื่อมกับลูก');

rollback;
