-- MVP3b (Release 2): ผู้ปกครองเลือกวันเรียน + ปฏิทิน · ประกาศถึงผู้ปกครอง · รายชื่อติดตาม · บันทึกการบาดเจ็บ · เบอร์โทรผู้ปกครอง
-- สัญญางาน docs/mvp3b/contracts.md · การ์ด #93 #94 #96 #98 #99 #107 · คำถาม Story 7–12, 33–35, 56–57, 61, 69, 73–74, 86, 88,
-- 123–125, 129–130, 141–147 · ทดสอบใน tests/mvp3b_test.sql · ยังไม่มีวันหยุด ลา ชดเชย (#95, #15 รอข้อ 72)

-- ============================================================
-- 1. ตาราง
-- ============================================================
-- คาบประจำของแพ็กรายครั้ง (ผู้ปกครองเลือกครั้งเดียว ครูเปลี่ยนให้ได้)
alter table public.student_packages
  add column regular_schedules uuid[] check (regular_schedules is null
    or (cardinality(regular_schedules) between 1 and 7 and array_position(regular_schedules, null) is null)),
  add column regular_set_by uuid references public.profiles(id),
  add column regular_set_at timestamptz;

create type public.follow_up_result as enum ('talked', 'no_answer', 'quit');

-- ประกาศสั้นในหน้าแรกของผู้ปกครอง (ข้อ 124, 145) · branch_id null = ทุกสาขา · แก้ข้อความไม่ได้ เอาลงแล้วลงใหม่
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id),
  body text not null check (char_length(body) between 1 and 200 and body = btrim(body)),
  show_until date not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  taken_down_by uuid references public.profiles(id),
  taken_down_at timestamptz,
  check ((taken_down_by is null) = (taken_down_at is null))
);
create index on public.notices (branch_id, show_until);

-- ผลการโทรของรายชื่อติดตาม (ข้อ 123, 143)
create table public.follow_up_calls (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  branch_id uuid not null references public.branches(id),
  result public.follow_up_result not null,
  note text check (char_length(note) <= 300),
  called_by uuid not null references public.profiles(id),
  called_at timestamptz not null default clock_timestamp()
);
create index on public.follow_up_calls (student_id, called_at desc);

-- บันทึกการบาดเจ็บ (ข้อ 125, 146, 147) · ลบไม่ได้ · แก้ได้และเก็บค่าเดิม
create table public.injury_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  branch_id uuid not null references public.branches(id),
  class_session_id uuid references public.class_sessions(id),
  occurred_at timestamptz not null,
  what_happened text not null check (char_length(what_happened) between 1 and 1000),
  care_given text not null check (char_length(care_given) between 1 and 1000),
  helpers text check (char_length(helpers) <= 200),
  parent_informed_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz,
  edit_count int not null default 0,
  check (parent_informed_at is null or parent_informed_at >= occurred_at)
);
create index on public.injury_reports (student_id, occurred_at desc);
create table public.injury_report_edits (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.injury_reports(id),
  edited_by uuid not null references public.profiles(id),
  edited_at timestamptz not null default clock_timestamp(),
  before jsonb not null
);
create index on public.injury_report_edits (report_id, edited_at);

-- ประวัติเบอร์โทรที่ผู้ปกครองแก้เอง (ข้อ 130)
create table public.guardian_phone_changes (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  before text[] not null,
  after text[] not null,
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default clock_timestamp()
);
create index on public.guardian_phone_changes (student_id, changed_at desc);

alter table public.notices enable row level security;
alter table public.follow_up_calls enable row level security;
alter table public.injury_reports enable row level security;
alter table public.injury_report_edits enable row level security;
alter table public.guardian_phone_changes enable row level security;

-- อ่านได้ตามนี้ · เขียนผ่านฟังก์ชันเท่านั้น (ไม่มี policy เขียน)
create policy notices_customer on public.notices for select to authenticated
  using (public.my_role() = 'customer' and taken_down_at is null and show_until >= (now() at time zone 'Asia/Bangkok')::date
         and (branch_id is null or exists (select 1 from public.student_accounts sa join public.students s on s.id = sa.student_id
                                            where sa.account_id = auth.uid() and s.branch_id = notices.branch_id)));
create policy notices_staff on public.notices for select to authenticated
  using (public.is_staff() and (branch_id is null or public.has_branch(branch_id)));
create policy follow_up_calls_read on public.follow_up_calls for select to authenticated
  using (public.staff_sees_student(student_id));
create policy injury_reports_read on public.injury_reports for select to authenticated
  using (public.staff_sees_student(student_id));
create policy injury_report_edits_read on public.injury_report_edits for select to authenticated
  using (exists (select 1 from public.injury_reports r where r.id = report_id and public.staff_sees_student(r.student_id)));
create policy guardian_phone_changes_read on public.guardian_phone_changes for select to authenticated
  using (public.staff_sees_student(student_id));

-- ============================================================
-- 2. ตัวช่วย
-- ============================================================
-- weekly = แพ็กรายครั้งที่มีเพดานต่อสัปดาห์ (เลือกวันประจำ) · single = บุฟเฟต์หรือวิ่งเช้า (จองทีละคลาส)
-- staff = แพ็กรายครั้งที่ขายก่อน MVP3a ไม่มีเพดาน (ครูจองให้เหมือนเดิม)
create function public._package_mode(p public.student_packages) returns text
language sql immutable set search_path = public as $$
  select case when p.sessions_total is null or 'run' = any (p.class_types) then 'single'
              when p.weekly_limit is not null then 'weekly'
              else 'staff' end
$$;

-- วันเรียนครั้งแรกของแพ็ก: วันที่เริ่มนับ หรือวันแรกที่จองไว้/มาเรียน (null = ยังไม่มี)
create function public._package_first_day(p_package uuid) returns date
language sql stable security definer set search_path = public as $$
  select coalesce((select starts_on from public.student_packages where id = p_package),
                  (select min(cs.class_date) from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
                    where b.student_package_id = p_package and b.status in ('booked', 'attended')))
$$;

-- วันสุดท้ายที่ใช้แพ็กได้ (null = ยังไม่เริ่มและยังไม่ได้จอง)
create function public._package_last_day(p_package uuid) returns date
language sql stable security definer set search_path = public as $$
  select coalesce(p.expires_on, public._package_first_day(p.id) + p.duration_days - 1)
    from public.student_packages p where p.id = p_package
$$;

create function public._age_on(p_birth date, p_day date) returns int
language sql immutable set search_path = public as $$ select extract(year from age(p_day, p_birth))::int $$;

create function public._age_fits(p_age int, p_min smallint, p_max smallint) returns boolean
language sql immutable set search_path = public as $$
  select (p_min is null or p_age >= p_min) and (p_max is null or p_age <= p_max)
$$;

-- ============================================================
-- 3. สร้างคลาสล่วงหน้า: ปุ่มของแอดมิน งานทุกคืน และตอนเลือกคาบประจำ
-- ============================================================
create function public._generate_sessions(p_branch uuid, p_from date, p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, capacity, class_type, age_min, age_max)
  select cs.branch_id, cs.id, d::date, cs.starts_at, cs.ends_at, cs.capacity, cs.class_type, cs.age_min, cs.age_max
    from public.class_schedules cs
    cross join generate_series(p_from, p_to, interval '1 day') d
   where cs.branch_id = p_branch and cs.is_active
     and extract(dow from d) = cs.weekday
     and not exists (select 1 from public.holidays h where h.holiday_date = d::date
                       and (h.branch_id is null or h.branch_id = p_branch))
  on conflict (branch_id, class_date, starts_at) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.generate_class_sessions(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_admin() or (public.my_role() = 'branch_manager' and public.has_branch(p_branch))) then
    raise exception 'FORBIDDEN';
  end if;
  n := public._generate_sessions(p_branch, p_from, p_to);
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'generate_sessions', 'class_sessions', null,
            jsonb_build_object('from', p_from, 'to', p_to, 'created', n));
  return jsonb_build_object('created', n);
end $$;

-- คลาสของตารางเรียนเดียวในช่วงวันที่ (ข้ามวันหยุด) สำหรับคาบประจำที่เลยช่วงที่สร้างไว้
create function public._ensure_sessions(p_schedule uuid, p_from date, p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.class_sessions (branch_id, schedule_id, class_date, starts_at, ends_at, capacity, class_type, age_min, age_max)
  select cs.branch_id, cs.id, d::date, cs.starts_at, cs.ends_at, cs.capacity, cs.class_type, cs.age_min, cs.age_max
    from public.class_schedules cs
    cross join generate_series(p_from, p_to, interval '1 day') d
   where cs.id = p_schedule and cs.is_active
     and extract(dow from d) = cs.weekday
     and not exists (select 1 from public.holidays h where h.holiday_date = d::date
                       and (h.branch_id is null or h.branch_id = cs.branch_id))
  on conflict (branch_id, class_date, starts_at) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.nightly_job(p_today date default (now() at time zone 'Asia/Bangkok')::date) returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  -- จองแล้วไม่มา = ขาด
  update public.bookings bk set status = 'absent'
    from public.class_sessions s
   where s.id = bk.class_session_id and bk.status = 'booked' and s.class_date < p_today;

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

  -- MVP3b: คลาส 4 สัปดาห์ข้างหน้าของทุกสาขา ให้ผู้ปกครองเลือกได้ (ปุ่มของแอดมินยังใช้ได้)
  for b in select id from public.branches loop
    perform public._generate_sessions(b.id, p_today, p_today + 27);
  end loop;

  -- S-010: บอก app_health ว่างานทุกคืนทำงานแล้ว และล้างข้อผิดพลาดเก่า
  delete from public.app_errors where created_at < now() - interval '30 days';
  insert into public.job_runs (job, ran_at) values ('nightly', now()) on conflict (job) do update set ran_at = excluded.ran_at;
end $$;

-- ============================================================
-- 4. จองคลาส: กฎเดิมของ book_sessions ใช้ร่วมกันทั้งครูและผู้ปกครอง
-- ============================================================
create function public._book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_ids uuid[] := coalesce(p_sessions, '{}');
  v_min date; v_max date;
  v_booked int;
  n int := 0;
  s record;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null then raise exception 'FORBIDDEN'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if cardinality(v_ids) = 0 then return jsonb_build_object('booked', 0); end if;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x) then raise exception 'DUPLICATE'; end if;

  for s in select u.id as want, cs.* from unnest(v_ids) u(id)
             left join public.class_sessions cs on cs.id = u.id loop
    if s.branch_id is distinct from pk.branch_id or s.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
    if s.class_date < v_today then raise exception 'IN_PAST'; end if;
    if exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = s.want
                 and b.status <> 'cancelled') then
      raise exception 'DUPLICATE';
    end if;
    if not (s.class_type = any (pk.class_types)) then raise exception 'CLASS_TYPE_MISMATCH'; end if;
  end loop;

  select min(class_date), max(class_date) into v_min, v_max from public.class_sessions where id = any (v_ids);
  if pk.expires_on is not null then
    if v_max > pk.expires_on then raise exception 'OUT_OF_WINDOW'; end if;
  else
    select least(v_min, min(cs.class_date)), greatest(v_max, max(cs.class_date)) into v_min, v_max
      from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
     where b.student_package_id = pk.id and b.status in ('booked', 'attended');
    if v_max > v_min + pk.duration_days - 1 or v_min > pk.must_start_by then raise exception 'OUT_OF_WINDOW'; end if;
  end if;

  if pk.sessions_total is not null then
    select count(*) into v_booked from public.bookings where student_package_id = pk.id and status = 'booked';
    if cardinality(v_ids) > pk.sessions_total + pk.bonus_sessions - pk.sessions_used - v_booked then
      raise exception 'TOO_MANY';
    end if;
    if exists (select 1 from (select class_date, true as is_new from public.class_sessions where id = any (v_ids)
                              union all
                              select cs.class_date, false from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
                               where b.student_package_id = pk.id and b.status <> 'cancelled') d
                group by d.class_date having count(*) > 1 and bool_or(d.is_new)) then
      raise exception 'SAME_DAY';
    end if;
  end if;

  if pk.weekly_limit is not null
     and exists (select 1 from (select date_trunc('week', class_date::timestamp) as w, true as is_new
                                  from public.class_sessions where id = any (v_ids)
                                union all
                                select date_trunc('week', cs.class_date::timestamp), false
                                  from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
                                 where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup) d
                  group by d.w having count(*) > pk.weekly_limit and bool_or(d.is_new)) then
    raise exception 'WEEKLY_LIMIT';
  end if;

  if exists (select 1 from public.class_sessions cs
              where cs.id = any (v_ids) and public.package_blocked_by(pk.id, cs.class_date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  update public.bookings set status = 'booked', student_package_id = pk.id, created_by = auth.uid(), created_at = now()
   where student_id = pk.student_id and class_session_id = any (v_ids) and status = 'cancelled';
  get diagnostics n = row_count;
  insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, created_by)
  select pk.branch_id, pk.student_id, pk.id, x, auth.uid() from unnest(v_ids) x
   where not exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = x);
  get diagnostics v_booked = row_count;
  n := n + v_booked;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (pk.branch_id, auth.uid(), 'book', 'student_packages', pk.id, jsonb_build_object('sessions', to_jsonb(v_ids)));
  return jsonb_build_object('booked', n);
end $$;

create or replace function public.book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_branch uuid;
begin
  select branch_id into v_branch from public.student_packages where id = p_package;
  if v_branch is null or not (public.is_staff() and public.has_branch(v_branch)) then
    raise exception 'FORBIDDEN';
  end if;
  return public._book_sessions(p_package, p_sessions);
end $$;

-- ============================================================
-- 5. คาบประจำ (S-003, #93): ผู้ปกครองเลือกครั้งเดียว ครูเปลี่ยนให้ได้ (ข้อ 7, 8, 10, 34, 35, 73, 74, 86, 129)
-- ============================================================
-- ตารางเรียนที่เคยเป็นคาบประจำของเด็ก หรือเด็กมาเรียนในคลาสของตารางนั้นภายใน 60 วัน (ข้อ 86 รวมเด็กที่นำเข้า)
create function public._was_regular(p_student uuid, p_schedule uuid, p_except uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.student_packages p
                  where p.student_id = p_student and p.id <> p_except and p_schedule = any (p.regular_schedules))
      or exists (select 1 from public.attendances a join public.class_sessions cs on cs.id = a.class_session_id
                  where a.student_id = p_student and cs.schedule_id = p_schedule and a.voided_at is null and not a.is_trial
                    and a.scanned_at >= now() - interval '60 days')
$$;

create function public.regular_class_options(p_package uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_birth date;
  v_staff boolean;
  v_today date := public.bkk_today();
  v_from date; v_to date;
  v_queued boolean := false;
  v_block uuid; v_last date;
  v_age int;
  i int := 0;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null then raise exception 'FORBIDDEN'; end if;
  v_staff := public.is_staff() and public.has_branch(pk.branch_id);
  if not (v_staff or public.owns_student(pk.student_id)) then raise exception 'FORBIDDEN'; end if;
  if public._package_mode(pk) <> 'weekly' then raise exception 'NOT_WEEKLY'; end if;

  v_from := v_today;
  v_to := least(pk.must_start_by, v_today + 27);
  -- รอแพ็กเดิมที่ประเภทซ้อนกันให้หมดก่อน (ข้อ 135)
  loop
    v_block := public.package_blocked_by(pk.id, v_from);
    exit when v_block is null;
    v_last := public._package_last_day(v_block);
    i := i + 1;
    if v_last is null or i > 5 then v_queued := true; exit; end if;
    v_from := greatest(v_from, v_last + 1);
  end loop;
  if v_from > v_to then v_queued := true; end if;

  select birth_date into v_birth from public.students where id = pk.student_id;
  v_age := public._age_on(v_birth, v_from);

  return jsonb_build_object(
    'mode', 'weekly', 'days_to_pick', pk.weekly_limit, 'queued', v_queued, 'age', v_age,
    'first_from', case when v_queued then null else v_from end,
    'first_to', case when v_queued then null else v_to end,
    'schedules', coalesce((
      select jsonb_agg(jsonb_build_object('id', cs.id, 'weekday', cs.weekday, 'starts_at', cs.starts_at, 'ends_at', cs.ends_at,
                                          'class_type', cs.class_type, 'age_min', cs.age_min, 'age_max', cs.age_max,
                                          'capacity', cs.capacity, 'age_fits', x.fits, 'was_regular', x.was)
                       order by (cs.weekday + 6) % 7, cs.starts_at)
        from public.class_schedules cs
        cross join lateral (select public._age_fits(v_age, cs.age_min, cs.age_max) as fits,
                                   public._was_regular(pk.student_id, cs.id, pk.id) as was) x
       where cs.branch_id = pk.branch_id and cs.is_active and cs.class_type = any (pk.class_types)
         and (v_staff or x.fits or x.was)), '[]'::jsonb));
end $$;

-- วันที่จะจอง: เดินตามวันจากวันแรก เอาคลาสของตารางที่เลือกเรียงตามวันเวลา ข้ามวันหยุดและคลาสที่ยกเลิก
-- ไม่เกินเพดานต่อสัปดาห์ (นับรวมที่จองไว้แล้วและไม่ถูกยกเลิก) จนครบจำนวนหรือหมดช่วงของแพ็ก
create function public._regular_plan(p_package uuid, p_schedules uuid[], p_from date, p_count int, p_first_kept date,
                                     p_replace_from date)
returns table (class_date date, schedule_id uuid, starts_at time, ends_at time, session_id uuid, booked_count int, capacity int)
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_last date;
  v_weeks jsonb := '{}'::jsonb;
  w text;
  n int := 0;
  c record;
begin
  select * into pk from public.student_packages where id = p_package;
  if p_count <= 0 then return; end if;
  -- จำนวนที่จองไว้แล้วในแต่ละสัปดาห์ (ที่ยังอยู่หลังเปลี่ยน)
  select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb) into v_weeks from (
    select to_char(date_trunc('week', cs.class_date::timestamp), 'YYYY-MM-DD') as k, count(*) as cnt
      from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
     where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup
       and (p_replace_from is null or b.status <> 'booked' or cs.class_date < p_replace_from)
     group by 1) q;

  v_last := coalesce(pk.expires_on, p_first_kept + pk.duration_days - 1);
  for c in
    select d::date as dd, cs.id as sid, cs.starts_at as st, cs.ends_at as en, cs.capacity as cap, se.id as sess, se.cancelled as canc,
           (select count(*) from public.bookings b where b.class_session_id = se.id and b.status <> 'cancelled')::int as cnt,
           -- ข้ามวันที่จองคลาสนี้ไว้แล้ว หรือแพ็กนี้มีคลาสวันนั้นแล้ว (วันละ 1 คลาส) ไม่นับที่กำลังจะถูกย้าย
           exists (select 1 from public.bookings b join public.class_sessions s2 on s2.id = b.class_session_id
                    where b.student_id = pk.student_id and b.status <> 'cancelled'
                      and (s2.id = se.id or (b.student_package_id = pk.id and s2.class_date = d::date))
                      and not (b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
                               and p_replace_from is not null and s2.class_date >= p_replace_from)) as busy
      from generate_series(greatest(p_from, v_today), coalesce(v_last, p_from + pk.duration_days + 6), interval '1 day') d
      join public.class_schedules cs on cs.id = any (p_schedules) and cs.weekday = extract(dow from d)
      left join public.class_sessions se on se.branch_id = cs.branch_id and se.class_date = d::date and se.starts_at = cs.starts_at
     where not exists (select 1 from public.holidays h where h.holiday_date = d::date
                         and (h.branch_id is null or h.branch_id = cs.branch_id))
     order by d, cs.starts_at
  loop
    if c.canc then continue; end if;
    if c.busy then continue; end if;
    -- ช่วงของแพ็กที่ยังไม่เริ่ม: นับจากวันแรกที่จองจริง
    if v_last is null then v_last := c.dd + pk.duration_days - 1; end if;
    exit when c.dd > v_last;
    w := to_char(date_trunc('week', c.dd::timestamp), 'YYYY-MM-DD');
    if coalesce((v_weeks ->> w)::int, 0) >= pk.weekly_limit then continue; end if;
    v_weeks := v_weeks || jsonb_build_object(w, coalesce((v_weeks ->> w)::int, 0) + 1);
    class_date := c.dd; schedule_id := c.sid; starts_at := c.st; ends_at := c.en; session_id := c.sess;
    booked_count := coalesce(c.cnt, 0); capacity := c.cap;
    return next;
    n := n + 1;
    exit when n >= p_count;
  end loop;
end $$;

create function public._check_regular_schedules(pk public.student_packages, p_schedules uuid[], p_parent boolean, p_age int) returns void
language plpgsql stable security definer set search_path = public as $$
declare s record;
begin
  if coalesce(cardinality(p_schedules), 0) <> pk.weekly_limit
     or cardinality(p_schedules) <> (select count(distinct x) from unnest(p_schedules) x) then
    raise exception 'WRONG_DAY_COUNT';
  end if;
  if (select count(distinct cs.weekday) from public.class_schedules cs where cs.id = any (p_schedules)) < cardinality(p_schedules)
     and (select count(*) from public.class_schedules cs where cs.id = any (p_schedules)) = cardinality(p_schedules) then
    raise exception 'SAME_WEEKDAY';
  end if;
  for s in select u.id as want, cs.* from unnest(p_schedules) u(id) left join public.class_schedules cs on cs.id = u.id loop
    if s.id is null or not s.is_active or s.branch_id <> pk.branch_id then raise exception 'SCHEDULE_UNAVAILABLE'; end if;
    if not (s.class_type = any (pk.class_types)) then raise exception 'CLASS_TYPE_MISMATCH'; end if;
    if p_parent and not public._age_fits(p_age, s.age_min, s.age_max) and not public._was_regular(pk.student_id, s.id, pk.id) then
      raise exception 'AGE_MISMATCH';
    end if;
  end loop;
end $$;

-- จองตามแผนจริง: สร้างคลาสที่ยังไม่มี แล้วจองผ่านกฎเดียวกับครู
create function public._book_plan(p_package uuid, p_plan jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[] := '{}';
  r jsonb;
  v_id uuid;
begin
  for r in select * from jsonb_array_elements(p_plan) loop
    v_id := (r ->> 'session_id')::uuid;
    if v_id is null then
      perform public._ensure_sessions((r ->> 'schedule_id')::uuid, (r ->> 'date')::date, (r ->> 'date')::date);
      select se.id into v_id from public.class_sessions se join public.class_schedules cs on cs.branch_id = se.branch_id
       where cs.id = (r ->> 'schedule_id')::uuid and se.class_date = (r ->> 'date')::date and se.starts_at = cs.starts_at;
    end if;
    v_ids := v_ids || v_id;
  end loop;
  return (public._book_sessions(p_package, v_ids) ->> 'booked')::int;
end $$;

create function public.choose_regular_classes(p_package uuid, p_schedules uuid[], p_first date, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_staff boolean;
  v_parent boolean;
  v_opts jsonb;
  v_birth date;
  v_left int;
  v_plan jsonb;
  v_count int;
  v_last date;
  v_booked int := 0;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null then raise exception 'FORBIDDEN'; end if;
  v_staff := public.is_staff() and public.has_branch(pk.branch_id);
  v_parent := not v_staff and public.owns_student(pk.student_id);
  if not (v_staff or v_parent) then raise exception 'FORBIDDEN'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < public.bkk_today())
     or (pk.starts_on is null and pk.must_start_by < public.bkk_today()) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if public._package_mode(pk) <> 'weekly' then raise exception 'NOT_WEEKLY'; end if;
  if pk.regular_schedules is not null
     or exists (select 1 from public.bookings where student_package_id = pk.id and status <> 'cancelled') then
    raise exception 'ALREADY_CHOSEN';
  end if;

  v_opts := public.regular_class_options(pk.id);
  select birth_date into v_birth from public.students where id = pk.student_id;
  perform public._check_regular_schedules(pk, p_schedules, v_parent,
                                          public._age_on(v_birth, coalesce(p_first, public.bkk_today())));
  if p_first is null or (v_opts ->> 'queued')::boolean
     or p_first < (v_opts ->> 'first_from')::date or p_first > (v_opts ->> 'first_to')::date
     or not exists (select 1 from public.class_schedules cs where cs.id = any (p_schedules) and cs.weekday = extract(dow from p_first)) then
    raise exception 'FIRST_DATE';
  end if;

  v_left := pk.sessions_total + pk.bonus_sessions - pk.sessions_used;
  select coalesce(jsonb_agg(jsonb_build_object('date', p.class_date, 'schedule_id', p.schedule_id, 'starts_at', p.starts_at,
                                               'ends_at', p.ends_at, 'session_id', p.session_id, 'booked_count', p.booked_count,
                                               'capacity', p.capacity) order by p.class_date, p.starts_at), '[]'::jsonb),
         count(*), min(p.class_date)
    into v_plan, v_count, v_last
    from public._regular_plan(pk.id, p_schedules, p_first, v_left, null, null) p;
  v_last := v_last + pk.duration_days - 1;   -- วันสุดท้ายของแพ็ก นับจากวันเรียนแรก
  if exists (select 1 from jsonb_array_elements(v_plan) e where public.package_blocked_by(pk.id, (e ->> 'date')::date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  if p_commit and v_count > 0 then
    v_booked := public._book_plan(pk.id, v_plan);
    update public.student_packages set regular_schedules = p_schedules, regular_set_by = auth.uid(), regular_set_at = now()
     where id = pk.id;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (pk.branch_id, auth.uid(), 'choose_regular', 'student_packages', pk.id,
              jsonb_build_object('schedules', to_jsonb(p_schedules), 'first', p_first, 'booked', v_booked));
  end if;
  return jsonb_build_object('dates', v_plan, 'last_day', v_last, 'short_by', v_left - v_count, 'booked', v_booked);
end $$;

create function public.change_regular_classes(p_package uuid, p_schedules uuid[], p_from date, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_first_kept date;
  v_last date;
  v_cancel int;
  v_left int;
  v_plan jsonb;
  v_count int;
  v_first_new date;
  v_booked int := 0;
begin
  select * into pk from public.student_packages where id = p_package for update;
  if pk.id is null or not (public.is_staff() and public.has_branch(pk.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  if public._package_mode(pk) <> 'weekly' then raise exception 'NOT_WEEKLY'; end if;
  perform public._check_regular_schedules(pk, p_schedules, false, 0);

  -- วันแรกของแพ็กจากคลาสที่ไม่ถูกย้าย (มาเรียนแล้ว · ก่อนวันเปลี่ยน · ชดเชย)
  select coalesce(pk.starts_on, min(cs.class_date)) into v_first_kept
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
   where b.student_package_id = pk.id and b.status in ('booked', 'attended')
     and (b.status = 'attended' or b.is_makeup or cs.class_date < p_from);
  v_last := coalesce(pk.expires_on, v_first_kept + pk.duration_days - 1, pk.must_start_by + pk.duration_days - 1);
  if p_from is null or p_from < v_today or p_from > v_last then raise exception 'FROM_DATE'; end if;

  select count(*) into v_cancel
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
   where b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup and cs.class_date >= p_from;
  v_left := pk.sessions_total + pk.bonus_sessions - pk.sessions_used
            - (select count(*) from public.bookings where student_package_id = pk.id and status = 'booked') + v_cancel;

  select coalesce(jsonb_agg(jsonb_build_object('date', p.class_date, 'schedule_id', p.schedule_id, 'starts_at', p.starts_at,
                                               'ends_at', p.ends_at, 'session_id', p.session_id, 'booked_count', p.booked_count,
                                               'capacity', p.capacity) order by p.class_date, p.starts_at), '[]'::jsonb),
         count(*), min(p.class_date)
    into v_plan, v_count, v_first_new
    from public._regular_plan(pk.id, p_schedules, p_from, v_left, v_first_kept, p_from) p;
  if exists (select 1 from jsonb_array_elements(v_plan) e where public.package_blocked_by(pk.id, (e ->> 'date')::date) is not null) then
    raise exception 'PACKAGE_QUEUED';
  end if;

  if p_commit then
    update public.bookings b set status = 'cancelled'
      from public.class_sessions cs
     where cs.id = b.class_session_id and b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
       and cs.class_date >= p_from;
    if v_count > 0 then v_booked := public._book_plan(pk.id, v_plan); end if;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (pk.branch_id, auth.uid(), 'change_regular', 'student_packages', pk.id,
              jsonb_build_object('old', to_jsonb(pk.regular_schedules), 'new', to_jsonb(p_schedules), 'from', p_from,
                                 'cancelled', v_cancel, 'booked', v_booked));
    update public.student_packages set regular_schedules = p_schedules, regular_set_by = auth.uid(), regular_set_at = now()
     where id = pk.id;
  end if;
  return jsonb_build_object('cancelled', v_cancel, 'dates', v_plan,
                            'last_day', coalesce(pk.expires_on, least(v_first_kept, v_first_new) + pk.duration_days - 1),
                            'short_by', v_left - v_count, 'booked', v_booked);
end $$;

-- ============================================================
-- 6. จองทีละคลาส: บุฟเฟต์และวิ่งเช้า (ข้อ 88, 141)
-- ============================================================
create function public.bookable_sessions(p_package uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_today date := public.bkk_today();
  v_first date;
  v_last date;
  v_birth date;
  v_booked int;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null or not (public.owns_student(pk.student_id) or (public.is_staff() and public.has_branch(pk.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if public._package_mode(pk) <> 'single' then raise exception 'NOT_SINGLE'; end if;
  if pk.status <> 'active' or (pk.expires_on is not null and pk.expires_on < v_today)
     or (pk.starts_on is null and pk.must_start_by < v_today) then
    raise exception 'PACKAGE_EXPIRED';
  end if;
  v_first := public._package_first_day(pk.id);
  v_last := coalesce(pk.expires_on, v_first + pk.duration_days - 1, pk.must_start_by + pk.duration_days - 1);
  select birth_date into v_birth from public.students where id = pk.student_id;
  select count(*) into v_booked from public.bookings where student_package_id = pk.id and status = 'booked';

  return jsonb_build_object(
    'left', case when pk.sessions_total is null then null
                 else pk.sessions_total + pk.bonus_sessions - pk.sessions_used - v_booked end,
    'booked', v_booked,
    'last_day', case when v_first is null and pk.expires_on is null then null else v_last end,
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'class_date', s.class_date, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
                                          'class_type', s.class_type, 'age_min', s.age_min, 'age_max', s.age_max,
                                          'mine', s.mine, 'full', s.cap is not null and s.cnt >= s.cap)
                       order by s.class_date, s.starts_at)
        from (select cs.*, cs.capacity as cap,
                     (select count(*) from public.bookings b where b.class_session_id = cs.id and b.status <> 'cancelled') as cnt,
                     exists (select 1 from public.bookings b where b.class_session_id = cs.id and b.student_package_id = pk.id
                               and b.status <> 'cancelled') as mine
                from public.class_sessions cs
               where cs.branch_id = pk.branch_id and not cs.cancelled and cs.class_type = any (pk.class_types)
                 and cs.class_date between v_today and least(v_last, v_today + 27)
                 and public._age_fits(public._age_on(v_birth, coalesce(v_first, cs.class_date)), cs.age_min, cs.age_max)) s),
      '[]'::jsonb));
end $$;

create function public.portal_book_session(p_package uuid, p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  s public.class_sessions%rowtype;
  v_birth date;
begin
  select * into pk from public.student_packages where id = p_package;
  if pk.id is null or not public.owns_student(pk.student_id) then raise exception 'FORBIDDEN'; end if;
  if public._package_mode(pk) <> 'single' then raise exception 'NOT_SINGLE'; end if;
  select * into s from public.class_sessions where id = p_session;
  if s.id is null or s.branch_id <> pk.branch_id or s.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
  select birth_date into v_birth from public.students where id = pk.student_id;
  if not public._age_fits(public._age_on(v_birth, coalesce(public._package_first_day(pk.id), s.class_date)), s.age_min, s.age_max) then
    raise exception 'AGE_MISMATCH';
  end if;
  return public._book_sessions(pk.id, array[p_session]);
end $$;

-- ============================================================
-- 7. ประกาศถึงผู้ปกครอง (S-012, #96)
-- ============================================================
create function public.post_notice(p_branch uuid, p_body text, p_show_until date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if not (public.is_admin() or (public.my_role() = 'branch_manager' and p_branch is not null and public.has_branch(p_branch))) then
    raise exception 'FORBIDDEN';
  end if;
  if v_body = '' then raise exception 'BODY_REQUIRED'; end if;
  if char_length(v_body) > 200 then raise exception 'BODY_TOO_LONG'; end if;
  if p_show_until is null or p_show_until < public.bkk_today() or p_show_until > public.bkk_today() + 90 then
    raise exception 'BAD_DATE';
  end if;
  insert into public.notices (branch_id, body, show_until, created_by) values (p_branch, v_body, p_show_until, auth.uid())
  returning id into v_id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'post_notice', 'notices', v_id, jsonb_build_object('show_until', p_show_until));
  return jsonb_build_object('id', v_id);
end $$;

create function public.take_down_notice(p_notice uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n public.notices%rowtype;
begin
  select * into n from public.notices where id = p_notice for update;
  if n.id is null or not (public.is_admin()
                          or (public.my_role() = 'branch_manager' and n.branch_id is not null and public.has_branch(n.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if n.taken_down_at is not null then raise exception 'ALREADY_DOWN'; end if;
  update public.notices set taken_down_by = auth.uid(), taken_down_at = now() where id = n.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (n.branch_id, auth.uid(), 'take_down_notice', 'notices', n.id, null);
  return '{}'::jsonb;
end $$;

-- รายการประกาศของเจ้าหน้าที่ พร้อมชื่อคนลงและคนเอาลง (ชื่อแอดมินอ่านจาก profiles ตรง ๆ ไม่ได้)
create function public.list_notices() returns table (
  id uuid, branch_id uuid, branch_name text, body text, show_until date, created_at timestamptz, created_by_name text,
  taken_down_at timestamptz, taken_down_by_name text, status text, can_take_down boolean)
language sql stable security definer set search_path = public as $$
  select n.id, n.branch_id, b.name, n.body, n.show_until, n.created_at, pc.full_name, n.taken_down_at, pt.full_name,
         case when n.taken_down_at is not null then 'down' when n.show_until < public.bkk_today() then 'ended' else 'live' end,
         n.taken_down_at is null and n.show_until >= public.bkk_today()
           and (public.is_admin() or (public.my_role() = 'branch_manager' and n.branch_id is not null and public.has_branch(n.branch_id)))
    from public.notices n
    left join public.branches b on b.id = n.branch_id
    left join public.profiles pc on pc.id = n.created_by
    left join public.profiles pt on pt.id = n.taken_down_by
   where public.is_staff() and (n.branch_id is null or public.has_branch(n.branch_id))
   order by n.created_at desc
$$;

-- ============================================================
-- 8. รายชื่อติดตาม (S-013, #98): ไม่มาเรียน 14 วัน หรือแพ็กหมดแล้วไม่ต่อ 7 วัน (ข้อ 123, 143, 144)
-- ============================================================
create function public.follow_up_list(p_branch uuid default null) returns table (
  student_id uuid, name text, nickname text, branch_id uuid, branch_name text, reason text, since date, days int,
  last_attended date, contact_name text, contact_relation text, phone text, last_call jsonb)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_today date := public.bkk_today();
begin
  if not public.is_staff() or (p_branch is not null and not public.has_branch(p_branch)) then raise exception 'FORBIDDEN'; end if;
  return query
  with base as (
    select st.id, st.first_name || ' ' || st.last_name as nm, st.nickname as nick, st.branch_id as br, b.name as brn, st.phone as own_phone,
           (select max((a.scanned_at at time zone 'Asia/Bangkok')::date) from public.attendances a
             where a.student_id = st.id and a.voided_at is null and not a.is_trial) as last_att,
           (select max(a.scanned_at) from public.attendances a
             where a.student_id = st.id and a.voided_at is null and not a.is_trial) as last_att_at,
           -- ยอดยกมาจากระบบเดิม: วันจ่ายย้อนหลังตามวันหมดอายุ จึงนับจากวันที่นำเข้า
           (select min(case when p.carried_over then greatest(p.paid_on, (p.created_at at time zone 'Asia/Bangkok')::date) else p.paid_on end)
              from public.student_packages p
             where p.student_id = st.id and p.status = 'active'
               and not (p.expires_on is not null and p.expires_on < v_today)
               and not (p.starts_on is null and p.must_start_by < v_today)
               and (p.sessions_total is null or p.sessions_used < p.sessions_total + p.bonus_sessions)) as running_paid,
           (select max(case when p.sessions_total is not null and p.sessions_used >= p.sessions_total + p.bonus_sessions
                            then coalesce((select max((a.scanned_at at time zone 'Asia/Bangkok')::date) from public.attendances a
                                            where a.student_package_id = p.id and a.voided_at is null), p.expires_on, p.paid_on)
                            else coalesce(p.expires_on, p.must_start_by) end)
              from public.student_packages p where p.student_id = st.id) as ended,
           (select max(p.created_at) from public.student_packages p where p.student_id = st.id) as newest_pkg,
           exists (select 1 from public.orders o join public.order_items oi on oi.order_id = o.id
                    where oi.student_id = st.id and o.status = 'pending_review') as order_waiting
      from public.students st join public.branches b on b.id = st.branch_id
     where st.anonymized_at is null and public.has_branch(st.branch_id) and (p_branch is null or st.branch_id = p_branch)
  ), reasons as (
    select x.*, case when x.running_paid is not null then 'absent' else 'not_renewed' end as rsn,
           case when x.running_paid is not null then greatest(x.last_att, x.running_paid) else x.ended end as snc
      from base x
     where (x.running_paid is not null and greatest(x.last_att, x.running_paid) <= v_today - 14)
        or (x.running_paid is null and not x.order_waiting and x.ended is not null and x.ended <= v_today - 7)
  )
  select r.id, r.nm, r.nick, r.br, r.brn, r.rsn, r.snc, (v_today - r.snc)::int, r.last_att,
         g.full_name, g.relation, coalesce(g.phones[1], r.own_phone),
         (select jsonb_build_object('result', c.result, 'note', c.note, 'at', c.called_at, 'by_name', pr.full_name,
                                    'count', (select count(*) from public.follow_up_calls c2
                                               where c2.student_id = r.id and (c2.called_at at time zone 'Asia/Bangkok')::date >= r.snc))
            from public.follow_up_calls c left join public.profiles pr on pr.id = c.called_by
           where c.student_id = r.id and (c.called_at at time zone 'Asia/Bangkok')::date >= r.snc
           order by c.called_at desc limit 1)
    from reasons r
    left join lateral (select gd.full_name, gd.relation, gd.phones from public.guardians gd
                        where gd.student_id = r.id order by gd.sort_order, gd.id limit 1) g on true
   where not exists (select 1 from public.follow_up_calls q
                      where q.student_id = r.id and q.result = 'quit'
                        and q.called_at > coalesce(r.last_att_at, '-infinity'::timestamptz)
                        and q.called_at > coalesce(r.newest_pkg, '-infinity'::timestamptz))
   order by (v_today - r.snc) desc, r.nm;
end $$;

create function public.follow_up_count() returns int
language sql stable security definer set search_path = public as $$
  select case when public.is_staff() then (select count(*)::int from public.follow_up_list(null)) else 0 end
$$;

create function public.log_follow_up_call(p_student uuid, p_result public.follow_up_result, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_branch uuid;
  v_id uuid;
begin
  if p_student is null or not public.staff_sees_student(p_student) then raise exception 'FORBIDDEN'; end if;
  if p_result is null then raise exception 'BAD_RESULT'; end if;
  if char_length(v_note) > 300 then raise exception 'NOTE_TOO_LONG'; end if;
  select branch_id into v_branch from public.students where id = p_student;
  insert into public.follow_up_calls (student_id, branch_id, result, note, called_by)
    values (p_student, v_branch, p_result, v_note, auth.uid()) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

-- ============================================================
-- 9. บันทึกการบาดเจ็บ (S-014, #99)
-- ============================================================
-- อ่านและตรวจช่องของบันทึก · p_created_at = เวลาที่สร้าง (แก้ไข) หรือ null (บันทึกใหม่)
create function public._injury_fields(p jsonb, p_created_at timestamptz) returns public.injury_reports
language plpgsql stable set search_path = public as $$
declare r public.injury_reports;
begin
  r.what_happened := nullif(btrim(coalesce(p ->> 'what_happened', '')), '');
  r.care_given := nullif(btrim(coalesce(p ->> 'care_given', '')), '');
  r.helpers := nullif(btrim(coalesce(p ->> 'helpers', '')), '');
  r.occurred_at := nullif(p ->> 'occurred_at', '')::timestamptz;
  r.parent_informed_at := nullif(p ->> 'parent_informed_at', '')::timestamptz;
  if r.what_happened is null or r.care_given is null or r.occurred_at is null then raise exception 'FIELDS_REQUIRED'; end if;
  if char_length(r.what_happened) > 1000 or char_length(r.care_given) > 1000 or char_length(r.helpers) > 200 then
    raise exception 'TOO_LONG';
  end if;
  if r.occurred_at > now() + interval '5 minutes' or r.occurred_at < coalesce(p_created_at, now()) - interval '7 days'
     or r.parent_informed_at > now() + interval '5 minutes' or r.parent_informed_at < r.occurred_at then
    raise exception 'BAD_TIME';
  end if;
  return r;
exception when invalid_datetime_format or datetime_field_overflow then
  raise exception 'BAD_TIME';
end $$;

create function public.record_injury(p_student uuid, p_session uuid, p_fields jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.injury_reports;
  v_branch uuid;
  v_id uuid;
begin
  if p_student is null or not public.staff_sees_student(p_student) then raise exception 'FORBIDDEN'; end if;
  if p_session is not null then
    select branch_id into v_branch from public.class_sessions where id = p_session;
    if not exists (select 1 from public.bookings where student_id = p_student and class_session_id = p_session and status <> 'cancelled')
       and not exists (select 1 from public.attendances where student_id = p_student and class_session_id = p_session and voided_at is null) then
      raise exception 'NOT_IN_CLASS';
    end if;
  end if;
  f := public._injury_fields(p_fields, null);
  insert into public.injury_reports (student_id, branch_id, class_session_id, occurred_at, what_happened, care_given, helpers,
                                     parent_informed_at, created_by)
  values (p_student, coalesce(v_branch, (select branch_id from public.students where id = p_student)), p_session, f.occurred_at,
          f.what_happened, f.care_given, f.helpers, f.parent_informed_at, auth.uid())
  returning id into v_id;
  -- ไม่เก็บเนื้อหา (ข้อมูลสุขภาพ) ใน audit_logs
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (coalesce(v_branch, (select branch_id from public.students where id = p_student)), auth.uid(), 'record_injury',
            'injury_reports', v_id, jsonb_build_object('student_id', p_student));
  return jsonb_build_object('id', v_id);
end $$;

create function public.edit_injury(p_report uuid, p_fields jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.injury_reports%rowtype;
  f public.injury_reports;
begin
  select * into r from public.injury_reports where id = p_report for update;
  if r.id is null or not public.staff_sees_student(r.student_id)
     or not (r.created_by = auth.uid() or public.is_manager()) then
    raise exception 'FORBIDDEN';
  end if;
  f := public._injury_fields(p_fields, r.created_at);
  if f.occurred_at = r.occurred_at and f.what_happened = r.what_happened and f.care_given = r.care_given
     and f.helpers is not distinct from r.helpers and f.parent_informed_at is not distinct from r.parent_informed_at then
    raise exception 'NO_CHANGE';
  end if;
  insert into public.injury_report_edits (report_id, edited_by, before)
    values (r.id, auth.uid(), jsonb_build_object('occurred_at', r.occurred_at, 'what_happened', r.what_happened,
                                                 'care_given', r.care_given, 'helpers', r.helpers,
                                                 'parent_informed_at', r.parent_informed_at));
  update public.injury_reports set occurred_at = f.occurred_at, what_happened = f.what_happened, care_given = f.care_given,
         helpers = f.helpers, parent_informed_at = f.parent_informed_at, updated_by = auth.uid(), updated_at = now(),
         edit_count = edit_count + 1
   where id = r.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (r.branch_id, auth.uid(), 'edit_injury', 'injury_reports', r.id, jsonb_build_object('student_id', r.student_id));
  return '{}'::jsonb;
end $$;

-- บันทึกของเด็กคนหนึ่ง ใหม่สุดก่อน · ผู้ปกครองไม่เห็น id ของเจ้าหน้าที่และประวัติการแก้ · p_recent = 7 วันล่าสุด (การ์ดหน้าแรก)
create function public.student_injuries(p_student uuid, p_recent boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_staff boolean;
begin
  v_staff := public.staff_sees_student(p_student);
  if p_student is null or not (v_staff or public.owns_student(p_student)) then raise exception 'FORBIDDEN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'occurred_at', r.occurred_at, 'branch_name', b.name,
             'class_date', cs.class_date, 'class_starts_at', cs.starts_at, 'class_ends_at', cs.ends_at, 'class_type', cs.class_type,
             'what_happened', r.what_happened, 'care_given', r.care_given, 'helpers', r.helpers,
             'parent_informed_at', r.parent_informed_at, 'created_at', r.created_at, 'created_by_name', pc.full_name,
             'updated_at', r.updated_at, 'updated_by_name', pu.full_name, 'edit_count', r.edit_count)
           || case when v_staff then jsonb_build_object(
                'created_by', r.created_by,
                'can_edit', r.created_by = auth.uid() or public.is_manager(),
                'edits', coalesce((select jsonb_agg(jsonb_build_object('edited_at', e.edited_at, 'edited_by_name', pe.full_name,
                                                                         'before', e.before) order by e.edited_at)
                                     from public.injury_report_edits e left join public.profiles pe on pe.id = e.edited_by
                                    where e.report_id = r.id), '[]'::jsonb))
              else '{}'::jsonb end
           order by r.occurred_at desc)
      from public.injury_reports r
      join public.branches b on b.id = r.branch_id
      left join public.class_sessions cs on cs.id = r.class_session_id
      left join public.profiles pc on pc.id = r.created_by
      left join public.profiles pu on pu.id = r.updated_by
     where r.student_id = p_student and (not coalesce(p_recent, false) or r.occurred_at >= now() - interval '7 days')),
    '[]'::jsonb);
end $$;

-- ============================================================
-- 10. ผู้ปกครองแก้เบอร์โทรของตัวเอง (#107, ข้อ 130)
-- ============================================================
create function public.update_my_phones(p_phones text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phones text[];
  g record;
  n int := 0;
begin
  if public.my_role() is distinct from 'customer' then raise exception 'FORBIDDEN'; end if;
  select coalesce(array_agg(d order by o), '{}') into v_phones
    from (select regexp_replace(coalesce(x, ''), '\D', '', 'g') as d, o
            from unnest(coalesce(p_phones, '{}')) with ordinality u(x, o)) q
   where d <> '';
  if cardinality(v_phones) = 0 then raise exception 'PHONES_REQUIRED'; end if;
  if cardinality(v_phones) > 3 then raise exception 'TOO_MANY_PHONES'; end if;
  if exists (select 1 from unnest(v_phones) d where length(d) not between 9 and 10) then raise exception 'BAD_PHONE'; end if;
  if cardinality(v_phones) <> (select count(distinct d) from unnest(v_phones) d) then raise exception 'DUPLICATE_PHONE'; end if;
  if not exists (select 1 from public.guardians where account_id = auth.uid()) then raise exception 'NO_GUARDIAN'; end if;

  for g in select * from public.guardians where account_id = auth.uid() and phones is distinct from v_phones for update loop
    insert into public.guardian_phone_changes (guardian_id, student_id, before, after, changed_by)
      values (g.id, g.student_id, g.phones, v_phones, auth.uid());
    update public.guardians set phones = v_phones where id = g.id;
    n := n + 1;
  end loop;
  return jsonb_build_object('updated', n);
end $$;

-- ผู้ปกครองคนที่ 1 ของใบสมัครคือบัญชีที่ส่งใบสมัคร: ผูกแถวผู้ปกครองกับบัญชีนั้นตอนอนุมัติ ให้แก้เบอร์ของตัวเองได้
-- (เดิมผูกเฉพาะตอนสแกน QR ของนักเรียนเก่า) · approve_registration เพิ่มแถวผู้ปกครองก่อนเปลี่ยนสถานะใบสมัคร
create function public.registration_links_guardian() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.guardians g set account_id = new.account_id
   where g.student_id = new.student_id and g.sort_order = 1 and g.account_id is null
     and exists (select 1 from public.profiles p where p.id = new.account_id and p.role = 'customer')
     and not exists (select 1 from public.guardians o where o.student_id = new.student_id and o.account_id = new.account_id);
  return null;
end $$;
create trigger registration_links_guardian after update of status on public.registrations
  for each row when (new.status = 'approved' and old.status is distinct from 'approved'
                     and new.student_id is not null and new.account_id is not null)
  execute function public.registration_links_guardian();

-- ใบสมัครที่อนุมัติไปแล้ว: ผูกแบบเดียวกัน (ไม่แตะแถวที่ผูกกับบัญชีอื่นแล้ว)
update public.guardians g set account_id = r.account_id
  from public.registrations r
 where r.status = 'approved' and r.student_id = g.student_id and r.account_id is not null
   and g.sort_order = 1 and g.account_id is null
   and exists (select 1 from public.profiles p where p.id = r.account_id and p.role = 'customer')
   and exists (select 1 from public.student_accounts sa where sa.student_id = r.student_id and sa.account_id = r.account_id)
   and not exists (select 1 from public.guardians o where o.student_id = g.student_id and o.account_id = r.account_id);

-- ============================================================
-- 11. สิทธิ์
-- ============================================================
revoke execute on function public.registration_links_guardian() from public, anon, authenticated;
revoke execute on function
  public._package_mode(public.student_packages), public._package_first_day(uuid), public._package_last_day(uuid),
  public._age_on(date, date), public._age_fits(int, smallint, smallint), public._generate_sessions(uuid, date, date),
  public._ensure_sessions(uuid, date, date), public._book_sessions(uuid, uuid[]), public._was_regular(uuid, uuid, uuid),
  public._regular_plan(uuid, uuid[], date, int, date, date), public._check_regular_schedules(public.student_packages, uuid[], boolean, int),
  public._book_plan(uuid, jsonb), public._injury_fields(jsonb, timestamptz)
  from public, anon, authenticated;
revoke execute on function
  public.regular_class_options(uuid), public.choose_regular_classes(uuid, uuid[], date, boolean),
  public.change_regular_classes(uuid, uuid[], date, boolean), public.bookable_sessions(uuid), public.portal_book_session(uuid, uuid),
  public.post_notice(uuid, text, date), public.take_down_notice(uuid), public.list_notices(), public.follow_up_list(uuid),
  public.follow_up_count(), public.log_follow_up_call(uuid, public.follow_up_result, text), public.record_injury(uuid, uuid, jsonb),
  public.edit_injury(uuid, jsonb), public.student_injuries(uuid, boolean), public.update_my_phones(text[])
  from public, anon;
grant execute on function
  public.regular_class_options(uuid), public.choose_regular_classes(uuid, uuid[], date, boolean),
  public.change_regular_classes(uuid, uuid[], date, boolean), public.bookable_sessions(uuid), public.portal_book_session(uuid, uuid),
  public.post_notice(uuid, text, date), public.take_down_notice(uuid), public.list_notices(), public.follow_up_list(uuid),
  public.follow_up_count(), public.log_follow_up_call(uuid, public.follow_up_result, text), public.record_injury(uuid, uuid, jsonb),
  public.edit_injury(uuid, jsonb), public.student_injuries(uuid, boolean), public.update_my_phones(text[])
  to authenticated;
