-- ทดสอบ migration 20261212000001_notice_edit (แก้ประกาศถึงผู้ปกครอง พร้อมประวัติ · คำถาม Story ข้อ 145)
-- สัญญางาน docs/mvp3b/contracts.md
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

-- 1 admin · 2 ครู BKK · 3 ครู BKK · 4 ครู TWO · 5 ผู้ปกครอง
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@demo.test', '{"full_name":"แอดมิน"}'),
  ('a0000000-0000-0000-0000-000000000002', 'teacher0@demo.test', '{"full_name":"ครูอีกคน"}'),
  ('a0000000-0000-0000-0000-000000000003', 'teacher@demo.test', '{"full_name":"ครูหนึ่ง"}'),
  ('a0000000-0000-0000-0000-000000000004', 'teacher2@demo.test', '{"full_name":"ครูสอง"}'),
  ('a0000000-0000-0000-0000-000000000005', 'parent@demo.test', '{"full_name":"คุณแม่"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set role = 'teacher' where id in ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004');
insert into public.branches (id, code, name) values
  ('b0000000-0000-0000-0000-000000000001', 'BKK', 'สาขาหลัก'), ('b0000000-0000-0000-0000-000000000002', 'TWO', 'สาขาสอง');
insert into public.branch_settings (branch_id, vat_enabled) values
  ('b0000000-0000-0000-0000-000000000001', false), ('b0000000-0000-0000-0000-000000000002', false);
insert into public.profile_branches (profile_id, branch_id) values
  ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002');

-- ============================================================
-- ประกาศ 3 อัน: ครูลงสาขาหลัก · แอดมินลงทุกสาขาและสาขาสอง
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
select (public.post_notice('b0000000-0000-0000-0000-000000000001', 'ที่จอดรถปิดซ่อม', pg_temp.today() + 5) ->> 'id') as n_bkk \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select (public.post_notice(null, 'รับชุดที่เคาน์เตอร์', pg_temp.today() + 10) ->> 'id') as n_all \gset
select (public.post_notice('b0000000-0000-0000-0000-000000000002', 'รับสมัครแข่ง', pg_temp.today() + 3) ->> 'id') as n_two \gset
reset role;

-- ============================================================
-- ครูแก้ประกาศของสาขาตัวเอง (ข้อ 145)
-- ============================================================
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
set local role authenticated;
-- เรียกฟังก์ชันแยกคำสั่งก่อน แล้วค่อยอ่านผล (SELECT เดียวกันเห็นข้อมูลก่อนแก้)
select public.edit_notice(:'n_bkk', '  ที่จอดรถปิดซ่อมถึงวันศุกร์  ', pg_temp.today() + 7);
select pg_temp.check((select body = 'ที่จอดรถปิดซ่อมถึงวันศุกร์' and show_until = pg_temp.today() + 7 and edit_count = 1
              and updated_by = 'a0000000-0000-0000-0000-000000000002' and updated_at is not null
         from public.notices where id = :'n_bkk'),
  'ครูแก้ข้อความและวันแสดงถึงของประกาศสาขาตัวเองได้ · ตัดช่องว่างหัวท้าย นับครั้งที่แก้');
select pg_temp.check((select count(*) = 1 and bool_and(before = jsonb_build_object('body', 'ที่จอดรถปิดซ่อม', 'show_until', (pg_temp.today() + 5)::text, 'important', false)
                                                    and edited_by = 'a0000000-0000-0000-0000-000000000002')
                        from public.notice_edits where notice_id = :'n_bkk'),
  'ประวัติเก็บข้อความและวันแสดงถึงเดิม พร้อมคนแก้');
reset role;  -- audit_logs อ่านได้เฉพาะแอดมิน
select pg_temp.check((select count(*) = 1 from public.audit_logs where action = 'edit_notice' and entity_id = :'n_bkk'::uuid and actor_id = 'a0000000-0000-0000-0000-000000000002'),
  'แก้ประกาศมี audit log');
set local role authenticated;

-- ข้อผิดพลาด
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', '   ', pg_temp.today())) = 'BODY_REQUIRED'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', repeat('ก', 201), pg_temp.today())) = 'BODY_TOO_LONG'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'x', pg_temp.today() + 91)) = 'BAD_DATE'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'x', pg_temp.today() - 1)) = 'BAD_DATE'
  and pg_temp.err(format('select public.edit_notice(%L, %L, null)', :'n_bkk', 'x')) = 'BAD_DATE'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'ที่จอดรถปิดซ่อมถึงวันศุกร์', pg_temp.today() + 7)) = 'NO_CHANGE',
  'แก้ประกาศ: ข้อความว่าง/ยาวเกิน 200 · วันที่ย้อนหลังหรือเกิน 90 วัน · ไม่ได้เปลี่ยนอะไร');
select pg_temp.check((select edit_count = 1 from public.notices where id = :'n_bkk') and (select count(*) = 1 from public.notice_edits where notice_id = :'n_bkk'),
  'แก้ไม่ผ่านไม่เพิ่มครั้งและไม่เพิ่มประวัติ');
select public.edit_notice(:'n_bkk', 'วันเดียวกันแต่แก้ข้อความ', pg_temp.today() + 7);
select pg_temp.check((select edit_count = 2 and show_until = pg_temp.today() + 7 from public.notices where id = :'n_bkk'),
  'แก้เฉพาะข้อความ (วันเดิม) ได้ นับเป็นอีกครั้ง');

-- ใครแก้ไม่ได้
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_all', 'x', pg_temp.today() + 1)) = 'FORBIDDEN'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_two', 'x', pg_temp.today() + 1)) = 'FORBIDDEN'
  and pg_temp.err(format('select public.edit_notice(%L, %L, %L)', gen_random_uuid(), 'x', pg_temp.today() + 1)) = 'FORBIDDEN',
  'ครูแก้ประกาศทุกสาขา ประกาศสาขาอื่น หรือประกาศที่ไม่มีอยู่ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');   -- ครูสาขาสอง
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'x', pg_temp.today() + 1)) = 'FORBIDDEN',
  'ครูสาขาอื่นแก้ประกาศของสาขาหลักไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_all', 'x', pg_temp.today() + 1)) = 'FORBIDDEN',
  'ผู้ปกครองแก้ประกาศไม่ได้');

-- ผู้ปกครองเห็นข้อความล่าสุดอย่างเดียว ไม่เห็นประวัติ
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.edit_notice(:'n_all', 'รับชุดที่เคาน์เตอร์ตั้งแต่วันจันทร์', pg_temp.today() + 12);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.check((select body = 'รับชุดที่เคาน์เตอร์ตั้งแต่วันจันทร์' and show_until = pg_temp.today() + 12 from public.notices where id = :'n_all'),
  'แอดมินแก้ประกาศทุกสาขาได้ · ผู้ปกครองเห็นข้อความใหม่');
select pg_temp.check((select count(*) = 0 from public.notice_edits), 'ผู้ปกครองอ่านประวัติการแก้ไม่ได้');
select pg_temp.check(pg_temp.err($q$insert into public.notice_edits (notice_id, edited_by, before) values (gen_random_uuid(), auth.uid(), '{}')$q$) like '%row-level security%'
  and pg_temp.err(format($q$update public.notices set body = 'x' where id = %L$q$, :'n_all')) = 'NO ERROR'
  and (select body = 'รับชุดที่เคาน์เตอร์ตั้งแต่วันจันทร์' from public.notices where id = :'n_all'),
  'เขียนตารางประวัติตรงไม่ได้ · update ตาราง notices ตรงไม่ได้ผล (ไม่มี policy เขียน)');

-- เจ้าหน้าที่เห็นประวัติเฉพาะประกาศที่เห็น
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) = 2 from public.notice_edits where notice_id = :'n_bkk'), 'ครูสาขาหลักเห็นประวัติของประกาศสาขาหลัก (2 ครั้ง)');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) = 0 from public.notice_edits where notice_id = :'n_bkk') and (select count(*) = 1 from public.notice_edits where notice_id = :'n_all'),
  'ครูสาขาสองไม่เห็นประวัติของประกาศสาขาหลัก แต่เห็นของประกาศทุกสาขา');

-- รายการของเจ้าหน้าที่: ชื่อคนแก้ ครั้งที่แก้ ประวัติใหม่สุดก่อน และปุ่มแก้
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.check((select updated_by_name = 'ครูอีกคน' and edit_count = 2 and can_edit and can_take_down
                             and jsonb_array_length(edits) = 2
                             and edits -> 0 ->> 'before_body' = 'ที่จอดรถปิดซ่อมถึงวันศุกร์' and edits -> 0 ->> 'edited_by_name' = 'ครูอีกคน'
                             and edits -> 1 ->> 'before_body' = 'ที่จอดรถปิดซ่อม' and edits -> 1 ->> 'before_show_until' = (pg_temp.today() + 5)::text
                        from public.list_notices() where id = :'n_bkk')
  and (select edit_count = 1 and updated_by_name = 'แอดมิน' and not can_edit from public.list_notices() where id = :'n_all'),
  'รายการประกาศบอกคนแก้ ครั้งที่แก้ ประวัติ (ใหม่สุดก่อน) และ can_edit ตามสิทธิ์');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.check((select can_edit and can_take_down from public.list_notices() where id = :'n_bkk')
  and (select not can_edit and not can_take_down from public.list_notices() where id = :'n_all'),
  'ครูสาขาหลักได้ปุ่มแก้และเอาลงของประกาศสาขาตัวเอง ไม่ได้ของประกาศทุกสาขา');

-- เอาลงแล้วหรือหมดเวลาแล้วแก้ไม่ได้
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select public.take_down_notice(:'n_bkk');
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_bkk', 'แก้หลังเอาลง', pg_temp.today() + 1)) = 'ALREADY_DOWN'
  and (select not can_edit from public.list_notices() where id = :'n_bkk'),
  'เอาลงแล้วแก้ไม่ได้');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select (public.post_notice('b0000000-0000-0000-0000-000000000001', 'หมดเวลาแล้ว', pg_temp.today()) ->> 'id') as n_old \gset
reset role;
update public.notices set show_until = pg_temp.today() - 1 where id = :'n_old';
set local role authenticated;
select pg_temp.check(pg_temp.err(format('select public.edit_notice(%L, %L, %L)', :'n_old', 'ต่ออายุ', pg_temp.today() + 1)) = 'NOTICE_ENDED'
  and (select not can_edit from public.list_notices() where id = :'n_old'),
  'หมดเวลาแล้วแก้ไม่ได้ (ลงประกาศใหม่)');
reset role;

-- ============================================================
-- สิทธิ์เรียกฟังก์ชัน
-- ============================================================
select pg_temp.check((select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
  from unnest(array['public.edit_notice(uuid,text,date,boolean)', 'public.list_notices()', 'public.post_notice(uuid,text,date,boolean)',
                    'public.take_down_notice(uuid)']) f),
  'edit_notice และ list_notices (สร้างใหม่) grant ให้ authenticated เท่านั้น');

rollback;
