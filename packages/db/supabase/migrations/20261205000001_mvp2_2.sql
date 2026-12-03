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

-- ============================================================
-- 3. B-116 ใบเสร็จเก็บข้อมูลผู้ขาย ณ วันที่ออก · B-119 วันที่รับเงินจริง (paid_on)
--    paid_on อยู่บนใบเสร็จ เพราะผู้ปกครองอ่านตาราง payments ไม่ได้
-- ============================================================
alter table public.branches
  add column legal_name text,                                                        -- ชื่อผู้ประกอบการ (นิติบุคคล)
  add column tax_branch_code text check (tax_branch_code ~ '^[0-9]{5}$');            -- รหัสสาขากรมสรรพากร 00000 = สำนักงานใหญ่
alter table public.orders add column transferred_on date;                            -- วันที่โอนบนสลิป
alter table public.documents
  add column seller_name text,
  add column seller_branch text,
  add column seller_branch_code text,
  add column seller_address text,
  add column seller_tax_id text,
  add column paid_on date;

-- ใบเสร็จที่ออกไปแล้ว: เติมจากข้อมูลสาขาและวันที่รับเงินเดิม ก่อนล็อก
update public.documents d
   set seller_name = b.legal_name, seller_branch = b.name, seller_branch_code = b.tax_branch_code,
       seller_address = b.address, seller_tax_id = b.tax_id,
       paid_on = (coalesce((select min(p.paid_at) from public.payments p where p.order_id = d.order_id), d.issued_at) at time zone 'Asia/Bangkok')::date
  from public.branches b where b.id = d.branch_id;
alter table public.documents alter column paid_on set not null;
create index on public.documents (branch_id, paid_on);

-- ใบเสร็จที่ออกแล้วแก้ไม่ได้ นอกจากช่องการยกเลิก
create function public.documents_locked() returns trigger language plpgsql set search_path = public as $$
declare free text[] := array['status', 'void_reason', 'void_requested_by', 'void_requested_at', 'voided_by', 'voided_at'];
begin
  if to_jsonb(new) - free is distinct from to_jsonb(old) - free then raise exception 'DOCUMENT_LOCKED'; end if;
  return new;
end $$;
create trigger documents_locked before update on public.documents for each row execute function public.documents_locked();

create or replace function public._fulfill_order(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype;
  it public.order_items%rowtype;
  st public.students%rowtype;
  t public.package_templates%rowtype;
  bs public.branch_settings%rowtype;
  b public.branches%rowtype;
  v_today date := public.bkk_today();
  v_paid date;
  v_customer text;
  v_new_expiry date;
  v_no int;
  v_doc_no text;
  v_doc uuid;
  v_pkg uuid;
begin
  select * into o from public.orders where id = p_order for update;
  select * into bs from public.branch_settings where branch_id = o.branch_id;
  select * into b from public.branches where id = o.branch_id;
  -- วันที่รับเงินจริง: สลิป = วันที่โอน (ไม่มี = วันที่ส่งสลิป) · หน้าร้าน = วันนี้
  v_paid := case when o.slip_path is null then v_today
                 else coalesce(o.transferred_on, (o.created_at at time zone 'Asia/Bangkok')::date) end;

  update public.orders set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = o.id;
  insert into public.payments (branch_id, order_id, amount, method, received_by)
  values (o.branch_id, o.id, o.total, o.pay_method, auth.uid());

  for it in select * from public.order_items where order_id = o.id order by item_type loop
    select * into st from public.students where id = it.student_id for update;
    if it.item_type in ('membership', 'membership_renewal') then
      v_new_expiry := public.membership_next_expiry(st.membership_expires_on, v_paid);
      insert into public.memberships (student_id, order_item_id, kind, starts_on, expires_on)
      values (st.id, it.id, case when it.item_type = 'membership' then 'new' else 'renewal' end, v_paid, v_new_expiry);
      update public.students
         set membership_expires_on = v_new_expiry,
             status = case when anonymized_at is null then 'active' else status end
       where id = st.id;
    elsif it.item_type = 'package' then
      select * into t from public.package_templates where id = it.package_template_id;
      insert into public.student_packages (branch_id, student_id, template_id, order_item_id, name, price,
          sessions_total, makeup_allowed, duration_days, paid_on, must_start_by)
      values (o.branch_id, st.id, t.id, it.id, t.name, t.price, t.sessions, t.makeup_allowed, t.duration_days,
              v_paid, (v_paid + interval '1 year')::date)
      returning id into v_pkg;
    end if;
  end loop;

  select p.full_name into v_customer from public.profiles p where p.id = o.account_id;
  v_customer := coalesce(v_customer, st.first_name || ' ' || st.last_name);

  -- เลขใบเสร็จ RC-<สาขา>-<ปี>-<00001> รันใหม่ทุกปีต่อสาขา
  insert into public.document_sequences (branch_id, doc_type, year, last_no)
  values (o.branch_id, 'receipt', extract(year from v_today)::int, 1)
  on conflict (branch_id, doc_type, year) do update set last_no = public.document_sequences.last_no + 1
  returning last_no into v_no;
  v_doc_no := 'RC-' || b.code || '-' || extract(year from v_today)::int || '-' || lpad(v_no::text, 5, '0');

  insert into public.documents (branch_id, doc_type, doc_no, order_id, customer_name, subtotal, vat_rate,
      vat_inclusive, vat_amount, total, issued_by, paid_on,
      seller_name, seller_branch, seller_branch_code, seller_address, seller_tax_id)
  values (o.branch_id, 'receipt', v_doc_no, o.id, v_customer, o.subtotal,
          case when coalesce(bs.vat_enabled, false) then bs.vat_rate else 0 end,
          coalesce(bs.vat_inclusive, true), o.vat_amount, o.total, auth.uid(), v_paid,
          b.legal_name, b.name, b.tax_branch_code, b.address, b.tax_id)
  returning id into v_doc;

  return jsonb_build_object('order_id', o.id, 'document_id', v_doc, 'doc_no', v_doc_no, 'total', o.total,
                            'student_package_id', v_pkg, 'paid_on', v_paid);
end $$;

drop function public.request_package_purchase(uuid, uuid, boolean, public.payment_method, text);
create function public.request_package_purchase(p_student uuid, p_template uuid, p_with_membership boolean,
    p_method public.payment_method, p_slip_path text, p_transferred_on date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  v_today date := public.bkk_today();
  v_order uuid;
  v_total numeric;
begin
  select * into st from public.students where id = p_student;
  if st.id is null or not public.owns_student(st.id) then raise exception 'FORBIDDEN'; end if;
  if p_method not in ('transfer', 'promptpay') then raise exception 'FORBIDDEN'; end if;
  if coalesce(p_slip_path, '') = '' or p_slip_path not like auth.uid()::text || '/%' then
    raise exception 'SLIP_REQUIRED';
  end if;
  if p_transferred_on > v_today or p_transferred_on < v_today - 30 then raise exception 'BAD_TRANSFER_DATE'; end if;
  if exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
              where i.student_id = st.id and o.status = 'pending_review') then
    raise exception 'ORDER_PENDING';
  end if;

  v_order := public._create_package_order(p_student, p_template, p_with_membership, 'pending_review', p_method, p_slip_path);
  -- null = เว็บรุ่นก่อนหน้า (ระหว่าง deploy): นับเป็นวันนี้
  update public.orders set transferred_on = coalesce(p_transferred_on, v_today) where id = v_order returning total into v_total;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (st.branch_id, auth.uid(), 'request_purchase', 'orders', v_order,
            jsonb_build_object('student_id', st.id, 'template_id', p_template, 'with_membership', p_with_membership,
                               'method', p_method, 'total', v_total));
  return jsonb_build_object('order_id', v_order, 'total', v_total);
end $$;

drop function public.review_order(uuid, boolean, text);
create function public.review_order(p_order uuid, p_approve boolean, p_reason text,
    p_transferred_on date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype;
  v_res jsonb;
  v_sent date;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not (public.is_staff() and public.has_branch(o.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if o.status <> 'pending_review' then raise exception 'NOT_PENDING'; end if;

  if p_approve then
    -- ครูแก้วันที่โอนตามสลิปได้: ไม่หลังวันที่ส่งสลิป และไม่ก่อนเกิน 30 วัน (สลิปที่รอนานยังยืนยันได้)
    if p_transferred_on is not null then
      v_sent := (o.created_at at time zone 'Asia/Bangkok')::date;
      if p_transferred_on > v_sent or p_transferred_on < v_sent - 30 then raise exception 'BAD_TRANSFER_DATE'; end if;
      update public.orders set transferred_on = p_transferred_on where id = o.id;
    end if;
    v_res := public._fulfill_order(o.id);
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (o.branch_id, auth.uid(), 'approve_slip', 'orders', o.id,
              jsonb_build_object('doc_no', v_res ->> 'doc_no', 'total', o.total, 'paid_on', v_res -> 'paid_on')
              || case when p_transferred_on is distinct from o.transferred_on and p_transferred_on is not null
                      then jsonb_build_object('transferred_on', jsonb_build_array(o.transferred_on, p_transferred_on)) else '{}'::jsonb end);
    return v_res - 'student_package_id';
  end if;

  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.orders set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = trim(p_reason)
   where id = o.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (o.branch_id, auth.uid(), 'reject_slip', 'orders', o.id, jsonb_build_object('reason', trim(p_reason)));
  return '{}'::jsonb;
end $$;
revoke execute on function public.documents_locked() from public, anon, authenticated;
revoke execute on function public.request_package_purchase(uuid, uuid, boolean, public.payment_method, text, date),
  public.review_order(uuid, boolean, text, date) from public, anon;
grant execute on function public.request_package_purchase(uuid, uuid, boolean, public.payment_method, text, date),
  public.review_order(uuid, boolean, text, date) to authenticated;
