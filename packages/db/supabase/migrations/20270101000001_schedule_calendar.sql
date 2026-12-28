-- #133 ตารางเรียนแบบปฏิทิน: สร้างคลาสล่วงหน้า 3 เดือน แก้เฉพาะวัน และแจ้งเตือนผู้ปกครอง
-- สัญญางาน docs/schedule-calendar/contracts.md · ทดสอบใน tests/schedule_calendar_test.sql

-- ============================================================
-- 1. คอลัมน์ใหม่และตารางแจ้งเตือนรายบัญชี
-- ============================================================
alter table public.class_sessions
  add column is_override boolean not null default false,
  add column cancel_reason text check (cancel_reason in ('schedule_off', 'holiday'));

create table public.class_notices (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  registration_id uuid references public.registrations(id) on delete cascade,
  kind text not null check (kind in ('class_changed', 'class_restored', 'holiday', 'holiday_removed')),
  class_date date not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create index on public.class_notices (account_id, class_date);
alter table public.class_notices enable row level security;
-- อ่านได้เฉพาะของตัวเอง · เขียนได้ผ่านฟังก์ชันเท่านั้น
create policy class_notices_own on public.class_notices for select to authenticated using (account_id = auth.uid());

-- ============================================================
-- 2. สร้างคลาสล่วงหน้า 3 เดือน
--    วันที่คาบประจำมีคลาสแล้ว (แม้ย้ายเวลา) ไม่สร้างซ้ำ · ช่องของคาบที่ปิดไปแล้ว คาบใหม่ใช้ต่อได้
-- ============================================================
create function public._horizon(p_today date) returns date
language sql immutable set search_path = public as $$ select (p_today + interval '3 months')::date $$;

create function public._make_sessions(p_branch uuid, p_schedule uuid, p_from date, p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.class_sessions as t (branch_id, schedule_id, class_date, starts_at, ends_at, capacity, class_type, age_min, age_max)
  select cs.branch_id, cs.id, d::date, cs.starts_at, cs.ends_at, cs.capacity, cs.class_type, cs.age_min, cs.age_max
    from public.class_schedules cs
    cross join generate_series(p_from, p_to, interval '1 day') d
   where (cs.branch_id = p_branch or p_branch is null) and (cs.id = p_schedule or p_schedule is null) and cs.is_active
     and extract(dow from d) = cs.weekday
     and not exists (select 1 from public.holidays h where h.holiday_date = d::date
                       and (h.branch_id is null or h.branch_id = cs.branch_id))
     and not exists (select 1 from public.class_sessions x where x.schedule_id = cs.id and x.class_date = d::date)
  on conflict (branch_id, class_date, starts_at) do update
     set schedule_id = excluded.schedule_id, ends_at = excluded.ends_at, capacity = excluded.capacity,
         class_type = excluded.class_type, age_min = excluded.age_min, age_max = excluded.age_max,
         cancelled = false, cancel_reason = null, is_override = false
   where t.cancel_reason = 'schedule_off'
     and not exists (select 1 from public.bookings b where b.class_session_id = t.id);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public._generate_sessions(p_branch uuid, p_from date, p_to date) returns int
language sql security definer set search_path = public as $$
  select public._make_sessions(p_branch, null, p_from, p_to)
$$;

create or replace function public._ensure_sessions(p_schedule uuid, p_from date, p_to date) returns int
language sql security definer set search_path = public as $$
  select public._make_sessions(null, p_schedule, p_from, p_to)
$$;

create or replace function public.nightly_job(p_today date default (now() at time zone 'Asia/Bangkok')::date) returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  -- จองแล้วไม่มา = ขาด
  update public.bookings bk set status = 'absent'
    from public.class_sessions s
   where s.id = bk.class_session_id and bk.status = 'booked' and s.class_date < p_today;

  -- สิทธิ์ชดเชยที่หมดเขตแล้วยังไม่ใช้ = เสียครั้ง
  update public.bookings bk set forfeited = true
    from public.makeup_rights r
   where r.booking_id = bk.id and r.revoked_at is null and r.makeup_booking_id is null and not bk.forfeited
     and public._booking_deadline(r) < p_today;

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

  -- #133: คลาส 3 เดือนข้างหน้าของทุกสาขา
  for b in select id from public.branches loop
    perform public._generate_sessions(b.id, p_today, public._horizon(p_today));
  end loop;

  -- S-010: บอก app_health ว่างานทุกคืนทำงานแล้ว และล้างข้อผิดพลาดเก่า
  delete from public.app_errors where created_at < now() - interval '30 days';
  insert into public.job_runs (job, ran_at) values ('nightly', now()) on conflict (job) do update set ran_at = excluded.ran_at;
end $$;

-- ============================================================
-- 3. คาบประจำ: เพิ่ม ปิด เปิด (สร้างคลาสทันที)
-- ============================================================
create function public.add_class_schedule(p_branch uuid, p_weekday int, p_starts time, p_ends time, p_class_type public.class_type,
                                          p_age_min int, p_age_max int, p_capacity int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_weekday not between 0 and 6 or p_ends <= p_starts or p_age_min > p_age_max then raise exception 'BAD_INPUT'; end if;
  insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity, class_type, age_min, age_max)
    values (p_branch, p_weekday, p_starts, p_ends, p_capacity, p_class_type, p_age_min, p_age_max)
    returning id into v_id;
  n := public._make_sessions(p_branch, v_id, public.bkk_today(), public._horizon(public.bkk_today()));
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'add_class_schedule', 'class_schedules', v_id,
            jsonb_build_object('weekday', p_weekday, 'starts_at', p_starts, 'created', n));
  return jsonb_build_object('id', v_id, 'created', n);
end $$;

create function public.set_class_schedule_active(p_schedule uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.class_schedules%rowtype;
  v_today date := public.bkk_today();
  v_now timestamp := now() at time zone 'Asia/Bangkok';
  n int := 0;
  v_kept int := 0;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into s from public.class_schedules where id = p_schedule for update;
  if s.id is null then raise exception 'SCHEDULE_UNAVAILABLE'; end if;
  update public.class_schedules set is_active = p_active where id = s.id;

  if p_active then
    update public.class_sessions cs set cancelled = false, cancel_reason = null
     where cs.schedule_id = s.id and cs.cancel_reason = 'schedule_off' and cs.class_date >= v_today
       and not exists (select 1 from public.holidays h where h.holiday_date = cs.class_date
                         and (h.branch_id is null or h.branch_id = cs.branch_id));
    get diagnostics n = row_count;
    n := n + public._make_sessions(s.branch_id, s.id, v_today, public._horizon(v_today));
  else
    update public.class_sessions cs set cancelled = true, cancel_reason = 'schedule_off'
     where cs.schedule_id = s.id and not cs.cancelled and cs.class_date + cs.starts_at > v_now
       and not exists (select 1 from public.bookings b where b.class_session_id = cs.id and b.status <> 'cancelled')
       and not exists (select 1 from public.registrations r where r.trial_session_id = cs.id and r.status = 'trial_booked');
    select count(*) into v_kept from public.class_sessions cs
     where cs.schedule_id = s.id and not cs.cancelled and cs.class_date + cs.starts_at > v_now;
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (s.branch_id, auth.uid(), 'set_class_schedule', 'class_schedules', s.id,
            jsonb_build_object('active', p_active, 'weekday', s.weekday, 'starts_at', s.starts_at, 'kept', v_kept));
  return jsonb_build_object('created', n, 'kept', v_kept);
end $$;

-- ============================================================
-- 4. แก้เฉพาะวัน และกลับเป็นรายสัปดาห์
-- ============================================================
-- การแก้ทุกสัปดาห์ไม่ทับวันที่แก้เฉพาะ
create or replace function public.schedule_kind_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.class_sessions set class_type = new.class_type, age_min = new.age_min, age_max = new.age_max, capacity = new.capacity
   where schedule_id = new.id and class_date >= public.bkk_today() and not is_override;
  return null;
end $$;

-- แก้เฉพาะวันเปลี่ยนประเภทได้แม้การจองใช้แพ็กคนละประเภท (เจ้าของสั่ง 2026-12-28) · การแก้ทุกสัปดาห์ยังกันเหมือนเดิม
drop trigger session_kind_guard on public.class_sessions;
create trigger session_kind_guard before update of class_type on public.class_sessions
  for each row when (old.class_type is distinct from new.class_type and not old.is_override and not new.is_override)
  execute function public.session_kind_guard();

create function public._class_snapshot(s public.class_sessions) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object('starts_at', to_char(s.starts_at, 'HH24:MI'), 'ends_at', to_char(s.ends_at, 'HH24:MI'),
                            'class_type', s.class_type, 'age_min', s.age_min, 'age_max', s.age_max)
$$;

-- แจ้งผู้ปกครองของเด็กที่จองไว้และคนที่นัดทดลอง · คืนจำนวนที่แจ้ง และชื่อเด็กที่ไม่มีบัญชีผู้ปกครอง
create function public._notify_class(p_session uuid, p_kind text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.class_sessions%rowtype;
  n int;
  t int;
  v_missing jsonb;
begin
  select * into s from public.class_sessions where id = p_session;
  insert into public.class_notices (account_id, student_id, kind, class_date, data)
  select sa.account_id, b.student_id, p_kind, s.class_date, p_data
    from public.bookings b join public.student_accounts sa on sa.student_id = b.student_id
   where b.class_session_id = s.id and b.status = 'booked';
  get diagnostics n = row_count;
  insert into public.class_notices (account_id, registration_id, kind, class_date, data)
  select r.account_id, r.id, p_kind, s.class_date, p_data
    from public.registrations r
   where r.trial_session_id = s.id and r.status = 'trial_booked' and r.account_id is not null;
  get diagnostics t = row_count;
  select coalesce(jsonb_agg(st.first_name || ' ' || st.last_name order by st.first_name), '[]'::jsonb) into v_missing
    from public.bookings b join public.students st on st.id = b.student_id
   where b.class_session_id = s.id and b.status = 'booked'
     and not exists (select 1 from public.student_accounts sa where sa.student_id = st.id);
  return jsonb_build_object('notified', n + t, 'no_account', v_missing);
end $$;

-- เขียนค่าใหม่ลงคลาสหนึ่งวัน (ใช้ร่วมกันทั้งแก้และย้อนกลับ) · แถวเดิม การจองและครูจึงไม่หาย
create function public._set_session(p_session uuid, p_starts time, p_ends time, p_class_type public.class_type,
                                    p_age_min int, p_age_max int, p_capacity int, p_override boolean, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  old public.class_sessions%rowtype;
  new public.class_sessions%rowtype;
  v_result jsonb := jsonb_build_object('notified', 0, 'no_account', '[]'::jsonb);
begin
  select * into old from public.class_sessions where id = p_session for update;
  if old.id is null or old.cancelled then raise exception 'SESSION_UNAVAILABLE'; end if;
  if old.class_date + old.starts_at <= now() at time zone 'Asia/Bangkok' then raise exception 'PAST_CLASS'; end if;
  if p_ends <= p_starts or p_age_min > p_age_max or p_capacity <= 0 then raise exception 'BAD_INPUT'; end if;
  if exists (select 1 from public.class_sessions x where x.branch_id = old.branch_id and x.class_date = old.class_date
              and x.starts_at = p_starts and x.id <> old.id) then
    raise exception 'TIME_TAKEN';
  end if;
  update public.class_sessions
     set starts_at = p_starts, ends_at = p_ends, class_type = p_class_type, age_min = p_age_min, age_max = p_age_max,
         capacity = p_capacity, is_override = p_override
   where id = old.id
   returning * into new;
  update public.registrations set trial_at = (new.class_date + new.starts_at) at time zone 'Asia/Bangkok'
   where trial_session_id = new.id and status = 'trial_booked';
  -- จำนวนรับไม่เกี่ยวกับคนที่จองแล้ว จึงไม่แจ้ง
  if public._class_snapshot(old) is distinct from public._class_snapshot(new) then
    v_result := public._notify_class(new.id, p_kind,
      jsonb_build_object('from', public._class_snapshot(old), 'to', public._class_snapshot(new)));
  end if;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (old.branch_id, auth.uid(), case when p_kind = 'class_restored' then 'revert_class_session' else 'override_class_session' end,
            'class_sessions', old.id,
            jsonb_build_object('class_date', old.class_date, 'from', public._class_snapshot(old), 'to', public._class_snapshot(new),
                               'notified', v_result -> 'notified'));
  return v_result;
end $$;

create function public.override_class_session(p_session uuid, p_starts time, p_ends time, p_class_type public.class_type,
                                              p_age_min int, p_age_max int, p_capacity int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.class_schedules%rowtype; v_override boolean;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select cs.* into w from public.class_sessions s join public.class_schedules cs on cs.id = s.schedule_id where s.id = p_session;
  -- ค่าเท่ารายสัปดาห์ = ไม่นับว่าแก้เฉพาะวัน
  v_override := w.id is null or (w.starts_at, w.ends_at, w.class_type, w.age_min::int, w.age_max::int, w.capacity)
                is distinct from (p_starts, p_ends, p_class_type, p_age_min, p_age_max, p_capacity);
  return public._set_session(p_session, p_starts, p_ends, p_class_type, p_age_min, p_age_max, p_capacity, v_override,
                             'class_changed');
end $$;

create function public.revert_class_session(p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.class_schedules%rowtype;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select cs.* into w from public.class_sessions s join public.class_schedules cs on cs.id = s.schedule_id
   where s.id = p_session and s.is_override;
  if w.id is null then raise exception 'NOT_OVERRIDDEN'; end if;
  return public._set_session(p_session, w.starts_at, w.ends_at, w.class_type, w.age_min, w.age_max, w.capacity, false,
                             'class_restored');
end $$;

-- ============================================================
-- 5. คาบประจำของผู้ปกครอง: จับคู่คลาสด้วยคาบและวัน ไม่ใช่เวลาเริ่ม (คลาสอาจย้ายเวลาแล้ว)
-- ============================================================
create function public._session_of(p_schedule uuid, p_date date) returns uuid
language sql stable security definer set search_path = public as $$
  select x.id from public.class_schedules cs
    join public.class_sessions x on x.branch_id = cs.branch_id and x.class_date = p_date
     and (x.schedule_id = cs.id or x.starts_at = cs.starts_at)
   where cs.id = p_schedule
   order by (x.schedule_id = cs.id) desc nulls last
   limit 1
$$;

create or replace function public._regular_plan(p_package uuid, p_schedules uuid[], p_from date, p_count int, p_first_kept date,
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
    select d::date as dd, cs.id as sid, coalesce(se.starts_at, cs.starts_at) as st, coalesce(se.ends_at, cs.ends_at) as en,
           case when se.id is null then cs.capacity else se.capacity end as cap, se.id as sess, se.cancelled as canc,
           coalesce(se.is_override and not (se.class_type = any (pk.class_types)), false) as other_type,
           (select count(*) from public.bookings b where b.class_session_id = se.id and b.status <> 'cancelled')::int as cnt,
           -- ข้ามคลาสที่จองไว้แล้ว หรือนักเรียนมีคลาสอื่นที่เวลาทับในวันนั้น ไม่นับที่กำลังจะถูกย้าย
           exists (select 1 from public.bookings b join public.class_sessions s2 on s2.id = b.class_session_id
                    where b.student_id = pk.student_id and (b.status <> 'cancelled' or (b.left_at is not null and s2.id = se.id))
                      and (s2.id = se.id or (s2.class_date = d::date and not s2.cancelled and s2.starts_at < coalesce(se.ends_at, cs.ends_at)
                                        and coalesce(se.starts_at, cs.starts_at) < s2.ends_at))
                      and not (b.student_package_id = pk.id and b.status = 'booked' and not b.is_makeup
                               and p_replace_from is not null and s2.class_date >= p_replace_from)) as busy
      from generate_series(greatest(p_from, v_today), coalesce(v_last, p_from + pk.duration_days + 6), interval '1 day') d
      join public.class_schedules cs on cs.id = any (p_schedules) and cs.weekday = extract(dow from d)
      left join public.class_sessions se on se.id = public._session_of(cs.id, d::date)
     where not exists (select 1 from public.holidays h where h.holiday_date = d::date
                         and (h.branch_id is null or h.branch_id = cs.branch_id))
     order by d, coalesce(se.starts_at, cs.starts_at)
  loop
    if c.canc then continue; end if;
    if c.busy then continue; end if;
    if c.other_type then continue; end if;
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

create or replace function public._book_plan(p_package uuid, p_plan jsonb) returns int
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
      v_id := public._session_of((r ->> 'schedule_id')::uuid, (r ->> 'date')::date);
    end if;
    v_ids := v_ids || v_id;
  end loop;
  return (public._book_sessions(p_package, v_ids) ->> 'booked')::int;
end $$;

-- ============================================================
-- 6. สิทธิ์เรียกฟังก์ชัน และสร้างคลาส 3 เดือนครั้งแรก
-- ============================================================
revoke execute on function public._horizon(date), public._make_sessions(uuid, uuid, date, date), public._class_snapshot(public.class_sessions),
  public._notify_class(uuid, text, jsonb), public._session_of(uuid, date),
  public._set_session(uuid, time, time, public.class_type, int, int, int, boolean, text)
  from public, anon, authenticated;
revoke execute on function public.add_class_schedule(uuid, int, time, time, public.class_type, int, int, int),
  public.set_class_schedule_active(uuid, boolean), public.override_class_session(uuid, time, time, public.class_type, int, int, int),
  public.revert_class_session(uuid) from public, anon;
grant execute on function public.add_class_schedule(uuid, int, time, time, public.class_type, int, int, int),
  public.set_class_schedule_active(uuid, boolean), public.override_class_session(uuid, time, time, public.class_type, int, int, int),
  public.revert_class_session(uuid) to authenticated;

select public._generate_sessions(id, public.bkk_today(), public._horizon(public.bkk_today())) from public.branches;
