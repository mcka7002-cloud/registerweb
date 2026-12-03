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
