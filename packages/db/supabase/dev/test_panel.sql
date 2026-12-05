-- ฟังก์ชันของหน้าทดสอบในเครื่อง (/dev) · local เท่านั้น ห้ามรันบน staging/production
-- โหลดต่อจาก seed.sql ตอน `pnpm db:reset` (config.toml [db.seed]) · `supabase db push` ไม่รันไฟล์นี้
-- โหลดเข้าฐานข้อมูลเดิมโดยไม่ reset: psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f <ไฟล์นี้>
-- รันซ้ำได้ · ทุกข้อมูลทดสอบมีเคสใน supabase/tests/dev_panel_test.sql

-- ใช้ได้เฉพาะฐานข้อมูลที่มีผู้ใช้ทดสอบจาก seed.sql
create or replace function public._dev_user(p_email text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.profiles where email = p_email;
  if v is null then raise exception 'DEV_ONLY'; end if;
  return v;
end $$;

-- ทำรายการในนามผู้ใช้ทดสอบ (มีผลถึงจบ transaction)
create or replace function public._dev_act_as(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('request.jwt.claims', case when p_user is null then '' else
            jsonb_build_object('sub', p_user, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
end $$;

-- คลาสที่กำลังเรียนอยู่ตอนนี้ของสาขา BKK: ใช้คลาสเดิมถ้ามี ไม่มีก็สร้างคลาสพิเศษ 1 ชั่วโมง
-- เลือกแบบเดียวกับเครื่องเช็คชื่อ (pickCurrentSession): คลาสแรกของวันที่ยังไม่จบ
create or replace function public._dev_class_now(p_branch uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_now timestamp := now() at time zone 'Asia/Bangkok';
  v_start time := date_bin('5 minutes', v_now, timestamp '2000-01-01')::time;
  v_id uuid;
  v_begins time;
begin
  select id, starts_at into v_id, v_begins from public.class_sessions
   where branch_id = p_branch and class_date = v_now::date and not cancelled and ends_at > v_now::time
   order by starts_at limit 1;
  if v_id is null or v_begins > v_now::time then
    insert into public.class_sessions (branch_id, class_date, starts_at, ends_at, capacity)
    values (p_branch, v_now::date, v_start,
            case when v_start >= time '23:00' then time '23:59:59' else v_start + interval '1 hour' end, 30)
    on conflict (branch_id, class_date, starts_at) do update set cancelled = false, ends_at = excluded.ends_at
    returning id into v_id;
  end if;
  -- ครูที่ผู้ทดสอบตั้งไว้แล้วไม่ถูกเปลี่ยน
  if not exists (select 1 from public.class_session_teachers where class_session_id = v_id) then
    perform public._dev_act_as(public._dev_user('manager@demo.test'));
    perform public.set_session_teachers(v_id, array[public._dev_user('teacher@demo.test')], false);
  end if;
  return v_id;
end $$;

-- สร้างข้อมูลทดสอบ 1 ชุด: นักเรียนใหม่ทุกครั้ง ผ่านฟังก์ชันจริง (อนุมัติ → ขาย → จอง) ในนามครูทดสอบ
-- แล้วจึงแก้เฉพาะคอลัมน์ที่กฎการจองไม่ยอมให้เกิดขึ้นเอง
create or replace function public.dev_setup(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_teacher uuid := public._dev_user('teacher@demo.test');
  v_parent uuid := public._dev_user('parent@demo.test');
  v_today date := public.bkk_today();
  v_branch uuid;
  v_other uuid;
  v_class uuid;
  v_class_time text;
  v_label text;
  v_label_en text;
  v_nickname text;
  v_reg uuid;
  v_student uuid;
  v_code text;
  v_pkg uuid;
  v_template uuid;
  v_slip text;
begin
  perform public._dev_user('admin@demo.test');
  select id into v_branch from public.branches where code = 'BKK';
  if v_branch is null then raise exception 'DEV_ONLY'; end if;

  -- ชื่อชุดเป็นนามสกุล (เห็นในรายชื่อนักเรียน) ส่วนชื่อเล่นเป็นชื่อเด็กจริง ๆ เพราะเครื่องเช็คชื่อแสดงชื่อเล่นตัวใหญ่
  select l.th, l.en, l.nickname into v_label, v_label_en, v_nickname from (values
    ('class_now', null, null, null),
    ('ready', 'พร้อมเช็คชื่อ', 'Ready', 'ปลื้ม'),
    ('no_sessions', 'ครั้งเรียนหมด', 'NoSessions', 'นนท์'),
    ('expired', 'แพ็กเกจหมดอายุ', 'Expired', 'อุ้ม'),
    ('other_branch', 'แพ็กเกจสาขาอื่น', 'OtherBranch', 'บีม'),
    ('membership_expired', 'สมาชิกหมดอายุ', 'Membership', 'มายด์'),
    ('slip_waiting', 'สลิปรอตรวจ', 'Slip', 'ต้นไม้'),
    ('exam_ready', 'พร้อมสอบเลื่อนสาย', 'Exam', 'แชมป์'),
    ('pick_days', 'ยังไม่เลือกวันเรียน', 'PickDays', 'ต้นข้าว')) l(name, th, en, nickname)
   where l.name = p_name;
  if not found then raise exception 'BAD_INPUT'; end if;

  -- ทุกชุดที่ต้องสแกนบัตรต้องมีคลาสตอนนี้
  if p_name in ('class_now', 'ready', 'no_sessions', 'expired', 'other_branch') then
    v_class := public._dev_class_now(v_branch);
    select to_char(starts_at, 'HH24:MI') || '–' || to_char(ends_at, 'HH24:MI') into v_class_time
      from public.class_sessions where id = v_class;
  end if;
  if p_name = 'class_now' then
    perform public._dev_act_as(null);
    return jsonb_build_object('class_time', v_class_time);
  end if;

  insert into public.registrations (branch_id, account_id, payload, pdpa_consent, publish_consent)
  values (v_branch, v_parent, jsonb_build_object(
      'first_name', 'ทดสอบ', 'last_name', v_label, 'first_name_en', 'Test', 'last_name_en', v_label_en,
      'nickname', v_nickname, 'birth_date', '2017-05-20', 'gender', 'male',
      'guardians', jsonb_build_array(jsonb_build_object('full_name', 'คุณแม่ ทดสอบ', 'relation', 'แม่',
                                                        'phones', jsonb_build_array('0812345678')))), true, false)
  returning id into v_reg;

  perform public._dev_act_as(v_teacher);
  select r ->> 'code', (r ->> 'student_id')::uuid into v_code, v_student
    from public.approve_registration(v_reg, '{}') r;
  select id into v_template from public.package_templates
   where sessions = 8 and is_active and branch_id is null order by sort_order limit 1;

  if p_name = 'slip_waiting' then
    -- ผู้ปกครองส่งสลิปเอง · แอปเก็บรูปตัวอย่างไว้ที่ path นี้
    perform public._dev_act_as(v_parent);
    v_slip := v_parent::text || '/' || gen_random_uuid()::text || '.png';
    perform public.request_package_purchase(v_student, v_template, true, 'promptpay', v_slip);
  else
    perform public.sell_package(v_student, v_template, true, 'cash');
    select id into v_pkg from public.student_packages where student_id = v_student;
    if v_class is not null then perform public.book_sessions(v_pkg, array[v_class]); end if;
  end if;

  if p_name = 'no_sessions' then
    update public.student_packages
       set paid_on = v_today - 10, starts_on = v_today - 10, expires_on = v_today + 19, sessions_used = sessions_total
     where id = v_pkg;
  elsif p_name = 'expired' then
    update public.student_packages
       set paid_on = v_today - 30, starts_on = v_today - 30, expires_on = v_today - 1, sessions_used = 3
     where id = v_pkg;
  elsif p_name = 'other_branch' then
    insert into public.branches (code, name, address) values ('TST', 'สาขาทดสอบ 2', 'ข้อมูลทดสอบ')
    on conflict (code) do update set name = excluded.name returning id into v_other;
    insert into public.branch_settings (branch_id) values (v_other) on conflict do nothing;
    update public.student_packages set branch_id = v_other where id = v_pkg;
  elsif p_name = 'membership_expired' then
    update public.memberships set starts_on = v_today - 366, expires_on = v_today - 1 where student_id = v_student;
    update public.students set membership_expires_on = v_today - 1 where id = v_student;
  elsif p_name = 'exam_ready' then
    update public.students st set exam_counter = r.classes_required, exam_eligible_at = now()
      from public.belt_ranks r where r.id = st.belt_rank_id and st.id = v_student;
  end if;

  perform public._dev_act_as(null);
  return jsonb_strip_nulls(jsonb_build_object('code', v_code, 'student_id', v_student, 'nickname', v_nickname,
                                              'class_time', v_class_time, 'slip_path', v_slip));
end $$;

-- รันงานทุกคืนเหมือนเป็นวันที่กำหนด · แก้ข้อมูลจริง ย้อนกลับด้วย pnpm db:reset
create or replace function public.dev_nightly(p_date date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_absent int; v_expired int; v_inactive int;
begin
  perform public._dev_user('admin@demo.test');
  if p_date is null then raise exception 'BAD_INPUT'; end if;
  select count(*) into v_absent from public.bookings where status = 'absent';
  select count(*) into v_expired from public.student_packages where status = 'expired';
  select count(*) into v_inactive from public.students where status = 'inactive';
  perform public.nightly_job(p_date);
  return jsonb_build_object(
    'absent', (select count(*) from public.bookings where status = 'absent') - v_absent,
    'expired', (select count(*) from public.student_packages where status = 'expired') - v_expired,
    'inactive', (select count(*) from public.students where status = 'inactive') - v_inactive);
end $$;

-- หน้า /dev เรียกโดยไม่ต้องเข้าสู่ระบบ · ฟังก์ชันภายใน (_dev_*) ไม่ให้ API role เรียก
revoke execute on function public._dev_user(text), public._dev_act_as(uuid), public._dev_class_now(uuid),
  public.dev_setup(text), public.dev_nightly(date) from public, anon, authenticated;
grant execute on function public.dev_setup(text), public.dev_nightly(date) to anon, authenticated;

notify pgrst, 'reload schema';
