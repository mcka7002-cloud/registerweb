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
  ('b0000000-0000-0000-0000-000000000001', 1, '17:00', '18:00'), ('b0000000-0000-0000-0000-000000000002', 1, '17:00', '18:00');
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
   '{"first_name":"ต้น","last_name":"ใจดี","first_name_en":"Ton","last_name_en":"Jaidee","nickname":"เดิม","birth_date":"2017-05-01","guardians":[{"full_name":"คุณแม่","relation":"แม่","phones":["0810000000"]}]}', true);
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

-- ============================================================
-- B-116 ใบเสร็จเก็บข้อมูลผู้ขาย · B-119 วันที่รับเงินจริง
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select (public.sell_package(:'sid', :'tpl', true, 'cash') ->> 'document_id') as doc1 \gset
reset role;
select pg_temp.check((select paid_on = pg_temp.today() from public.documents where id = :'doc1'), 'ขายหน้าร้าน: วันที่ชำระ = วันนี้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
update public.branches set name = 'สาขาใหม่', address = '2 ถนนใหม่', tax_id = '0105500000002', legal_name = 'บริษัท ทดสอบ จำกัด',
  tax_branch_code = '00001' where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.check(pg_temp.err($q$update public.branches set tax_branch_code = '1' where code = 'BKK'$q$) like '%check%', 'รหัสสาขาสรรพากรต้องมี 5 หลัก');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select (public.sell_package(:'sid', :'tpl', false, 'cash') ->> 'document_id') as doc2 \gset
reset role;
select pg_temp.check((select seller_branch = 'สาขาหลัก' and seller_address = '1 ถนนเดิม' and seller_tax_id = '0105500000001'
  and seller_name is null and seller_branch_code is null from public.documents where id = :'doc1'), 'แก้สาขาแล้ว ใบเสร็จเก่าไม่เปลี่ยน');
select pg_temp.check((select seller_branch = 'สาขาใหม่' and seller_address = '2 ถนนใหม่' and seller_tax_id = '0105500000002'
  and seller_name = 'บริษัท ทดสอบ จำกัด' and seller_branch_code = '00001' from public.documents where id = :'doc2'), 'ใบเสร็จใหม่ใช้ข้อมูลผู้ขายใหม่');
select pg_temp.check(pg_temp.err(format('update public.documents set total = 1 where id = %L', :'doc1')) = 'DOCUMENT_LOCKED'
  and pg_temp.err(format('update public.documents set seller_name = %L where id = %L', 'x', :'doc1')) = 'DOCUMENT_LOCKED',
  'แก้ยอดหรือผู้ขายบนใบเสร็จไม่ได้');

-- วันที่โอนที่ผู้ปกครองส่ง
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent) values
  ('d0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005',
   '{"first_name":"ฟ้า","last_name":"ใจดี","first_name_en":"Fah","last_name_en":"Jaidee","birth_date":"2018-01-01","guardians":[{"full_name":"คุณแม่","relation":"แม่","phones":["0810000000"]}]}', true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select (public.approve_registration('d0000000-0000-0000-0000-000000000002', '{}') ->> 'student_id') as sid2 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format('select public.request_package_purchase(%L, %L, true, %L, %L, %L)', :'sid2', :'tpl', 'transfer',
    'a0000000-0000-0000-0000-000000000005/s1.jpg', pg_temp.today() + 1)) = 'BAD_TRANSFER_DATE'
  and pg_temp.err(format('select public.request_package_purchase(%L, %L, true, %L, %L, %L)', :'sid2', :'tpl', 'transfer',
    'a0000000-0000-0000-0000-000000000005/s1.jpg', pg_temp.today() - 31)) = 'BAD_TRANSFER_DATE', 'วันที่โอนพรุ่งนี้ หรือเกิน 30 วัน ไม่รับ');
select (public.request_package_purchase(:'sid2', :'tpl', true, 'transfer', 'a0000000-0000-0000-0000-000000000005/s1.jpg',
  pg_temp.today() - 30) ->> 'order_id') as ord1 \gset
reset role;
select pg_temp.check((select transferred_on = pg_temp.today() - 30 from public.orders where id = :'ord1'), 'วันที่โอน 30 วันก่อน รับได้');
-- โอนสิ้นเดือนก่อน ยืนยันเดือนนี้ (ตั้งวันตรง ๆ: วันที่ 31 ของเดือนจะห่างเกิน 30 วัน)
update public.orders set transferred_on = date_trunc('month', pg_temp.today())::date - 1 where id = :'ord1';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.review_order(:'ord1', true, null) as ok1 \gset
reset role;
select pg_temp.check((select d.paid_on = date_trunc('month', pg_temp.today())::date - 1 and d.doc_no like 'RC-BKK-' || extract(year from pg_temp.today()) || '-%'
  and (d.issued_at at time zone 'Asia/Bangkok')::date = pg_temp.today() from public.documents d where d.order_id = :'ord1'),
  'สลิปโอนสิ้นเดือนก่อน: วันที่ชำระเดือนก่อน เลขและวันที่ออกใบเสร็จเป็นวันนี้');
select pg_temp.check((select paid_on = date_trunc('month', pg_temp.today())::date - 1 and must_start_by = (paid_on + interval '1 year')::date
  from public.student_packages where student_id = :'sid2')
  and (select starts_on = date_trunc('month', pg_temp.today())::date - 1 from public.memberships where student_id = :'sid2'),
  'แพ็กเกจและสมาชิกนับจากวันที่โอน');

-- สลิปที่ส่งก่อนมีช่องวันที่โอน
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select (public.request_package_purchase(:'sid2', :'tpl', false, 'transfer', 'a0000000-0000-0000-0000-000000000005/s2.jpg') ->> 'order_id') as ord2 \gset
reset role;
select pg_temp.check((select transferred_on = pg_temp.today() from public.orders where id = :'ord2'), 'ไม่ส่งวันที่โอน (เว็บรุ่นเดิม) = วันนี้');
update public.orders set transferred_on = null, created_at = now() - interval '5 days' where id = :'ord2';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.review_order(:'ord2', true, null);
reset role;
select pg_temp.check((select paid_on = pg_temp.today() - 5 from public.documents where order_id = :'ord2'), 'สลิปเก่าที่ไม่มีวันที่โอน: ใช้วันที่ส่งสลิป');

-- ครูแก้วันที่โอนตามสลิป
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select (public.request_package_purchase(:'sid2', :'tpl', false, 'transfer', 'a0000000-0000-0000-0000-000000000005/s3.jpg', pg_temp.today()) ->> 'order_id') as ord3 \gset
reset role;
update public.orders set created_at = now() - interval '35 days', transferred_on = pg_temp.today() - 36 where id = :'ord3';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.review_order(%L, true, null, %L)', :'ord3', pg_temp.today() - 34)) = 'BAD_TRANSFER_DATE'
  and pg_temp.err(format('select public.review_order(%L, true, null, %L)', :'ord3', pg_temp.today() - 66)) = 'BAD_TRANSFER_DATE',
  'ครูแก้วันที่โอน: หลังวันที่ส่งสลิป หรือก่อนเกิน 30 วัน ไม่รับ');
select public.review_order(:'ord3', true, null, pg_temp.today() - 40);
reset role;
select pg_temp.check((select paid_on = pg_temp.today() - 40 from public.documents where order_id = :'ord3')
  and (select data -> 'transferred_on' = jsonb_build_array(pg_temp.today() - 36, pg_temp.today() - 40) and data ->> 'paid_on' = (pg_temp.today() - 40)::text
       from public.audit_logs where action = 'approve_slip' and entity_id = :'ord3'), 'ครูแก้วันที่โอน: ใช้วันที่แก้ ประวัติมีทั้งสองวัน');
select pg_temp.check(not exists (select 1 from public.audit_logs where action = 'approve_slip' and entity_id = :'ord1' and data ? 'transferred_on'),
  'ไม่ได้แก้วันที่โอน: ประวัติไม่มีคู่วันที่');

-- เปิดหรือปิด VAT ระหว่างที่สลิปรอตรวจ: อัตราบนใบเสร็จต้องตรงกับยอดที่คิดตอนส่ง
update public.branch_settings set vat_enabled = false where branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select (public.request_package_purchase(:'sid2', :'tpl', false, 'transfer', 'a0000000-0000-0000-0000-000000000005/s4.jpg', pg_temp.today()) ->> 'order_id') as ord4 \gset
reset role;
update public.branch_settings set vat_enabled = true where branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.review_order(:'ord4', true, null);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select (public.request_package_purchase(:'sid2', :'tpl', false, 'transfer', 'a0000000-0000-0000-0000-000000000005/s5.jpg', pg_temp.today()) ->> 'order_id') as ord5 \gset
reset role;
update public.branch_settings set vat_enabled = false where branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select public.review_order(:'ord5', true, null);
reset role;
update public.branch_settings set vat_enabled = true where branch_id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.check((select vat_rate = 0 and vat_amount = 0 from public.documents where order_id = :'ord4'), 'ส่งตอนปิด VAT ยืนยันตอนเปิด: ใบเสร็จไม่มี VAT');
select pg_temp.check((select vat_rate = 7 and vat_amount > 0 from public.documents where order_id = :'ord5'), 'ส่งตอนเปิด VAT ยืนยันตอนปิด: ใบเสร็จยังเป็น VAT 7%');

-- ============================================================
-- B-117 ยกเลิกใบเสร็จต้องให้แอดมินอีกคนอนุมัติ
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select public.request_void_document(:'doc2', 'คิดเงินผิด');
select pg_temp.check(pg_temp.err(format('select public.review_void_document(%L, true, null)', :'doc2')) = 'SAME_PERSON'
  and (select status = 'issued' from public.documents where id = :'doc2'), 'แอดมินอนุมัติคำขอของตัวเองไม่ได้');
select public.review_void_document(:'doc2', false, 'ถอนคำขอ');
select pg_temp.check((select void_requested_at is null and status = 'issued' from public.documents where id = :'doc2'), 'แอดมินถอนคำขอของตัวเองได้');
select public.request_void_document(:'doc2', 'คิดเงินผิด');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select public.review_void_document(:'doc2', true, null);
select pg_temp.check((select status = 'void' and voided_by = 'a0000000-0000-0000-0000-000000000006' from public.documents where id = :'doc2'), 'แอดมินอีกคนอนุมัติได้');

-- ============================================================
-- B-119 ยอดขายรายเดือน (วันที่ชำระ)
-- ============================================================
-- ใบเสร็จที่ชำระเดือนก่อน แล้วยกเลิกเดือนนี้: ord2 ย้ายวันชำระไปเดือนก่อน (ปิดล็อกชั่วคราวเฉพาะเทสต์)
reset role;
alter table public.documents disable trigger documents_locked;
update public.documents set paid_on = date_trunc('month', pg_temp.today())::date - 2 where order_id = :'ord2';
update public.documents set paid_on = date_trunc('month', pg_temp.today())::date - 100 where order_id = :'ord3';
alter table public.documents enable trigger documents_locked;
select id as doc3 from public.documents where order_id = :'ord2' \gset
select id as doc4 from public.documents where order_id = :'ord1' \gset
select date_trunc('month', pg_temp.today())::date as m0, (date_trunc('month', pg_temp.today()) - interval '1 month')::date as m1 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select * from public.sales_month(%L, null, false)', :'m0')) = 'FORBIDDEN', 'ครูดูยอดขายรายเดือนไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select public.request_void_document(:'doc3', 'ซื้อซ้ำ');
select pg_temp.check(pg_temp.err(format('select * from public.sales_month(%L, null, false)', :'m0')) = 'FORBIDDEN', 'ผู้จัดการดูยอดขายรายเดือนไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format('select * from public.sales_month(%L, null, false)', :'m0')) = 'FORBIDDEN', 'ผู้ปกครองดูยอดขายรายเดือนไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.review_void_document(:'doc3', true, null);
select pg_temp.check(pg_temp.err('select * from public.sales_month(null, null, false)') = 'BAD_INPUT', 'ไม่ใส่เดือน BAD_INPUT');
select pg_temp.check((select count(*) = 1 and bool_and(not sold_in_other_month and status = 'void' and voided_on = pg_temp.today() and void_reason = 'ซื้อซ้ำ')
  from public.sales_month(:'m1', null, false) where document_id = :'doc3')
  and (select count(*) = 1 and bool_and(sold_in_other_month and status = 'void') from public.sales_month(:'m0', null, false) where document_id = :'doc3'),
  'ขายเดือนก่อน ยกเลิกเดือนนี้: อยู่ในไฟล์ทั้งสองเดือน');
select pg_temp.check((select count(*) = 1 and bool_and(status = 'void' and not sold_in_other_month) from public.sales_month(:'m0', null, false) where document_id = :'doc2'),
  'ขายและยกเลิกเดือนเดียวกัน: แถวเดียว');
select pg_temp.check((select branch_code = 'BKK' and branch_name = 'สาขาหลัก' and seller_tax_id = '0105500000001' and customer_name <> '' and method = 'cash'
  and items = '4 ครั้ง / 30 วัน + ค่าสมาชิกรายปี' and total = 2800 and subtotal + vat_amount = total and paid_on = pg_temp.today() and issued_on = pg_temp.today()
  from public.sales_month(:'m0', null, false) where document_id = :'doc1'), 'แถวขาย: ผู้ขายเดิม ลูกค้า รายการ วิธีชำระ VAT และวันที่ครบ');
select pg_temp.check((select count(*) = 1 from public.sales_month(:'m1'::date + 14, null, false) where document_id = :'doc4')
  and (select count(*) = 0 from public.sales_month(:'m0', null, false) where document_id = :'doc4'), 'โอนสิ้นเดือนก่อนอยู่เดือนก่อน · ใส่วันไหนของเดือนก็ได้');
-- กรองสาขา
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
reset role;
insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent) values
  ('d0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000007',
   '{"first_name":"นที","last_name":"เหนือ","first_name_en":"Natee","last_name_en":"Nuea","birth_date":"2016-01-01","guardians":[{"full_name":"คุณแม่","relation":"แม่","phones":["0810000000"]}]}', true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
set local role authenticated;
select (public.approve_registration('d0000000-0000-0000-0000-000000000003', '{}') ->> 'student_id') as sid3 \gset
select public.sell_package(:'sid3', :'tpl', true, 'promptpay');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select bool_and(branch_code = 'CNX') and count(*) = 1 from public.sales_month(:'m0', 'b0000000-0000-0000-0000-000000000002', false))
  and (select array_agg(distinct branch_code order by branch_code) = array['BKK', 'CNX'] from public.sales_month(:'m0', null, false))
  and (select array_agg(doc_no) = array_agg(doc_no order by branch_code, doc_no) from public.sales_month(:'m0', null, false)), 'กรองสาขา และเรียงตามสาขาและเลขที่');
select pg_temp.check(not exists (select 1 from public.audit_logs where action = 'export_sales'), 'เปิดดูไม่บันทึกประวัติ');
select count(*) as exported from public.sales_month(:'m0', 'b0000000-0000-0000-0000-000000000002', true) \gset
select pg_temp.check((select data = jsonb_build_object('month', to_char(pg_temp.today(), 'YYYY-MM'), 'rows', :exported)
  and branch_id = 'b0000000-0000-0000-0000-000000000002' and actor_id = auth.uid() from public.audit_logs where action = 'export_sales'), 'ดาวน์โหลดมีประวัติ');
reset role;

-- ============================================================
-- B-120 ความยินยอม
-- ============================================================
insert into auth.users (id, email, raw_user_meta_data) values ('a0000000-0000-0000-0000-000000000008', 'kiosk@demo.test', '{"full_name":"เครื่องเช็คชื่อ"}');
update public.profiles set role = 'kiosk' where id = 'a0000000-0000-0000-0000-000000000008';
insert into public.profile_branches (profile_id, branch_id) values ('a0000000-0000-0000-0000-000000000008', 'b0000000-0000-0000-0000-000000000001');
create function pg_temp.apply(p_id text, p_note text, p_health boolean) returns void language sql as $$
  insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, health_consent, consent_version)
  values (p_id::uuid, 'b0000000-0000-0000-0000-000000000001', auth.uid(),
    jsonb_build_object('first_name', 'ภู', 'last_name', 'ผา', 'first_name_en', 'Phu', 'last_name_en', 'Pha', 'birth_date', '2016-06-01', 'medical_notes', p_note,
      'guardians', '[{"full_name":"คุณแม่","relation":"แม่","phones":["0810000000"]}]'::jsonb),
    true, true, p_health, '2026-12') $$;
grant execute on function pg_temp.apply(text, text, boolean) to authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.check(pg_temp.err($q$select pg_temp.apply('d0000000-0000-0000-0000-000000000011', 'หอบหืด', false)$q$) = 'HEALTH_CONSENT_REQUIRED',
  'สมัครพร้อมข้อควรระวัง แต่ไม่ยินยอมข้อมูลสุขภาพ ไม่รับ');
select pg_temp.apply('d0000000-0000-0000-0000-000000000011', 'หอบหืด', true);
select pg_temp.apply('d0000000-0000-0000-0000-000000000012', '   ', false);
select pg_temp.check((select payload ->> 'medical_notes' is null from public.registrations where id = 'd0000000-0000-0000-0000-000000000012'),
  'ข้อควรระวังมีแต่ช่องว่าง: รับ และไม่เก็บ');
select pg_temp.check((select array_agg(kind || ':' || granted || ':' || version order by kind) = array['health:true:2026-12', 'pdpa:true:2026-12', 'publish:true:2026-12']
  and bool_and(given_by = auth.uid() and student_id is null) from public.consent_log where registration_id = 'd0000000-0000-0000-0000-000000000011'),
  'สมัคร: ประวัติความยินยอม 3 เรื่อง พร้อมรุ่นข้อความ');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check((select count(*) = 0 from public.consent_log where registration_id = 'd0000000-0000-0000-0000-000000000011'), 'ผู้ปกครองคนอื่นไม่เห็นความยินยอม');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check(pg_temp.err($q$select public.approve_registration('d0000000-0000-0000-0000-000000000012', '{"medical_notes":"แพ้นม"}')$q$) = 'HEALTH_CONSENT_REQUIRED',
  'ครูเติมข้อควรระวังตอนอนุมัติ โดยไม่มีความยินยอม ไม่ได้');
select (public.approve_registration('d0000000-0000-0000-0000-000000000011', '{}') ->> 'student_id') as sid4 \gset
select (public.approve_registration('d0000000-0000-0000-0000-000000000012', '{}') ->> 'student_id') as sid5 \gset
reset role;
select pg_temp.check((select s.medical_notes = 'หอบหืด' and s.health_consent_at = r.created_at from public.students s join public.registrations r on r.student_id = s.id where s.id = :'sid4')
  and (select bool_and(student_id = :'sid4') and count(*) = 3 from public.consent_log where registration_id = 'd0000000-0000-0000-0000-000000000011')
  and (select health_consent_at is null and medical_notes is null from public.students where id = :'sid5'), 'อนุมัติ: ความยินยอมตามไปที่นักเรียน');
select pg_temp.check(pg_temp.err('update public.consent_log set granted = false') <> 'NO ERROR' and pg_temp.err('delete from public.consent_log') <> 'NO ERROR',
  'ประวัติความยินยอมแก้และลบไม่ได้');

-- ครูแก้ข้อควรระวัง
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.update_student(%L, %L)', :'sid5', '{"medical_notes":"แพ้นม"}')) = 'HEALTH_CONSENT_REQUIRED',
  'ครูใส่ข้อควรระวัง โดยไม่มีความยินยอม ไม่ได้');
select public.update_student(:'sid5', '{"medical_notes":"","nickname":"ผา"}');
select public.update_student(:'sid4', '{"medical_notes":"หอบหืด พกยาพ่น"}');
reset role;
select pg_temp.check((select medical_notes = 'หอบหืด พกยาพ่น' from public.students where id = :'sid4')
  and (select data = '{"changes":{"medical_notes":true}}' from public.audit_logs where entity_id = :'sid4' and action = 'update'),
  'มีความยินยอม: แก้ข้อควรระวังได้ ประวัติไม่เก็บข้อความ');

-- สิทธิ์และค่าที่รับ
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err(format($q$select public.set_consent(%L, 'health', false, '2026-12', null)$q$, :'sid4')) = 'FORBIDDEN', 'ผู้ปกครองคนอื่นเปลี่ยนความยินยอมไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check(pg_temp.err(format($q$select public.set_consent(%L, 'health', false, '2026-12', 'x')$q$, :'sid4')) = 'FORBIDDEN', 'ครูสาขาอื่นเปลี่ยนความยินยอมไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000008');
select pg_temp.check(pg_temp.err(format($q$select public.set_consent(%L, 'health', false, '2026-12', 'x')$q$, :'sid4')) = 'FORBIDDEN', 'เครื่องเช็คชื่อเปลี่ยนความยินยอมไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format($q$select public.set_consent(%L, 'pdpa', false, '2026-12', null)$q$, :'sid4')) = 'BAD_INPUT'
  and pg_temp.err(format($q$select public.set_consent(%L, 'health', true, ' ', null)$q$, :'sid4')) = 'BAD_INPUT', 'เรื่องที่ไม่รู้จัก หรือไม่มีรุ่นข้อความ BAD_INPUT');

-- ผู้ปกครองถอน
select public.set_consent(:'sid4', 'health', false, '2026-12', null);
select public.set_consent(:'sid4', 'publish', false, '2026-12', null);
reset role;
select pg_temp.check((select medical_notes is null and health_consent_at is null and not publish_consent from public.students where id = :'sid4')
  and (select not payload ? 'medical_notes' from public.registrations where id = 'd0000000-0000-0000-0000-000000000011')
  and (select count(*) = 2 and bool_and(not granted and given_by = 'a0000000-0000-0000-0000-000000000005') from public.consent_log where student_id = :'sid4' and registration_id is null),
  'ถอนความยินยอม: ลบข้อความจากนักเรียนและใบสมัคร มีประวัติ');
select pg_temp.check((select data = '{"kind":"health","granted":false,"by":"parent"}' from public.audit_logs where action = 'set_consent' and entity_id = :'sid4' and data ->> 'kind' = 'health'),
  'ถอนความยินยอม: อยู่ในประวัติการแก้ไข');

-- เจ้าหน้าที่บันทึกจากเอกสาร
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check(pg_temp.err(format($q$select public.set_consent(%L, 'health', true, '2026-12', '  ')$q$, :'sid5')) = 'REASON_REQUIRED', 'เจ้าหน้าที่บันทึกแทนต้องใส่หมายเหตุ');
select public.set_consent(:'sid5', 'health', true, '2026-12', 'แบบฟอร์มกระดาษ 4 ธ.ค.');
select public.update_student(:'sid5', '{"medical_notes":"แพ้นม"}');
select pg_temp.check((select medical_notes = 'แพ้นม' and health_consent_at is not null from public.students where id = :'sid5')
  and (select given_by = auth.uid() and note = 'แบบฟอร์มกระดาษ 4 ธ.ค.' from public.consent_log where student_id = :'sid5' and registration_id is null)
  and (select count(*) = 4 from public.consent_log where student_id = :'sid5'), 'บันทึกความยินยอมจากเอกสาร แล้วใส่ข้อควรระวังได้');
reset role;

-- ใบสมัครที่ไม่รับ: ไม่เก็บข้อควรระวัง (ผู้ปกครองไม่มีหน้าให้ถอน)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
set local role authenticated;
select pg_temp.apply('d0000000-0000-0000-0000-000000000013', 'ลมชัก', true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select public.reject_registration('d0000000-0000-0000-0000-000000000013', 'วันเกิดผิด ส่งใหม่');
select pg_temp.check((select status = 'rejected' and not payload ? 'medical_notes' and payload ->> 'first_name' = 'ภู'
  from public.registrations where id = 'd0000000-0000-0000-0000-000000000013'), 'ไม่รับใบสมัคร: ลบข้อควรระวัง ข้อมูลอื่นอยู่ครบ');
reset role;
-- ใบสมัครที่ส่งก่อนมีช่องยินยอมข้อมูลสุขภาพ: ครูล้างข้อความแล้วอนุมัติ ใบสมัครต้องไม่เก็บข้อความไว้
update public.registrations set payload = payload || '{"medical_notes":"หอบหืด"}', health_consent = false, status = 'pending' where id = 'd0000000-0000-0000-0000-000000000013';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
set local role authenticated;
select (public.approve_registration('d0000000-0000-0000-0000-000000000013', '{"medical_notes":""}') ->> 'student_id') as sid6 \gset
select pg_temp.check((select medical_notes is null from public.students where id = :'sid6')
  and (select not payload ? 'medical_notes' from public.registrations where id = 'd0000000-0000-0000-0000-000000000013'), 'อนุมัติใบสมัครที่ไม่มีความยินยอมสุขภาพ: ไม่เหลือข้อความในใบสมัคร');

-- อีเมลในบัญชีใช้จับคู่ผู้ปกครองกับนักเรียน (link_parent): เจ้าของบัญชีแก้เองไม่ได้
select pg_temp.as_user('a0000000-0000-0000-0000-000000000007');
select pg_temp.check(pg_temp.err($q$update public.profiles set email = 'yaai@example.com' where id = auth.uid()$q$) = 'FORBIDDEN', 'ผู้ใช้เปลี่ยนอีเมลในบัญชีตัวเองเป็นของคนอื่นไม่ได้');
select pg_temp.check(pg_temp.err($q$update public.profiles set full_name = 'คุณพ่อ ใหม่' where id = auth.uid()$q$) = 'NO ERROR', 'ผู้ใช้ยังแก้ชื่อตัวเองได้');
reset role;

-- ============================================================
-- S-010 บันทึกข้อผิดพลาดและตรวจสุขภาพระบบ
-- ============================================================
select pg_temp.check((select array_agg(p.proname::text order by p.proname) = array['app_health', 'log_app_error']
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
   and p.proname in ('audit_direct_write', 'update_student', 'request_package_purchase', 'review_order', 'review_void_document', 'sales_month',
     'approve_registration', 'set_consent', 'registrations_health', 'registrations_consent_log', 'log_app_error', 'app_health', '_fulfill_order')),
  'ผู้ที่ยังไม่ล็อกอินเรียกได้เฉพาะ app_health และ log_app_error');
set local role authenticated;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) = 0 from public.app_errors) and (select count(*) = 0 from public.job_runs)
  and pg_temp.err($q$insert into public.app_errors (place, code) values ('x', 'y')$q$) like '%row-level security%', 'app_errors และ job_runs: อ่านเขียนตรงไม่ได้ แม้เป็นแอดมิน');
set local role anon;
select pg_temp.check((public.app_health() ->> 'ok')::boolean, 'ระบบใหม่ที่งานทุกคืนยังไม่เคยทำงาน ยังถือว่าปกติ');
select public.log_app_error('/staff/payments', 'UNKNOWN', null) from generate_series(1, 4);
select pg_temp.check(public.app_health() = '{"ok": true, "errors_1h": 4, "nightly_ok": true}', 'ผิดพลาด 4 ครั้ง: ยังปกติ');
select public.log_app_error(repeat('ก', 200), 'UNKNOWN', repeat('x', 200));
select pg_temp.check(public.app_health() = '{"ok": false, "errors_1h": 5, "nightly_ok": true}', 'ผิดพลาด 5 ครั้งใน 1 ชั่วโมง: แจ้ง');
reset role;
select pg_temp.check((select bool_or(length(place) = 80 and length(digest) = 80) and max(length(place)) = 80 from public.app_errors), 'ข้อความถูกตัดที่ 80 ตัวอักษร');
update public.app_errors set created_at = now() - interval '61 minutes';
select pg_temp.check((public.app_health() ->> 'ok')::boolean, 'เกิน 1 ชั่วโมงแล้ว: กลับมาปกติ');
select public.log_app_error('loop', 'UNKNOWN', null) from generate_series(1, 105);
select pg_temp.check((select count(*) = 100 from public.app_errors where created_at > now() - interval '1 hour'), 'เก็บไม่เกิน 100 แถวต่อชั่วโมง');
delete from public.app_errors;
update public.job_runs set ran_at = now() - interval '25 hours';
select pg_temp.check((public.app_health() ->> 'nightly_ok')::boolean, 'งานทุกคืนทำงาน 25 ชั่วโมงก่อน: ปกติ');
update public.job_runs set ran_at = now() - interval '27 hours';
select pg_temp.check(not (public.app_health() ->> 'ok')::boolean and not (public.app_health() ->> 'nightly_ok')::boolean, 'งานทุกคืนขาดไป 27 ชั่วโมง: แจ้ง');
insert into public.app_errors (place, code, created_at) values ('เก่า', 'UNKNOWN', now() - interval '31 days'), ('ใหม่', 'UNKNOWN', now() - interval '2 days');
select public.nightly_job();
select pg_temp.check((public.app_health() ->> 'ok')::boolean, 'งานทุกคืนทำงานแล้ว: กลับมาปกติ');
select pg_temp.check((select array_agg(place) = array['ใหม่'] from public.app_errors), 'งานทุกคืนลบข้อผิดพลาดที่เก่ากว่า 30 วัน');

rollback;
