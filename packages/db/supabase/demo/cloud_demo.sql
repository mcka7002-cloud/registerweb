-- RegisterWeb MVP1 + MVP2 + MVP2.2 + MVP3a + MVP3b + MVP3b.5: demo data for a CLOUD project (Supabase SQL Editor)
--
-- Safe for cloud: creates NO login accounts and stores NO passwords. It attaches demo data to real
-- Google accounts that have already signed in to the app once (so their `profiles` row exists).
--
-- How to run
--   1. Each person signs in to the deployed app with Google once: admin, teacher, parent (and kiosk if used).
--   2. Edit the emails in the DECLARE block below.
--   3. Paste this whole file into Supabase → SQL Editor → Run. It runs as one transaction: all or nothing.
--   4. Safe to run again: branch, settings, roles and schedule are upserted; demo students are created only
--      once (marked with payload "demo_tag": "mvp1").
--
-- What it creates
--   * Branch BKK "สาขาหลัก" with VAT 7% inclusive; weekly classes Mon/Wed/Fri 17:00–18:00 and Sat 10:00–11:00
--   * Class sessions from Monday of this week to 3 months ahead, and one sample holiday for all branches 45 days out
--   * Payment details for the parent buy page (if you fill them in below)
--   * Roles: admin, teacher, (kiosk) linked to BKK; the parent stays a customer
--   * 3 applications from the parent:
--       ภูมิ   approved → 8-session package + membership (cash) → 4 classes booked
--       ข้าวหอม approved → unlimited package + membership (transfer) → 3 classes booked
--       ใบเตย  left pending, so you can approve it live in the demo
--   * MVP2 (once, "demo_tag": "mvp2"): application กล้า with a trial class booked on the next class, and the
--     teacher set as the teacher of every class from today on (so manual check-in works for them)
--   * Redesign 09 (every run): two classes today, 15:30–16:30 and 17:00–18:00, with the teacher, so the iPad
--     check-in screen has a current class and a second class on any weekday (K1, K1c)
--   * MVP2.2 (once, "demo_tag": "mvp2.2"): student มะลิ with a health note and consent, a receipt paid last month and
--     cancelled today, and a slip transferred on the last day of last month that waits for review. A second admin,
--     if you fill in the email (the app needs two admins to cancel a receipt that an admin asked to cancel).
--     The branch gets the sample legal name "บริษัท ตัวอย่าง จำกัด" and branch code 00000 when they are empty.
--   * MVP3a: second branch TWO "สาขาสอง" with Basic, Athletes, Poomsae and morning-run classes (so it sells every package;
--     BKK sells Basic only), two classes there today (every run). Once, "demo_tag": "mvp3a": student ณัท there with the
--     Basic + Athletes package, and old student ใบบัว (OLD-101, no parent yet, 3 of 8 sessions left) at BKK to try the QR with.
--     The QR needs a parent account that is not linked to her: your parent account works.
--   * MVP3b (once, "demo_tag": "mvp3b"): ต้นน้ำ (10) at BKK with a paid 8-session package and no days picked, so the parent
--     can pick the weekly classes; a morning-run package for ณัท to book one at a time; one notice for each branch and
--     one for all; and four children for the follow-up list (no class for 15+
--     days, package ended 9 days ago, paid but never came), records only, with sample numbers 08000000xx.
--   * MVP3b.1 (once per notice, while it has no edit): the BKK parking notice is edited one time, so the notice list in
--     the app shows an edit history to look at. Parents see the new text only.
--   * MVP3b.3: the BKK parking notice is important (a project that already ran section 10 gets it marked, once), so
--     it shows on the parent's home page; every notice is in the "แจ้งเตือน" tab. Injury records were removed.
--   * MVP3b.5 (once, "demo_tag": "mvp3b5"): ส้มโอ at BKK with a paid 8-session package, to book single days with.
--   * MVP3c (once, "demo_tag": "mvp3c"): ขุนเขา at BKK who missed yesterday's class: 7 of 8 sessions left.
--   * Not set on purpose: the branch tax id. Fill in the school's real one in Admin → สาขา (the page shows a
--     red note until it is set). Never put someone else's number here.
--
-- Note: receipts, payments and audit logs can't be deleted (by design), so there is no "undo" script.
-- To start over, create a new Supabase project or reset the database from the dashboard.

do $$
declare
  -- ===== EDIT THESE =====
  admin_email   text := 'admin@example.com';
  admin2_email  text := null;               -- second admin, e.g. 'admin2@example.com', or leave null
  teacher_email text := 'teacher@example.com';
  parent_email  text := 'parent@example.com';
  kiosk_email   text := null;               -- e.g. 'kiosk@example.com', or leave null
  teacher2_email text := null;              -- teacher of the second branch, or leave null (the admin can do those steps)
  -- School's real payment details, shown to parents on the buy page (PromptPay QR includes the amount).
  -- Leave null to set them later in Admin → สาขา. Never put someone else's number here.
  promptpay_id  text := null;               -- mobile (10 digits) or tax id (13 digits)
  bank_account  text := null;               -- e.g. 'กสิกรไทย 123-4-56789-0 ชื่อบัญชี โรงเรียน...'
  -- ======================

  v_admin   uuid;
  v_admin2  uuid;
  v_teacher uuid;
  v_parent  uuid;
  v_reg     uuid;
  v_session uuid;
  v_kiosk   uuid;
  v_teacher2 uuid;
  v_branch  uuid;
  v_two     uuid;
  v_today   date := (now() at time zone 'Asia/Bangkok')::date;
  v_notice  uuid;
  v_reg_a   uuid := gen_random_uuid();
  v_reg_b   uuid := gen_random_uuid();
  v_reg_c   uuid := gen_random_uuid();
  v_reg_somo uuid;
  v_reg_d   uuid := gen_random_uuid();
  v_reg_e   uuid := gen_random_uuid();
  v_reg_f   uuid := gen_random_uuid();
  v_reg_g   uuid := gen_random_uuid();
  v_month   date := date_trunc('month', (now() at time zone 'Asia/Bangkok'))::date;
  v_order   uuid;
  v_doc     uuid;
  v_student uuid;
  v_package uuid;
  v_sale    jsonb;
  v_missing text[] := '{}';
begin
  -- ---------- 1. find the real accounts ----------
  select id into v_admin   from public.profiles where lower(email) = lower(admin_email);
  select id into v_teacher from public.profiles where lower(email) = lower(teacher_email);
  select id into v_parent  from public.profiles where lower(email) = lower(parent_email);
  if kiosk_email is not null then
    select id into v_kiosk from public.profiles where lower(email) = lower(kiosk_email);
    if v_kiosk is null then v_missing := v_missing || kiosk_email; end if;
  end if;
  if admin2_email is not null then
    select id into v_admin2 from public.profiles where lower(email) = lower(admin2_email);
    if v_admin2 is null then v_missing := v_missing || admin2_email; end if;
  end if;
  if teacher2_email is not null then
    select id into v_teacher2 from public.profiles where lower(email) = lower(teacher2_email);
    if v_teacher2 is null then v_missing := v_missing || teacher2_email; end if;
  end if;
  if v_admin   is null then v_missing := v_missing || admin_email;   end if;
  if v_teacher is null then v_missing := v_missing || teacher_email; end if;
  if v_parent  is null then v_missing := v_missing || parent_email;  end if;
  if cardinality(v_missing) > 0 then
    raise exception 'No profile for: %. Each of these must sign in to the app with Google once, then run this again.',
      array_to_string(v_missing, ', ');
  end if;
  if v_parent in (v_admin, v_teacher) or v_parent = v_kiosk then
    raise exception 'The parent email must be a different account from admin, teacher and kiosk.';
  end if;
  if v_admin2 in (v_admin, v_teacher, v_parent) or v_admin2 = v_kiosk then
    raise exception 'The second admin must be a different account from the others.';
  end if;
  if v_teacher2 in (v_admin, v_admin2, v_teacher, v_parent) or v_teacher2 = v_kiosk then
    raise exception 'The second branch''s teacher must be a different account from the others.';
  end if;
  if v_teacher = v_admin then
    raise exception 'Use a different account for the teacher than for the admin (the admin already sees everything).';
  end if;

  -- ---------- 2. branch, VAT, weekly schedule ----------
  insert into public.branches (code, name, address)
    values ('BKK', 'สาขาหลัก', 'กรุงเทพมหานคร')
  on conflict (code) do update set name = excluded.name
  returning id into v_branch;
  update public.branches set legal_name = coalesce(legal_name, 'บริษัท ตัวอย่าง จำกัด'), tax_branch_code = coalesce(tax_branch_code, '00000')
   where id = v_branch;

  insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account)
    values (v_branch, true, true, 7, promptpay_id, bank_account)
  on conflict (branch_id) do update
    set vat_enabled = true, vat_inclusive = true, vat_rate = 7,
        promptpay_id = coalesce(excluded.promptpay_id, public.branch_settings.promptpay_id),
        bank_account = coalesce(excluded.bank_account, public.branch_settings.bank_account),
        updated_at = now();
  update public.branch_settings set old_student_kiosk_enabled = true where branch_id = v_branch;   -- #117

  insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity)
  select v_branch, s.weekday, s.starts_at, s.ends_at, 30
    from (values (1, time '17:00', time '18:00'), (3, time '17:00', time '18:00'), (3, time '18:15', time '19:15'),
                 (5, time '17:00', time '18:00'), (6, time '10:00', time '11:00')) as s(weekday, starts_at, ends_at)
   where not exists (select 1 from public.class_schedules cs
                      where cs.branch_id = v_branch and cs.weekday = s.weekday and cs.starts_at = s.starts_at);

  -- ---------- 3. roles and branch links ----------
  update public.profiles set role = 'admin'   where id in (v_admin, v_admin2);
  update public.profiles set role = 'teacher' where id = v_teacher;
  if v_kiosk is not null then
    update public.profiles set role = 'kiosk' where id = v_kiosk;
  end if;
  insert into public.profile_branches (profile_id, branch_id)
  select p, v_branch from unnest(array[v_admin, v_teacher, v_kiosk]) as p
   where p is not null
  on conflict do nothing;
  insert into public.teachers (profile_id, employment_status, daily_rate)
    values (v_teacher, 'probation', 600)
  on conflict (profile_id) do nothing;

  -- ---------- 4. class sessions (through the real function, as the admin) ----------
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform public.generate_class_sessions(v_branch, date_trunc('week', v_today)::date, v_today + 27);

  -- ---------- 5. demo students (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp1') then
    raise notice 'Demo students already exist; skipped creating them again.';
  else
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, created_at) values
      (v_reg_a, v_branch, v_parent,
       '{"demo_tag":"mvp1","first_name":"ด.ช.ภูมิ","last_name":"ใจดี","first_name_en":"Phum","last_name_en":"Jaidee",
         "nickname":"ภูมิ","birth_date":"2017-03-15","gender":"male","height_cm":128,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, true, now() - interval '7 days'),
      (v_reg_b, v_branch, v_parent,
       '{"demo_tag":"mvp1","first_name":"ด.ญ.ข้าวหอม","last_name":"ใจดี","first_name_en":"Khaohom","last_name_en":"Jaidee",
         "nickname":"ข้าวหอม","birth_date":"2015-11-02","gender":"female","height_cm":141,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, now() - interval '5 days'),
      (v_reg_c, v_branch, v_parent,
       '{"demo_tag":"mvp1","first_name":"ด.ญ.ใบเตย","last_name":"ใจดี","first_name_en":"Baitoey","last_name_en":"Jaidee",
         "nickname":"ใบเตย","birth_date":"2019-08-01","gender":"female",
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, now() - interval '1 day');

    -- act as the teacher for the staff steps, so every rule and audit log runs as in the app
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);

    -- ภูมิ: 8 sessions + membership, cash, 4 classes
    v_student := (public.approve_registration(v_reg_a, '{}'::jsonb) ->> 'student_id')::uuid;
    v_sale := public.sell_package(v_student,
      (select id from public.package_templates where name = '8 ครั้ง / 30 วัน' and is_active limit 1), true, 'cash');
    select id into v_package from public.student_packages where student_id = v_student order by created_at desc limit 1;
    perform public.book_sessions(v_package,
      -- one class a day and two a week, as this package allows
      (select array_agg(id) from (
         select id from (select id, class_date, row_number() over (partition by date_trunc('week', class_date::timestamp) order by class_date) as n
                           from (select distinct on (class_date) id, class_date from public.class_sessions
                                  where branch_id = v_branch and not cancelled and class_date >= v_today
                                  order by class_date, starts_at desc) d) w
          where n <= 2 order by class_date limit 4) s));
    raise notice 'ภูมิ: receipt %', v_sale ->> 'doc_no';

    -- ข้าวหอม: unlimited + membership, transfer, 3 classes
    v_student := (public.approve_registration(v_reg_b, '{}'::jsonb) ->> 'student_id')::uuid;
    v_sale := public.sell_package(v_student,
      (select id from public.package_templates where sessions is null and is_active order by sort_order limit 1), true, 'transfer');
    select id into v_package from public.student_packages where student_id = v_student order by created_at desc limit 1;
    perform public.book_sessions(v_package,
      (select array_agg(id) from (select id from public.class_sessions
                                   where branch_id = v_branch and not cancelled and class_date >= v_today
                                   order by class_date, starts_at limit 3) s));
    raise notice 'ข้าวหอม: receipt %', v_sale ->> 'doc_no';
    raise notice 'ใบเตย: left pending for a live approval';
  end if;

  -- ---------- 6. MVP2: trial booking + teachers of each class (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp2') then
    raise notice 'MVP2 demo data already exists; skipped.';
  else
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, created_at) values
      (v_reg_d, v_branch, v_parent,
       '{"demo_tag":"mvp2","first_name":"ด.ช.กล้า","last_name":"ใจดี","first_name_en":"Kla","last_name_en":"Jaidee",
         "nickname":"กล้า","birth_date":"2018-11-20","gender":"male",
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, now() - interval '1 day');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    perform public.book_trial(v_reg_d,
      (select id from public.class_sessions where branch_id = v_branch and not cancelled and class_date >= v_today
        order by class_date, starts_at limit 1));

    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    perform public.set_session_teachers(s.id, array[v_teacher], false)
       from public.class_sessions s where s.branch_id = v_branch and not s.cancelled and s.class_date >= v_today;
    raise notice 'กล้า: trial booked; teacher set on upcoming classes';
  end if;

  -- ---------- 7. Redesign 09: two classes today (every run; existing ones are kept) ----------
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, capacity)
  select v_branch, v_today, t.s, t.e, 30
    from (values (time '15:30', time '16:30'), (time '17:00', time '18:00')) t(s, e)
  on conflict (branch_id, class_date, starts_at) do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform public.set_session_teachers(s.id, array[v_teacher], false)
     from public.class_sessions s where s.branch_id = v_branch and not s.cancelled and s.class_date = v_today;
  raise notice 'Classes today: 15:30 and 17:00';

  -- ---------- 8. MVP2.2: health note with consent, a cancelled receipt of last month, a month-end slip (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp2.2') then
    raise notice 'MVP2.2 demo data already exists; skipped.';
  else
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, health_consent, consent_version, created_at) values
      (v_reg_e, v_branch, v_parent,
       '{"demo_tag":"mvp2.2","first_name":"ด.ญ.มะลิ","last_name":"ใจดี","first_name_en":"Mali","last_name_en":"Jaidee",
         "nickname":"มะลิ","birth_date":"2016-02-10","gender":"female","height_cm":133,"medical_notes":"หอบหืด พกยาพ่นในกระเป๋าสีแดง",
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, true, '2026-12', now() - interval '45 days');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_student := (public.approve_registration(v_reg_e, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where sessions is null and is_active order by sort_order limit 1), true, 'transfer');
    select id into v_package from public.student_packages where student_id = v_student order by created_at desc limit 1;
    perform public.book_sessions(v_package,
      (select array_agg(id) from (select id from public.class_sessions
                                   where branch_id = v_branch and not cancelled and class_date >= v_today
                                   order by class_date, starts_at limit 4) s));

    -- paid last month, cancelled today (the manager's part is done by the teacher here)
    perform set_config('request.jwt.claims', json_build_object('sub', v_parent, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_parent::text, true);
    v_order := (public.request_package_purchase(v_student, (select id from public.package_templates where name = '4 ครั้ง / 30 วัน' and is_active limit 1),
      false, 'transfer', v_parent || '/demo-slip-last-month.png') ->> 'order_id')::uuid;
    update public.orders set created_at = (v_month - 9)::timestamp at time zone 'Asia/Bangkok', transferred_on = v_month - 10 where id = v_order;
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_doc := (public.review_order(v_order, true, null) ->> 'document_id')::uuid;
    perform public.request_void_document(v_doc, 'ผู้ปกครองซื้อซ้ำ');
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    perform public.review_void_document(v_doc, true, null);

    -- transferred on the last day of last month, still waiting for review
    perform set_config('request.jwt.claims', json_build_object('sub', v_parent, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_parent::text, true);
    v_order := (public.request_package_purchase(v_student, (select id from public.package_templates where name = '4 ครั้ง / 30 วัน' and is_active limit 1),
      false, 'promptpay', v_parent || '/demo-slip-month-end.png') ->> 'order_id')::uuid;
    update public.orders set created_at = v_month::timestamp at time zone 'Asia/Bangkok' - interval '2 hours', transferred_on = v_month - 1 where id = v_order;
    raise notice 'มะลิ: health note, a cancelled receipt of last month and a month-end slip';
  end if;

  -- ---------- 9. MVP3a: second branch with every class type (every run), two students (once) ----------
  insert into public.branches (code, name, address, legal_name, tax_branch_code)
    values ('TWO', 'สาขาสอง', 'กรุงเทพมหานคร', 'บริษัท ตัวอย่าง จำกัด', '00001')
  on conflict (code) do update set name = excluded.name
  returning id into v_two;
  insert into public.branch_settings (branch_id, vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account)
    select v_two, b.vat_enabled, b.vat_inclusive, b.vat_rate, b.promptpay_id, b.bank_account
      from public.branch_settings b where b.branch_id = v_branch
  on conflict (branch_id) do nothing;
  insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity, class_type, age_min, age_max)
  select v_two, s.d, s.a, s.e, s.c, s.k::public.class_type, s.lo, s.hi
    from (values (3, time '16:00', time '17:30', 20, 'basic', null::int, null::int), (3, time '17:30', time '19:00', 15, 'athletes', null, null),
                 (5, time '17:30', time '19:00', 15, 'athletes', null, null), (6, time '09:00', time '10:30', null, 'poomsae', null, null),
                 (6, time '10:30', time '12:00', 20, 'basic', 4, 8), (6, time '14:30', time '16:00', 20, 'basic', 9, null),
                 (0, time '06:30', time '07:30', null, 'run', null, null)) as s(d, a, e, c, k, lo, hi)
   where not exists (select 1 from public.class_schedules cs where cs.branch_id = v_two and cs.weekday = s.d and cs.starts_at = s.a);
  insert into public.profile_branches (profile_id, branch_id)
    select p, v_two from unnest(array[v_admin, v_teacher2]) p where p is not null on conflict do nothing;
  if v_teacher2 is not null then
    update public.profiles set role = 'teacher' where id = v_teacher2;
    insert into public.teachers (profile_id, employment_status, daily_rate) values (v_teacher2, 'probation', 600) on conflict (profile_id) do nothing;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform public.generate_class_sessions(v_two, date_trunc('week', v_today)::date, v_today + 27);
  insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, capacity, class_type)
  values (v_two, v_today, '16:00', '17:30', 20, 'basic'), (v_two, v_today, '17:30', '19:00', 15, 'athletes')
  on conflict (branch_id, class_date, starts_at) do nothing;
  if v_teacher2 is not null then
    perform public.set_session_teachers(s.id, array[v_teacher2], false)
       from public.class_sessions s where s.branch_id = v_two and not s.cancelled and s.class_date >= v_today;
  end if;

  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp3a') then
    raise notice 'MVP3a demo data already exists; skipped.';
  else
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
      (v_reg_f, v_two, v_parent,
       '{"demo_tag":"mvp3a","first_name":"ด.ช.ณัท","last_name":"ใจดี","first_name_en":"Nat","last_name_en":"Jaidee",
         "nickname":"ณัท","birth_date":"2014-06-10","gender":"male","height_cm":148,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]},{"full_name":"ผู้ปกครองตัวอย่าง 2","relation":"พ่อ","phones":["0800000002"]}]}',
       true, true, '2026-12', now() - interval '20 days');
    v_student := (public.approve_registration(v_reg_f, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where name = 'เบสิค + นักกีฬา ไม่จำกัด / 30 วัน' and is_active limit 1), true, 'transfer');
    select id into v_package from public.student_packages where student_id = v_student order by created_at desc limit 1;
    perform public.book_sessions(v_package,
      (select array_agg(id) from public.class_sessions where branch_id = v_two and not cancelled
          and class_type in ('basic', 'athletes') and class_date between v_today and v_today + 6));
    if not exists (select 1 from public.students where code = 'OLD-101') then
      perform public.import_students(v_branch, jsonb_build_array(jsonb_build_object(
        'code', 'OLD-101', 'first_name', 'ด.ญ.ใบบัว', 'last_name', 'ตัวอย่าง', 'nickname', 'ใบบัว', 'birth_date', '2016-09-12', 'gender', 'หญิง',
        'belt', 'สายเหลือง 1', 'membership_expires_on', (v_today + 120)::text, 'exam_count', '6',
        'package', '8 ครั้ง / 30 วัน', 'sessions_left', '3', 'package_expires_on', (v_today + 14)::text)), true);
    end if;
    raise notice 'ณัท: สาขาสอง, Basic + Athletes · ใบบัว: old student without a parent';
  end if;

  -- ---------- 10. MVP3b: days not picked yet, a run package, notices, the follow-up list (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp3b') then
    raise notice 'MVP3b demo data already exists; skipped.';
  else
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
      (v_reg_g, v_branch, v_parent,
       '{"demo_tag":"mvp3b","first_name":"ด.ช.ต้นน้ำ","last_name":"ใจดี","first_name_en":"Tonnam","last_name_en":"Jaidee",
         "nickname":"ต้นน้ำ","birth_date":"2016-02-10","gender":"male","height_cm":138,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, '2026-12', now() - interval '3 days');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_student := (public.approve_registration(v_reg_g, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where name = '8 ครั้ง / 30 วัน' and is_active limit 1), true, 'cash');

    select student_id into v_student from public.registrations
     where payload->>'demo_tag' = 'mvp3a' and payload->>'nickname' = 'ณัท' and student_id is not null limit 1;
    if v_student is not null then
      perform set_config('request.jwt.claims', json_build_object('sub', coalesce(v_teacher2, v_admin), 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', coalesce(v_teacher2, v_admin)::text, true);
      perform public.sell_package(v_student,
        (select id from public.package_templates where name = 'วิ่งเช้า 5 ครั้ง / 30 วัน' and is_active limit 1), false, 'cash');
    end if;

    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    -- important on the parent home, unless someone already posted an important notice there
    perform public.post_notice(v_branch, 'ที่จอดรถหน้ายิมปิดซ่อมถึงสิ้นเดือน กรุณาจอดที่ลานด้านหลังอาคาร', v_today + 14,
      not exists (select 1 from public.notices n where n.important and n.taken_down_at is null and n.show_until >= v_today
                    and (n.branch_id is null or n.branch_id = v_branch)));
    perform public.post_notice(null, 'รับชุดเทควันโดที่สั่งไว้ได้ที่เคาน์เตอร์ ตั้งแต่วันจันทร์หน้า', v_today + 20);
    perform public.post_notice(v_two, 'เปิดรับสมัครแข่งรายการเยาวชน แจ้งชื่อกับครูภายในสัปดาห์นี้', v_today + 7);

    -- follow-up list: past check-ins cannot go through the app, so these four are written directly
    with kid(code, br, first, last, nick, birth, paid, started, expires, used, came, phones, rel, status) as (values
      ('590001', v_branch, 'ด.ญ.แพรวา', 'ตั้งใจ', 'แพรวา', date '2017-01-20', 30, 28, 1, 2, 20, array['0800000011', '0800000012'], 'พ่อ', 'active'),
      ('590002', v_branch, 'ด.ช.ณดล', 'รักเรียน', 'ณดล', date '2015-07-02', 40, 38, -9, 6, 12, array['0800000013'], 'แม่', 'expired'),
      ('590003', v_branch, 'ด.ญ.มะปราง', 'สายใจ', 'มะปราง', date '2018-04-11', 15, null, null, 0, null, array['0800000014'], 'แม่', 'active'),
      ('590004', v_two, 'ด.ช.ต้นกล้า', 'ใจดี', 'ต้นกล้า', date '2016-10-30', 25, 23, 6, 1, 16, array['0800000015'], 'แม่', 'active')
    ), st as (
      insert into public.students (branch_id, code, first_name, last_name, nickname, birth_date, membership_expires_on)
      select br, code, first, last, nick, birth, v_today + 200 from kid
      returning id, code
    ), g as (
      insert into public.guardians (student_id, full_name, relation, phones)
      select st.id, 'ผู้ปกครองของ' || kid.nick, kid.rel, kid.phones from st join kid using (code)
    ), pk as (
      insert into public.student_packages (branch_id, student_id, template_id, name, price, sessions_total, sessions_used, duration_days,
                                           paid_on, starts_on, expires_on, must_start_by, status, class_types, weekly_limit)
      select kid.br, st.id, (select id from public.package_templates where name = '8 ครั้ง / 30 วัน'), '8 ครั้ง / 30 วัน', 2500, 8,
             kid.used, 30, v_today - kid.paid, v_today - kid.started, v_today + kid.expires, v_today - kid.paid + 365,
             kid.status::public.package_status, '{basic}', 2
        from st join kid using (code)
      returning id, student_id, branch_id
    )
    insert into public.attendances (branch_id, student_id, student_package_id, client_uuid, scanned_at, method)
    select pk.branch_id, pk.student_id, pk.id, gen_random_uuid(), ((v_today - kid.came) + time '17:05') at time zone 'Asia/Bangkok', 'scan'
      from pk join st on st.id = pk.student_id join kid using (code) where kid.came is not null;
    insert into public.follow_up_calls (student_id, branch_id, result, called_by, called_at)
    select id, branch_id, 'no_answer', v_teacher, now() - interval '2 days' from public.students where code = '590002';
    raise notice 'ต้นน้ำ: pick the weekly days as the parent · follow-up list: แพรวา, ณดล, มะปราง (BKK), ต้นกล้า (TWO)';
  end if;

  -- ---------- 11. MVP3b.1: one notice with an edit history (once per notice; also on a project that already ran section 10) ----------
  select id into v_notice from public.notices
   where branch_id = v_branch and body = 'ที่จอดรถหน้ายิมปิดซ่อมถึงสิ้นเดือน กรุณาจอดที่ลานด้านหลังอาคาร'
     and edit_count = 0 and taken_down_at is null and show_until >= v_today
   order by created_at limit 1;
  if v_notice is null then
    raise notice 'MVP3b.1 demo data already exists or the parking notice is gone; skipped.';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    perform public.edit_notice(v_notice, 'ที่จอดรถหน้ายิมปิดซ่อมถึงสิ้นเดือน กรุณาจอดที่ลานด้านหลังอาคาร ขออภัยในความไม่สะดวก',
                               (select show_until from public.notices where id = v_notice));
    raise notice 'ประกาศที่จอดรถ: edited once, the notice list shows the history';
  end if;

  -- ---------- 12. MVP3b.3: the BKK parking notice is important (skipped while another important notice shows there) ----------
  select id into v_notice from public.notices
   where branch_id = v_branch and body like 'ที่จอดรถหน้ายิมปิดซ่อม%' and taken_down_at is null and show_until >= v_today
     and not exists (select 1 from public.notices n where n.important and n.taken_down_at is null and n.show_until >= v_today
                       and (n.branch_id is null or n.branch_id = v_branch))
   order by created_at limit 1;
  if v_notice is null then
    raise notice 'MVP3b.3: an important notice already shows, or the parking notice is gone; skipped.';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    perform public.edit_notice(v_notice, (select body from public.notices where id = v_notice),
                               (select show_until from public.notices where id = v_notice), true);
    raise notice 'ประกาศที่จอดรถ: marked important, it shows on the parent home';
  end if;

  -- ---------- 13. MVP3b.5: a paid weekly package with no days, to book day by day (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp3b5') then
    raise notice 'MVP3b.5 demo data already exists; skipped.';
  else
    v_reg_somo := gen_random_uuid();
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
      (v_reg_somo, v_branch, v_parent,
       '{"demo_tag":"mvp3b5","first_name":"ด.ญ.ส้มโอ","last_name":"ใจดี","first_name_en":"Somo","last_name_en":"Jaidee",
         "nickname":"ส้มโอ","birth_date":"2015-05-20","gender":"female","height_cm":142,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, '2026-12', now() - interval '2 days');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_student := (public.approve_registration(v_reg_somo, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where name = '8 ครั้ง / 30 วัน' and is_active limit 1), true, 'cash');
    raise notice 'ส้มโอ: book single days as the parent';
  end if;

  -- ---------- 14. MVP3c: a missed class costs the session (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp3c') then
    raise notice 'MVP3c demo data already exists; skipped.';
  else
    v_reg := gen_random_uuid();
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
      (v_reg, v_branch, v_parent,
       '{"demo_tag":"mvp3c","first_name":"ด.ช.ขุนเขา","last_name":"ใจดี","first_name_en":"Khunkhao","last_name_en":"Jaidee",
         "nickname":"ขุนเขา","birth_date":"2016-03-15","gender":"male","height_cm":135,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, '2026-12', now() - interval '2 days');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_student := (public.approve_registration(v_reg, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where name = '8 ครั้ง / 30 วัน' and is_active limit 1), true, 'cash');
    select id into v_package from public.student_packages where student_id = v_student order by created_at desc limit 1;
    insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
      values (v_branch, (now() at time zone 'Asia/Bangkok')::date - 1, '09:00', '10:00', 'basic')
      on conflict (branch_id, class_date, starts_at) do update set class_date = excluded.class_date
      returning id into v_session;
    insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
      values (v_branch, v_student, v_package, v_session, v_teacher);
    update public.bookings set status = 'absent' where student_id = v_student and class_session_id = v_session;
    raise notice 'ขุนเขา: missed yesterday, 7 of 8 sessions left';
  end if;

  -- ---------- 15. MVP3c round 2: classes to take leave from (tomorrow is too late, +3 and +5 days are not) ----------
  select p.student_id, p.id into v_student, v_package
    from public.registrations r join public.students s on s.first_name = r.payload->>'first_name' and s.last_name = r.payload->>'last_name'
    join public.student_packages p on p.student_id = s.id and p.status = 'active'
   where r.payload->>'demo_tag' = 'mvp3c' and s.branch_id = v_branch
   limit 1;
  if v_package is not null and not exists (
       select 1 from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
        where b.student_id = v_student and cs.starts_at = '08:00') then
    for i in 1..3 loop
      insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
        values (v_branch, (now() at time zone 'Asia/Bangkok')::date + (array[1, 3, 5])[i], '08:00', '09:00', 'basic')
        on conflict (branch_id, class_date, starts_at) do update set class_date = excluded.class_date
        returning id into v_session;
      insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
        values (v_branch, v_student, v_package, v_session, v_teacher);
    end loop;
    raise notice 'ขุนเขา: booked tomorrow, +3 and +5 days';
  end if;

  -- ---------- 15b. MVP3c round 3: one class 10 days out, to close with a holiday (once) ----------
  if v_package is not null and not exists (
       select 1 from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
        where b.student_id = v_student and cs.starts_at = '07:00') then
    insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, class_type)
      values (v_branch, (now() at time zone 'Asia/Bangkok')::date + 10, '07:00', '08:00', 'basic')
      on conflict (branch_id, class_date, starts_at) do update set class_date = excluded.class_date
      returning id into v_session;
    insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
      values (v_branch, v_student, v_package, v_session, v_teacher);
    raise notice 'ขุนเขา: booked +10 days at 07:00';
  end if;

  -- ---------- 15c. MVP3c item 9: a paid weekly package with no days, to choose around holidays (once) ----------
  if exists (select 1 from public.registrations where payload->>'demo_tag' = 'mvp3c9') then
    raise notice 'MVP3c item 9 demo data already exists; skipped.';
  else
    v_reg := gen_random_uuid();
    insert into public.registrations (id, branch_id, account_id, payload, pdpa_consent, publish_consent, consent_version, created_at) values
      (v_reg, v_branch, v_parent,
       '{"demo_tag":"mvp3c9","first_name":"ด.ญ.ฟ้าใส","last_name":"ใจดี","first_name_en":"Fahsai","last_name_en":"Jaidee",
         "nickname":"ฟ้าใส","birth_date":"2016-04-08","gender":"female","height_cm":136,
         "guardians":[{"full_name":"ผู้ปกครองตัวอย่าง","relation":"แม่","phones":["0800000001"]}]}',
       true, false, '2026-12', now() - interval '1 day');
    perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_teacher::text, true);
    v_student := (public.approve_registration(v_reg, '{}'::jsonb) ->> 'student_id')::uuid;
    perform public.sell_package(v_student,
      (select id from public.package_templates where name = '8 ครั้ง / 30 วัน' and is_active limit 1), true, 'cash');
    raise notice 'ฟ้าใส: choose weekly days as the parent';
  end if;

  -- ---------- 16. #133: คลาส 3 เดือนข้างหน้า และวันหยุดตัวอย่าง (อีก 45 วัน) ----------
  insert into public.holidays (branch_id, holiday_date, name) values (null, v_today + 45, 'วันหยุดตัวอย่าง')
  on conflict (branch_id, holiday_date) do nothing;
  update public.class_sessions cs set cancelled = true, cancel_reason = 'holiday'
   where cs.class_date = v_today + 45 and not cs.cancelled
     and not exists (select 1 from public.bookings b where b.class_session_id = cs.id and b.status = 'booked');
  perform public._generate_sessions(v_branch, v_today, public._horizon(v_today));
  perform public._generate_sessions(v_two, v_today, public._horizon(v_today));

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  raise notice 'Done. Branch BKK id %, branch TWO id %', v_branch, v_two;
end $$;
