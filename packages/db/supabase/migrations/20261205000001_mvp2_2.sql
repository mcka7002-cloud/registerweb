-- MVP2.2 (Release 1A): แก้ก่อนรับเงินจริง · สัญญางาน docs/mvp2.2/contracts.md
-- B-114 ประวัติการตั้งค่า · B-115 ค่าเดิมคู่ค่าใหม่ · B-116 ใบเสร็จเก็บผู้ขาย · B-117 แอดมินคนที่ 2 · B-119 วันที่โอน
-- B-120 ความยินยอม · S-010 ตรวจสุขภาพระบบ · ทดสอบใน tests/mvp2_2_test.sql

-- ============================================================
-- 1. B-114 ประวัติการเขียนตารางตรง ๆ (ผู้ใช้ที่ล็อกอินเขียนโดยไม่ผ่านฟังก์ชัน)
--    ฟังก์ชัน security definer เขียน audit_logs เองอยู่แล้ว จึงบันทึกเฉพาะเมื่อ current_user = 'authenticated'
--    ตัวแปรของ trigger = คอลัมน์ส่วนตัว: บันทึกว่าเปลี่ยน (true) ไม่เก็บค่า
-- ============================================================
create function public.audit_direct_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_private text[] := coalesce(tg_argv::text[], '{}');
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  r jsonb := case when tg_op = 'DELETE' then o else n end;
  v_key text := coalesce(r ->> 'id', r ->> 'profile_id', r ->> 'size', r ->> 'branch_id');
  v_id uuid := case when v_key ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then v_key::uuid end;
  v_data jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, case when k = any (v_private) then 'true'::jsonb else jsonb_build_array(o -> k, n -> k) end)
      into v_data from jsonb_object_keys(n) k where k <> 'updated_at' and n -> k is distinct from o -> k;
    if v_data is null then return null; end if;
    v_data := jsonb_build_object('changes', v_data);
  else
    v_data := jsonb_build_object(case tg_op when 'INSERT' then 'new' else 'old' end, r - v_private);
  end if;
  if v_id is null then v_data := v_data || jsonb_build_object('key', v_key); end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
  values (case when tg_table_name = 'branches' then case when tg_op <> 'DELETE' then v_id end else (r ->> 'branch_id')::uuid end,
          auth.uid(), case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'update' else 'delete' end || '_setting',
          tg_table_name, v_id, v_data);
  return null;
end $$;
revoke execute on function public.audit_direct_write() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['belt_ranks', 'branch_settings', 'branches', 'class_schedules', 'class_sessions', 'competition_results',
      'competitions', 'exam_rounds', 'exam_topics', 'holidays', 'package_templates', 'payroll_runs', 'posts', 'price_settings',
      'product_variants', 'products', 'profile_branches', 'promotions', 'review_queue', 'teacher_days', 'teachers', 'transactions',
      'uniform_sizes'] loop
    execute format('create trigger audit_direct_write after insert or update or delete on public.%I
      for each row when (current_user = ''authenticated'') execute function public.audit_direct_write()', t);
  end loop;
end $$;
create trigger audit_direct_write after insert or update or delete on public.profiles
  for each row when (current_user = 'authenticated') execute function public.audit_direct_write('full_name', 'email', 'line_user_id');

-- แอปไม่เคยเขียน guardians ตรง ๆ: ปิดช่องนี้แทนการเก็บประวัติ
drop policy guardians_staff_write on public.guardians;

-- ============================================================
-- 2. B-115 update_student: เก็บค่าเดิมคู่ค่าใหม่ เฉพาะช่องที่เปลี่ยนจริง
--    ข้อมูลสุขภาพและผู้ติดต่อฉุกเฉินบันทึกแค่ว่า "มีการแก้ไข" (true)
-- ============================================================
create or replace function public.update_student(p_student uuid, p_fields jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_old public.students%rowtype;
  v_new public.students%rowtype;
  v_changes jsonb;
begin
  select * into v_old from public.students where id = p_student for update;
  if v_old.id is null or not (public.is_staff() and public.has_branch(v_old.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;

  update public.students set
    nickname       = case when f ? 'nickname' then nullif(f ->> 'nickname', '') else nickname end,
    first_name     = case when f ? 'first_name' and coalesce(f ->> 'first_name', '') <> '' then f ->> 'first_name' else first_name end,
    last_name      = case when f ? 'last_name' and coalesce(f ->> 'last_name', '') <> '' then f ->> 'last_name' else last_name end,
    first_name_en  = case when f ? 'first_name_en' and coalesce(f ->> 'first_name_en', '') <> '' then f ->> 'first_name_en' else first_name_en end,
    last_name_en   = case when f ? 'last_name_en' and coalesce(f ->> 'last_name_en', '') <> '' then f ->> 'last_name_en' else last_name_en end,
    height_cm      = case when f ? 'height_cm' then nullif(f ->> 'height_cm', '')::numeric else height_cm end,
    weight_kg      = case when f ? 'weight_kg' then nullif(f ->> 'weight_kg', '')::numeric else weight_kg end,
    uniform_size   = case when f ? 'uniform_size' then nullif(f ->> 'uniform_size', '') else uniform_size end,
    medical_notes  = case when f ? 'medical_notes' then nullif(f ->> 'medical_notes', '') else medical_notes end,
    emergency_name = case when f ? 'emergency_name' then nullif(f ->> 'emergency_name', '') else emergency_name end,
    emergency_phone = case when f ? 'emergency_phone' then nullif(f ->> 'emergency_phone', '') else emergency_phone end
  where id = p_student
  returning * into v_new;

  select jsonb_object_agg(k, case when k in ('medical_notes', 'emergency_name', 'emergency_phone') then 'true'::jsonb
                                  else jsonb_build_array(to_jsonb(v_old) -> k, to_jsonb(v_new) -> k) end)
    into v_changes
    from jsonb_object_keys(to_jsonb(v_new)) k
   where to_jsonb(v_new) -> k is distinct from to_jsonb(v_old) -> k;
  if v_changes is not null then
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (v_new.branch_id, auth.uid(), 'update', 'students', p_student, jsonb_build_object('changes', v_changes));
  end if;
  return '{}'::jsonb;
end $$;

-- แถวเก่าเก็บข้อความโรคประจำตัวและผู้ติดต่อฉุกเฉินไว้ตรง ๆ: เอาค่าออก
update public.audit_logs set data = data - 'medical_notes' - 'emergency_name' - 'emergency_phone'
 where entity = 'students' and action = 'update' and data ?| array['medical_notes', 'emergency_name', 'emergency_phone'];
