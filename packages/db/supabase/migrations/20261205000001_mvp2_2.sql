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
  -- B-120: ใส่หรือเปลี่ยนข้อควรระวังได้เมื่อผู้ปกครองยินยอมข้อมูลสุขภาพแล้ว (ลบออกได้เสมอ)
  if f ? 'medical_notes' and v_old.health_consent_at is null
     and nullif(btrim(coalesce(f ->> 'medical_notes', '')), '') is distinct from v_old.medical_notes
     and nullif(btrim(coalesce(f ->> 'medical_notes', '')), '') is not null then
    raise exception 'HEALTH_CONSENT_REQUIRED';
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
    medical_notes  = case when f ? 'medical_notes' then nullif(btrim(coalesce(f ->> 'medical_notes', '')), '') else medical_notes end,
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

-- อัตรา VAT ตอนคิดยอด: สลิปอาจรอตรวจข้ามวันที่แอดมินเปิดหรือปิด VAT และใบเสร็จที่ออกแล้วแก้ไม่ได้
alter table public.orders
  add column vat_rate numeric(5,2),                             -- null = รายการก่อนมีช่องนี้
  add column vat_inclusive boolean;
create function public.orders_vat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select case when vat_enabled then vat_rate else 0 end, vat_inclusive into new.vat_rate, new.vat_inclusive
    from public.branch_settings where branch_id = new.branch_id;
  return new;
end $$;
create trigger orders_vat before insert on public.orders for each row execute function public.orders_vat();
revoke execute on function public.orders_vat() from public, anon, authenticated;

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
          coalesce(o.vat_rate, case when o.vat_amount > 0 then bs.vat_rate else 0 end),
          coalesce(o.vat_inclusive, bs.vat_inclusive, true), o.vat_amount, o.total, auth.uid(), v_paid,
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

-- ============================================================
-- 4. B-117 ยกเลิกใบเสร็จต้องให้แอดมินอีกคนอนุมัติ
-- ============================================================
create or replace function public.review_void_document(p_document uuid, p_approve boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d public.documents%rowtype;
  v_items uuid[];
  v_pkgs uuid[];
  v_students uuid[];
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into d from public.documents where id = p_document for update;
  if d.id is null then raise exception 'FORBIDDEN'; end if;
  if d.status = 'void' then raise exception 'ALREADY_VOID'; end if;
  if d.void_requested_at is null then raise exception 'NOT_REQUESTED'; end if;

  if not coalesce(p_approve, false) then
    if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
    update public.documents set void_reason = null, void_requested_by = null, void_requested_at = null where id = d.id;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (d.branch_id, auth.uid(), 'reject_void', 'documents', d.id,
              jsonb_build_object('doc_no', d.doc_no, 'reason', trim(p_reason),
                                 'requested_by', d.void_requested_by, 'request_reason', d.void_reason));
    return '{}'::jsonb;
  end if;

  -- B-117: คนขอกับคนอนุมัติต้องเป็นคนละคน (ไม่อนุมัติ = ถอนคำขอของตัวเองได้)
  if d.void_requested_by = auth.uid() then raise exception 'SAME_PERSON'; end if;

  select array_agg(id) into v_items from public.order_items where order_id = d.order_id;
  select array_agg(id) into v_pkgs from public.student_packages where order_item_id = any (coalesce(v_items, '{}'));
  if exists (select 1 from public.student_packages where id = any (coalesce(v_pkgs, '{}')) and sessions_used > 0)
     or exists (select 1 from public.attendances where student_package_id = any (coalesce(v_pkgs, '{}'))
                  and voided_at is null) then
    raise exception 'PACKAGE_IN_USE';
  end if;

  update public.student_packages set status = 'void' where id = any (coalesce(v_pkgs, '{}'));
  update public.bookings set status = 'cancelled'
   where student_package_id = any (coalesce(v_pkgs, '{}')) and status = 'booked';

  with m as (
    update public.memberships set voided_at = now()
     where order_item_id = any (coalesce(v_items, '{}')) and voided_at is null
    returning student_id)
  select array_agg(distinct student_id) into v_students from m;
  update public.students st
     set membership_expires_on = (select max(m.expires_on) from public.memberships m
                                   where m.student_id = st.id and m.voided_at is null)
   where st.id = any (coalesce(v_students, '{}'));

  update public.documents set status = 'void', voided_by = auth.uid(), voided_at = now() where id = d.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (d.branch_id, auth.uid(), 'void_document', 'documents', d.id,
            jsonb_build_object('doc_no', d.doc_no, 'total', d.total, 'reason', d.void_reason,
                               'requested_by', d.void_requested_by, 'note', nullif(trim(coalesce(p_reason, '')), ''),
                               'packages', to_jsonb(coalesce(v_pkgs, '{}')),
                               'memberships_students', to_jsonb(coalesce(v_students, '{}'))));
  return '{}'::jsonb;
end $$;

-- ============================================================
-- 5. B-119 ยอดขายรายเดือนให้ผู้ทำบัญชี (เดือนของวันที่ชำระ)
--    = ใบเสร็จที่ชำระในเดือนนั้น + ใบเสร็จเดือนอื่นที่ถูกยกเลิกในเดือนนั้น (sold_in_other_month)
--    p_log = true ตอนดาวน์โหลดไฟล์: บันทึก export_sales
-- ============================================================
create function public.sales_month(p_month date, p_branch uuid, p_log boolean)
returns table (document_id uuid, doc_no text, paid_on date, issued_on date, branch_code text, branch_name text, seller_name text,
  seller_branch_code text, seller_tax_id text, customer_name text, items text, method public.payment_method, subtotal numeric,
  vat_amount numeric, total numeric, status public.doc_status, voided_on date, void_reason text, sold_in_other_month boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_month is null then raise exception 'BAD_INPUT'; end if;

  return query
  select d.id, d.doc_no, d.paid_on, (d.issued_at at time zone 'Asia/Bangkok')::date, b.code, coalesce(d.seller_branch, b.name),
         d.seller_name, d.seller_branch_code, d.seller_tax_id, d.customer_name,
         (select string_agg(i.description, ' + ' order by i.item_type) from public.order_items i where i.order_id = d.order_id),
         (select p.method from public.payments p where p.order_id = d.order_id order by p.paid_at limit 1),
         d.subtotal, d.vat_amount, d.total, d.status, (d.voided_at at time zone 'Asia/Bangkok')::date,
         case when d.status = 'void' then d.void_reason end,
         not (d.paid_on >= v_from and d.paid_on < v_to)
    from public.documents d join public.branches b on b.id = d.branch_id
   where (p_branch is null or d.branch_id = p_branch)
     and ((d.paid_on >= v_from and d.paid_on < v_to)
       or (d.voided_at at time zone 'Asia/Bangkok')::date >= v_from and (d.voided_at at time zone 'Asia/Bangkok')::date < v_to)
   order by b.code, d.doc_no;
  get diagnostics n = row_count;

  if p_log then
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (p_branch, auth.uid(), 'export_sales', 'documents', null, jsonb_build_object('month', to_char(v_from, 'YYYY-MM'), 'rows', n));
  end if;
end $$;
revoke execute on function public.sales_month(date, uuid, boolean) from public, anon;
grant execute on function public.sales_month(date, uuid, boolean) to authenticated;

-- ============================================================
-- 6. B-120 ความยินยอม: ข้อมูลสุขภาพแยกช่อง · เก็บรุ่นข้อความ · ผู้ปกครองถอนได้
-- ============================================================
alter table public.registrations
  add column health_consent boolean not null default false,
  add column consent_version text;                              -- null = ส่งก่อนเริ่มเก็บรุ่นข้อความ
alter table public.students add column health_consent_at timestamptz;

create table public.consent_log (
  id bigint generated always as identity primary key,
  registration_id uuid references public.registrations(id),
  student_id uuid references public.students(id),               -- เติมตอนอนุมัติใบสมัคร
  kind text not null check (kind in ('pdpa', 'health', 'publish')),
  granted boolean not null,
  version text,
  note text,                                                    -- เจ้าหน้าที่บันทึกแทนจากเอกสาร
  given_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (registration_id is not null or student_id is not null)
);
create index on public.consent_log (student_id);
create index on public.consent_log (registration_id);
alter table public.consent_log enable row level security;
create policy consent_log_read on public.consent_log for select to authenticated using (
  public.owns_student(student_id) or public.staff_sees_student(student_id)
  or exists (select 1 from public.registrations r where r.id = registration_id
              and (r.account_id = auth.uid() or (public.is_staff() and public.has_branch(r.branch_id)))));

create function public.consent_log_locked() returns trigger language plpgsql set search_path = public as $$
begin
  if old.student_id is null and to_jsonb(new) - 'student_id' = to_jsonb(old) - 'student_id' then return new; end if;
  raise exception 'consent_log cannot be changed; add a new row';
end $$;
create trigger consent_log_no_update before update on public.consent_log for each row execute function public.consent_log_locked();
create trigger consent_log_no_delete before delete on public.consent_log for each row execute function public.forbid_delete();

-- ใบสมัครเขียนตรงจากแอป: ตรวจและบันทึกความยินยอมใน trigger
create function public.registrations_health() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if nullif(btrim(coalesce(new.payload ->> 'medical_notes', '')), '') is null then
    if new.payload ? 'medical_notes' then new.payload := new.payload || '{"medical_notes": null}'; end if;
  elsif not new.health_consent then
    raise exception 'HEALTH_CONSENT_REQUIRED';
  end if;
  return new;
end $$;
create trigger registrations_health before insert on public.registrations for each row execute function public.registrations_health();

create function public.registrations_consent_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.consent_log (registration_id, kind, granted, version, given_by)
  values (new.id, 'pdpa', new.pdpa_consent, new.consent_version, new.account_id),
         (new.id, 'health', new.health_consent, new.consent_version, new.account_id),
         (new.id, 'publish', new.publish_consent, new.consent_version, new.account_id);
  return null;
end $$;
create trigger registrations_consent_log after insert on public.registrations for each row execute function public.registrations_consent_log();

-- ใบสมัครที่ไม่รับไม่มีนักเรียน ผู้ปกครองจึงถอนความยินยอมเองไม่ได้: ลบข้อควรระวังทันทีที่ไม่รับ
create or replace function public.reject_registration(p_registration uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.registrations%rowtype;
begin
  select * into r from public.registrations where id = p_registration for update;
  if r.id is null or not (public.is_staff() and public.has_branch(r.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if r.status not in ('pending', 'trial_booked') then raise exception 'NOT_PENDING'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  update public.registrations
     set status = 'rejected', reject_reason = trim(p_reason), reviewed_by = auth.uid(), reviewed_at = now(),
         payload = payload - 'medical_notes'
   where id = r.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (r.branch_id, auth.uid(), 'reject', 'registrations', r.id, jsonb_build_object('reason', trim(p_reason)));
  return '{}'::jsonb;
end $$;
update public.registrations set payload = payload - 'medical_notes' where status = 'rejected' and payload ? 'medical_notes';

create or replace function public.approve_registration(p_registration uuid, p_student jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.registrations%rowtype;
  src jsonb;
  v_no int;
  v_code text;
  v_student uuid;
  v_photo text;
  v_notes text;
  g jsonb;
  i int := 0;
begin
  select * into r from public.registrations where id = p_registration for update;
  if r.id is null or not (public.is_staff() and public.has_branch(r.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if r.status not in ('pending', 'trial_booked') then raise exception 'NOT_PENDING'; end if;

  src := coalesce(r.payload, '{}'::jsonb) || coalesce(p_student, '{}'::jsonb);
  if coalesce(src ->> 'first_name', '') = '' or coalesce(src ->> 'last_name', '') = ''
     or coalesce(src ->> 'first_name_en', '') = '' or coalesce(src ->> 'last_name_en', '') = ''
     or coalesce(src ->> 'birth_date', '') = '' then
    raise exception 'FIELDS_REQUIRED';
  end if;

  v_notes := nullif(btrim(coalesce(src ->> 'medical_notes', '')), '');
  if v_notes is not null and not r.health_consent then raise exception 'HEALTH_CONSENT_REQUIRED'; end if;

  v_photo := nullif(r.payload ->> 'photo_path', '');
  if v_photo is not null and (r.account_id is null or v_photo not like r.account_id::text || '/%') then
    v_photo := null;
  end if;

  insert into public.student_code_sequences (branch_id) values (r.branch_id) on conflict do nothing;
  loop
    update public.student_code_sequences set last_no = last_no + 1 where branch_id = r.branch_id returning last_no into v_no;
    v_code := 'S' || lpad(v_no::text, 5, '0');
    exit when not exists (select 1 from public.students where code = v_code);
  end loop;

  insert into public.students (branch_id, code, first_name, last_name, first_name_en, last_name_en, nickname,
      birth_date, gender, height_cm, weight_kg, uniform_size, medical_notes, emergency_name, emergency_phone,
      publish_consent, pdpa_consent_at, photo_path, health_consent_at)
  values (r.branch_id, v_code, src ->> 'first_name', src ->> 'last_name', src ->> 'first_name_en', src ->> 'last_name_en',
      nullif(src ->> 'nickname', ''), (src ->> 'birth_date')::date, nullif(src ->> 'gender', ''),
      nullif(src ->> 'height_cm', '')::numeric, nullif(src ->> 'weight_kg', '')::numeric,
      nullif(src ->> 'uniform_size', ''), v_notes,
      nullif(src ->> 'emergency_name', ''), nullif(src ->> 'emergency_phone', ''),
      r.publish_consent, r.created_at, v_photo, case when r.health_consent then r.created_at end)
  returning id into v_student;

  if r.account_id is not null then
    insert into public.student_accounts (student_id, account_id) values (v_student, r.account_id);
  end if;

  for g in select * from jsonb_array_elements(coalesce(src -> 'guardians', '[]'::jsonb)) loop
    i := i + 1;
    exit when i > 2;
    insert into public.guardians (student_id, full_name, nickname, relation, phones, sort_order)
    values (v_student, g ->> 'full_name', nullif(g ->> 'nickname', ''), g ->> 'relation',
            array(select jsonb_array_elements_text(coalesce(g -> 'phones', '[]'::jsonb))), i);
  end loop;

  update public.registrations
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), student_id = v_student,
         payload = case when r.health_consent then payload else payload - 'medical_notes' end
   where id = r.id;
  update public.consent_log set student_id = v_student where registration_id = r.id and student_id is null;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (r.branch_id, auth.uid(), 'approve', 'registrations', r.id,
            jsonb_build_object('student_id', v_student, 'code', v_code));
  return jsonb_build_object('student_id', v_student, 'code', v_code);
end $$;

-- ผู้ปกครองเปลี่ยนความยินยอมของลูก · เจ้าหน้าที่บันทึกแทนจากเอกสาร (ต้องมีหมายเหตุ)
-- ถอนข้อมูลสุขภาพ = ลบข้อควรระวังจากนักเรียนและจากใบสมัครเดิม
create function public.set_consent(p_student uuid, p_kind text, p_granted boolean, p_version text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid;
  v_owner boolean := public.owns_student(p_student);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not v_owner and not public.staff_sees_student(p_student) then raise exception 'FORBIDDEN'; end if;
  if p_kind is null or p_kind not in ('health', 'publish') or p_granted is null or btrim(coalesce(p_version, '')) = '' then
    raise exception 'BAD_INPUT';
  end if;
  if not v_owner and v_note is null then raise exception 'REASON_REQUIRED'; end if;

  if p_kind = 'health' then
    update public.students
       set health_consent_at = case when p_granted then now() end,
           medical_notes = case when p_granted then medical_notes end
     where id = p_student returning branch_id into v_branch;
    if not p_granted then
      update public.registrations set payload = payload - 'medical_notes' where student_id = p_student and payload ? 'medical_notes';
    end if;
  else
    update public.students set publish_consent = p_granted where id = p_student returning branch_id into v_branch;
  end if;

  insert into public.consent_log (student_id, kind, granted, version, note, given_by)
    values (p_student, p_kind, p_granted, btrim(p_version), v_note, auth.uid());
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (v_branch, auth.uid(), 'set_consent', 'students', p_student,
            jsonb_build_object('kind', p_kind, 'granted', p_granted, 'by', case when v_owner then 'parent' else 'staff' end)
            || case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end);
  return '{}'::jsonb;
end $$;
revoke execute on function public.consent_log_locked(), public.registrations_health(), public.registrations_consent_log() from public, anon, authenticated;
revoke execute on function public.set_consent(uuid, text, boolean, text, text) from public, anon;
grant execute on function public.set_consent(uuid, text, boolean, text, text) to authenticated;

-- ============================================================
-- 6.1 อีเมลใน profiles มาจากบัญชี Google (handle_new_user) และ link_parent ใช้จับคู่ผู้ปกครองกับนักเรียน
--     เดิมเจ้าของบัญชีแก้เองผ่าน API ได้ จึงใส่อีเมลของครอบครัวอื่นแล้วถูกเชื่อมกับลูกเขาได้
-- ============================================================
create or replace function public.protect_own_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.id = auth.uid() and (new.role is distinct from old.role or new.email is distinct from old.email) then
    raise exception 'FORBIDDEN';
  end if;
  return new;
end $$;
drop trigger profiles_protect_own_role on public.profiles;
create trigger profiles_protect_own_role before update of role, email on public.profiles
  for each row execute function public.protect_own_role();

-- ============================================================
-- 7. S-010 บันทึกข้อผิดพลาดของแอป + ตรวจสุขภาพระบบ (/api/health อ่านจาก app_health)
--    ไม่เก็บชื่อ รหัสคน หรือค่าที่กรอก · anon เรียกได้ เพราะหน้าเข้าสู่ระบบก็ผิดพลาดได้ จึงจำกัด 100 แถวต่อชั่วโมง
-- ============================================================
create table public.app_errors (
  id bigint generated always as identity primary key,
  place text not null,
  code text not null,
  digest text,
  created_at timestamptz not null default now()
);
create index on public.app_errors (created_at);
create table public.job_runs (
  job text primary key,
  ran_at timestamptz not null
);
alter table public.app_errors enable row level security;   -- ไม่มี policy: เข้าถึงผ่านฟังก์ชันด้านล่างเท่านั้น
alter table public.job_runs enable row level security;
insert into public.job_runs (job, ran_at) values ('nightly', now());   -- โปรเจกต์ใหม่ยังไม่เคยมีงานทุกคืน: ยังไม่ถือว่าเสีย

create function public.log_app_error(p_place text, p_code text, p_digest text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.app_errors where created_at > now() - interval '1 hour') >= 100 then return; end if;
  insert into public.app_errors (place, code, digest)
    values (left(coalesce(p_place, ''), 80), left(coalesce(p_code, 'UNKNOWN'), 80), left(p_digest, 80));
end $$;

create function public.app_health() returns jsonb
language sql stable security definer set search_path = public as $$
  with h as (
    select (select count(*) from public.app_errors where created_at > now() - interval '1 hour') as errors_1h,
           coalesce((select ran_at > now() - interval '26 hours' from public.job_runs where job = 'nightly'), false) as nightly_ok)
  select jsonb_build_object('ok', errors_1h < 5 and nightly_ok, 'errors_1h', errors_1h, 'nightly_ok', nightly_ok) from h
$$;
revoke execute on function public.log_app_error(text, text, text), public.app_health() from public;
grant execute on function public.log_app_error(text, text, text), public.app_health() to anon, authenticated;

create or replace function public.nightly_job(p_today date default (now() at time zone 'Asia/Bangkok')::date) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- จองแล้วไม่มา = ขาด
  update public.bookings b set status = 'absent'
    from public.class_sessions s
   where s.id = b.class_session_id and b.status = 'booked' and s.class_date < p_today;

  -- แพ็กเกจหมดอายุ (เริ่มแล้วเลยวันหมด หรือไม่เริ่มภายใน 1 ปีนับจากวันจ่าย)
  update public.student_packages set status = 'expired'
   where status = 'active' and ((expires_on is not null and expires_on < p_today)
                                or (starts_on is null and must_start_by < p_today));

  -- สมาชิกหมด = inactive (แพ็กเกจที่เหลือยังใช้ได้)
  update public.students set status = 'inactive'
   where status = 'active' and (membership_expires_on is null or membership_expires_on < p_today);
  update public.students set status = 'active'
   where status = 'inactive' and membership_expires_on >= p_today and anonymized_at is null;

  -- ขึ้นสถานะสอบได้
  update public.students st set exam_eligible_at = now()
   where exam_eligible_at is null and public.exam_eligible(st.id);

  -- แจ้งเตือนสมาชิกใกล้หมด 30 วัน
  insert into public.notification_outbox (channel, to_profile, to_address, template, payload, dedupe_key)
  select 'email', p.id, p.email, 'membership_expiring',
         jsonb_build_object('student_id', st.id, 'expires_on', st.membership_expires_on),
         'membership_expiring:' || st.id || ':' || p.id || ':' || st.membership_expires_on
    from public.students st
    join public.student_accounts sa on sa.student_id = st.id
    join public.profiles p on p.id = sa.account_id
   where st.membership_expires_on = p_today + 30
  on conflict (dedupe_key) do nothing;

  -- S-010: บอก app_health ว่างานทุกคืนทำงานแล้ว และล้างข้อผิดพลาดเก่า
  delete from public.app_errors where created_at < now() - interval '30 days';
  insert into public.job_runs (job, ran_at) values ('nightly', now()) on conflict (job) do update set ran_at = excluded.ran_at;
end $$;
