-- ทดสอบ migration 20261205000001_mvp2_2 (ประวัติการแก้ไข, ใบเสร็จ, วันที่โอน, แอดมินคนที่ 2, ยอดขายรายเดือน,
-- ความยินยอม, ตรวจสุขภาพระบบ) · สัญญางาน docs/mvp2.2/contracts.md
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
grant execute on all functions in schema pg_temp to anon, authenticated;

grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- 1 admin · 2 ผู้จัดการ BKK · 3 ครู BKK · 4 ครู CNX · 5 ผู้ปกครอง · 6 admin คนที่ 2 · 7 ผู้ปกครองคนที่สอง
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'manager@demo.test', '{"full_name":"ผู้จัดการ"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูเชียงใหม่"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}'),
  ('a0000000-0000-0000-0000-000000000006', 'admin2@demo.test', '{"full_name":"แอดมินสอง"}'),
  ('a0000000-0000-0000-0000-000000000007', 'parent2@demo.test', '{"full_name":"คุณพ่อ"}');
update public.profiles set role = 'admin' where id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000006');
update public.profiles set role = 'branch_manager' where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004');
insert into public.branches (id, code, name, address, tax_id) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก', '1 ถนนเดิม', '0105500000001'),
  ('b0000000-0000-0000-0000-000000000002', 'CNX', 'สาขาเชียงใหม่', null, null);
insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate) values
  ('b0000000-0000-0000-0000-000000000001', true, true, 7), ('b0000000-0000-0000-0000-000000000002', false, true, 7);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002');
insert into public.class_schedules (branch_id, weekday, starts_at, ends_at) values
  ('b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00');
select id as tpl from public.package_templates where name = '4 ครั้ง / 30 วัน' \gset

-- ============================================================
-- B-114 ประวัติการเขียนตาราง ตรง ๆ (ไม่ผ่านฟังก์ชัน)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
update public.package_templates set price = 1900 where id = :'tpl';
select pg_temp.check((select data = '{"changes":{"price":[1800,1900]}}' and actor_id = auth.uid() and entity_id = :'tpl'
  from public.audit_logs where action = 'update_setting' and entity = 'package_templates'), 'แก้ราคา: มีค่าเดิม ค่าใหม่ และผู้แก้');
update public.package_templates set price = 1900 where id = :'tpl';
select pg_temp.check((select count(*) = 1 from public.audit_logs where entity = 'package_templates'), 'บันทึกโดยไม่เปลี่ยนค่า ไม่มีประวัติเพิ่ม');
update public.package_templates set price = 1800 where id = :'tpl';
update public.branch_settings set promptpay_id = '0899999999', updated_at = now() where branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.check((select data -> 'changes' ? 'promptpay_id' and not data -> 'changes' ? 'updated_at'
  and branch_id = 'b0000000-0000-0000-0000-000000000001' and entity_id = branch_id
  from public.audit_logs where entity = 'branch_settings'), 'แก้เลขพร้อมเพย์: ติดสาขา ไม่เก็บ updated_at');
update public.profiles set role = 'branch_manager', full_name = 'ชื่อใหม่' where id = 'a0000000-0000-0000-0000-000000000003';
select pg_temp.check((select data = '{"changes":{"role":["teacher","branch_manager"],"full_name":true}}' from public.audit_logs where entity = 'profiles'),
  'เปลี่ยนสิทธิ์: เก็บ role เดิมและใหม่ ไม่เก็บชื่อ');
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000003';
insert into public.profile_branches (profile_id, branch_id) values ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001');
delete from public.profile_branches where profile_id = 'a0000000-0000-0000-0000-000000000004' and branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.check((select array_agg(action order by id) = array['create_setting', 'delete_setting']
  and bool_and(entity_id = 'a0000000-0000-0000-0000-000000000004') from public.audit_logs where entity = 'profile_branches'),
  'เพิ่มและถอนสาขาของผู้ใช้: มีประวัติทั้งสองครั้ง');
update public.belt_ranks set classes_required = 13 where id = 0;
select pg_temp.check((select entity_id is null and data ->> 'key' = '0' and data -> 'changes' -> 'classes_required' = '[12, 13]'
  from public.audit_logs where entity = 'belt_ranks'), 'ตารางที่ไม่มีรหัส uuid: เก็บรหัสไว้ใน key');
update public.belt_ranks set classes_required = 12 where id = 0;
select public.generate_class_sessions('b0000000-0000-0000-0000-000000000001', pg_temp.today(), pg_temp.today() + 7);
select pg_temp.check((select count(*) filter (where action = 'generate_sessions') = 1 and count(*) filter (where action = 'create_setting') = 0
  from public.audit_logs where entity = 'class_sessions'), 'เขียนผ่านฟังก์ชัน ไม่บันทึกซ้ำ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) = 0 from public.audit_logs), 'ครูอ่านประวัติการแก้ไขไม่ได้');
select pg_temp.check(pg_temp.err($q$insert into public.guardians (student_id, full_name, relation, phones)
  values (gen_random_uuid(), 'ก', 'แม่', array['0800000000'])$q$) like '%row-level security%', 'guardians: เขียนตรงไม่ได้ ต้องผ่านฟังก์ชัน');
reset role;
select pg_temp.check((select count(*) = 0 from pg_policies p
  where p.schemaname = 'public' and p.cmd in ('ALL', 'INSERT', 'UPDATE', 'DELETE') and p.roles && array['authenticated', 'public']::name[]
    and p.tablename not in ('data_requests', 'registrations', 'teacher_day_claims')
    and not exists (select 1 from pg_trigger g where g.tgrelid = format('public.%I', p.tablename)::regclass and g.tgname = 'audit_direct_write')),
  'ทุกตารางที่เขียนตรงได้มีประวัติ (เพิ่มตารางใหม่ต้องใส่ trigger audit_direct_write)');

-- ============================================================
-- B-115 แก้ข้อมูลนักเรียน: ค่าเดิมคู่ค่าใหม่
-- ============================================================
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent) values
  ('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005',
   '{"first_name":"ต้น","last_name":"ใจดี","first_name_en":"Ton","last_name_en":"Jaidee","nickname":"เดิม","birth_date":"2017-05-01"}', true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select (public.approve_registration('d0000000-0000-0000-0000-000000000001', '{}') ->> 'student_id') as sid \gset
select public.update_student(:'sid', '{"nickname":"ใหม่","emergency_phone":"0811111111","first_name":"ต้น"}');
reset role;
select pg_temp.check((select data = '{"changes":{"nickname":["เดิม","ใหม่"],"emergency_phone":true}}' from public.audit_logs
  where action = 'update' and entity_id = :'sid'), 'แก้นักเรียน: ค่าเดิมคู่ค่าใหม่ ไม่เก็บเบอร์ฉุกเฉิน ไม่บันทึกช่องที่ไม่เปลี่ยน');
set local role authenticated;
select public.update_student(:'sid', '{"nickname":"ใหม่"}');
reset role;
select pg_temp.check((select count(*) = 1 from public.audit_logs where action = 'update' and entity_id = :'sid'), 'ไม่มีอะไรเปลี่ยน ไม่มีประวัติ');

rollback;
