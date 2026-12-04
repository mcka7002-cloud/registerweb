-- MVP3a (Release 2): ประเภทคลาสและแพ็กเกจ · นักเรียนเก่า + QR ผู้ปกครอง · ย้ายสาขา · ผู้เรียนอายุ 20 ปีขึ้นไป
-- สัญญางาน docs/mvp3a/contracts.md · การ์ด #91 #92 #97 #110 · คำถาม Story 55–91, 126, 132–140 · ทดสอบใน tests/mvp3a_test.sql

-- ============================================================
-- 1. ประเภทคลาส ช่วงอายุ เพดานต่อสัปดาห์ ราคาปกติ
-- ============================================================
create type public.class_type as enum ('basic', 'athletes', 'poomsae', 'run');

alter table public.class_schedules
  add column class_type public.class_type not null default 'basic',
  add column age_min smallint check (age_min between 0 and 99),       -- null = ไม่จำกัด
  add column age_max smallint check (age_max between 0 and 99),
  add constraint class_schedules_ages check (age_min is null or age_max is null or age_min <= age_max);
alter table public.class_sessions
  add column class_type public.class_type not null default 'basic',
  add column age_min smallint check (age_min between 0 and 99),
  add column age_max smallint check (age_max between 0 and 99),
  add constraint class_sessions_ages check (age_min is null or age_max is null or age_min <= age_max);

alter table public.package_templates
  add column class_types public.class_type[] not null default '{basic}'
    check (cardinality(class_types) between 1 and 4 and array_position(class_types, null) is null),
  add column weekly_limit int check (weekly_limit > 0),               -- null = ไม่จำกัด · สัปดาห์ = จันทร์ถึงอาทิตย์
  add column list_price numeric(10,2),                                -- ราคาปกติ (ขีดฆ่า) ของแพ็กราคาโปร
  add constraint package_templates_list_price check (list_price > price);

-- แพ็กเกจที่ขายไปแล้ว = เบสิค ไม่มีเพดานต่อสัปดาห์ (ข้อ 134)
alter table public.student_packages
  add column class_types public.class_type[] not null default '{basic}',
  add column weekly_limit int,
  add column carried_over boolean not null default false,             -- ยอดยกมาจากระบบเดิม: ไม่มีบิล ไม่มีใบเสร็จ
  add column opening_expires_on date,                                 -- วันหมดอายุตอนยกมา (คืนค่านี้เมื่อยกเลิกเช็คชื่อครั้งแรก)
  drop column queue_after,                                            -- ไม่เคยมีใครเขียน: คิดสดใน package_blocked_by
  alter column created_at set default clock_timestamp();              -- ลำดับก่อนหลังของแพ็กเกจที่สร้างใน transaction เดียวกัน

alter table public.attendances add column counts_for_exam boolean not null default true;

-- นักเรียนเก่าที่ครูสร้างจากชื่อ + วันเกิด: ผู้ปกครองกรอกชื่ออังกฤษเองจาก QR · phone = เบอร์ของผู้เรียนเอง (อายุ 20 ปีขึ้นไป)
alter table public.students
  alter column first_name_en drop not null,
  alter column last_name_en drop not null,
  add column phone text;

-- ---------- แพ็กเกจตามโปสเตอร์ (ชีต แพ็กเกจและคลาส) ----------
update public.package_templates set weekly_limit = case sessions when 4 then 1 when 8 then 2 when 12 then 3 end
 where branch_id is null and duration_days = 30
   and name in ('4 ครั้ง / 30 วัน', '8 ครั้ง / 30 วัน', '12 ครั้ง / 30 วัน');
insert into public.package_templates (name, class_types, price, list_price, sessions, weekly_limit, duration_days, makeup_allowed, sort_order) values
  ('12 ครั้ง / 90 วัน',                        '{basic}',           5130,  5400,  12,   1,    90, 3, 5),
  ('24 ครั้ง / 90 วัน',                        '{basic}',           7125,  7500,  24,   2,    90, 3, 6),
  ('36 ครั้ง / 90 วัน',                        '{basic}',           9120,  9600,  36,   3,    90, 3, 7),
  ('ไม่จำกัด / 90 วัน',                         '{basic}',           9975,  10500, null, null, 90, 3, 8),
  ('นักกีฬา 4 ครั้ง / 30 วัน',                  '{athletes}',        2800,  null,  4,    1,    30, 1, 11),
  ('นักกีฬา 8 ครั้ง / 30 วัน',                  '{athletes}',        5000,  null,  8,    2,    30, 1, 12),
  ('นักกีฬา ไม่จำกัด / 30 วัน',                  '{athletes}',        5900,  null,  null, 5,    30, 1, 13),
  ('นักกีฬา 12 ครั้ง / 90 วัน',                 '{athletes}',        7980,  8400,  12,   1,    90, 3, 14),
  ('นักกีฬา 24 ครั้ง / 90 วัน',                 '{athletes}',        14250, 15000, 24,   2,    90, 3, 15),
  ('นักกีฬา ไม่จำกัด / 90 วัน',                  '{athletes}',        16815, 17700, null, 5,    90, 3, 16),
  ('พุมเซ่ 4 ครั้ง / 30 วัน',                   '{poomsae}',         2800,  null,  4,    1,    30, 1, 21),
  ('พุมเซ่ 8 ครั้ง / 30 วัน',                   '{poomsae}',         3900,  null,  8,    2,    30, 1, 22),
  ('พุมเซ่ 12 ครั้ง / 90 วัน',                  '{poomsae}',         7980,  8400,  12,   1,    90, 3, 23),
  ('พุมเซ่ 24 ครั้ง / 90 วัน',                  '{poomsae}',         11110, 11700, 24,   2,    90, 3, 24),
  ('เบสิค + นักกีฬา ไม่จำกัด / 30 วัน',          '{basic,athletes}',  7200,  null,  null, null, 30, 1, 31),
  ('วิ่งเช้า 5 ครั้ง / 30 วัน',                  '{run}',             3500,  null,  5,    null, 30, 1, 41);

-- ============================================================
-- 2. สาขาขายแพ็กเกจไหนได้ (ข้อ 75, 132): มีคลาสครบทุกประเภทในตารางเรียนที่ใช้งานอยู่
-- ============================================================
create function public.branch_teaches(p_branch uuid, p_types public.class_type[]) returns boolean
language sql stable security definer set search_path = public as $$
  select p_types <@ coalesce((select array_agg(distinct class_type) from public.class_schedules
                               where branch_id = p_branch and is_active), '{}')
$$;

create function public.branch_templates(p_branch uuid) returns setof public.package_templates
language sql stable security definer set search_path = public as $$
  select t.* from public.package_templates t
   where t.is_active and (t.branch_id is null or t.branch_id = p_branch) and public.branch_teaches(p_branch, t.class_types)
   order by t.sort_order, t.price, t.id
$$;

-- ============================================================
-- 3. ตารางเรียน → คลาสรายวัน
-- ============================================================
create or replace function public.generate_class_sessions(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_admin() or (public.my_role() = 'branch_manager' and public.has_branch(p_branch))) then
    raise exception 'FORBIDDEN';
  end if;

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

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'generate_sessions', 'class_sessions', null,
            jsonb_build_object('from', p_from, 'to', p_to, 'created', n));
  return jsonb_build_object('created', n);
end $$;

-- แก้ประเภท ช่วงอายุ หรือจำนวนรับในตาราง → คลาสที่สร้างไว้ตั้งแต่วันนี้เปลี่ยนตาม
create function public.schedule_kind_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.class_sessions set class_type = new.class_type, age_min = new.age_min, age_max = new.age_max, capacity = new.capacity
   where schedule_id = new.id and class_date >= public.bkk_today();
  return null;
end $$;
create trigger schedule_kind_changed after update of class_type, age_min, age_max, capacity on public.class_schedules
  for each row when (old.class_type is distinct from new.class_type or old.age_min is distinct from new.age_min
                     or old.age_max is distinct from new.age_max or old.capacity is distinct from new.capacity)
  execute function public.schedule_kind_changed();

-- เปลี่ยนประเภทคลาสที่มีคนจองไว้ด้วยแพ็กเกจที่ใช้กับประเภทใหม่ไม่ได้ = ไม่ให้เปลี่ยน
create function public.session_kind_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.bookings b join public.student_packages p on p.id = b.student_package_id
              where b.class_session_id = new.id and b.status = 'booked' and not (new.class_type = any (p.class_types))) then
    raise exception 'SCHEDULE_BOOKED';
  end if;
  return new;
end $$;
create trigger session_kind_guard before update of class_type on public.class_sessions
  for each row when (old.class_type is distinct from new.class_type) execute function public.session_kind_guard();

-- ============================================================
-- 4. จองคลาส: ประเภท · วันละ 1 คลาส · เพดานต่อสัปดาห์ · ใช้แพ็กเกจเดิมก่อน (ข้อ 56, 58, 69, 74, 83, 133, 135)
-- ============================================================
-- แพ็กเกจเก่ากว่าของนักเรียนคนเดียวกัน สาขาเดียวกัน ประเภทซ้อนกัน ที่ยังใช้จองคลาสวันนั้นได้ (null = ไม่ต้องรอ)
-- แพ็กเกจที่เริ่มใช้แล้วไม่ต้องรอใคร เพราะวันหมดอายุเดินแล้ว
create function public.package_blocked_by(p_package uuid, p_date date) returns uuid
language sql stable security definer set search_path = public as $$
  select q.id
    from public.student_packages p
    join public.student_packages q on q.student_id = p.student_id and q.branch_id = p.branch_id
         and q.class_types && p.class_types and (q.created_at, q.id) < (p.created_at, p.id)
   cross join lateral (
         select count(*) filter (where b.status = 'booked') as booked,
                min(cs.class_date) filter (where b.status in ('booked', 'attended')) as first_day
           from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
          where b.student_package_id = q.id) u
   where p.id = p_package and p.starts_on is null and q.status = 'active'
     and (public.owns_student(p.student_id) or public.staff_sees_student(p.student_id))
     and (q.sessions_total is null or q.sessions_total + q.bonus_sessions - q.sessions_used - u.booked > 0)
     and p_date <= coalesce(q.expires_on, u.first_day + q.duration_days - 1, q.must_start_by)
   order by q.created_at, q.id limit 1
$$;

create or replace function public.book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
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
  if pk.id is null or not (public.is_staff() and public.has_branch(pk.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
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
    -- ครูข้ามช่วงอายุได้ แต่ข้ามประเภทไม่ได้ (ข้อ 74)
    if not (s.class_type = any (pk.class_types)) then raise exception 'CLASS_TYPE_MISMATCH'; end if;
  end loop;

  select min(class_date), max(class_date) into v_min, v_max from public.class_sessions where id = any (v_ids);
  if pk.expires_on is not null then
    if v_max > pk.expires_on then raise exception 'OUT_OF_WINDOW'; end if;
  else
    -- ยังไม่เริ่ม: วันที่จองทั้งหมด (รวมที่จองไว้แล้ว) ต้องอยู่ในช่วง duration_days นับจากวันแรก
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
    -- แพ็กรายครั้งเรียนวันละ 1 คลาส · บุฟเฟต์ลงหลายคลาสในวันเดียวได้
    if exists (select 1 from (select class_date, true as is_new from public.class_sessions where id = any (v_ids)
                              union all
                              select cs.class_date, false from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
                               where b.student_package_id = pk.id and b.status <> 'cancelled') d
                group by d.class_date having count(*) > 1 and bool_or(d.is_new)) then
      raise exception 'SAME_DAY';
    end if;
  end if;

  -- เพดานต่อสัปดาห์ (จันทร์ถึงอาทิตย์) ไม่นับคลาสชดเชย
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

  -- จองซ้ำคลาสที่เคยยกเลิก = ใช้แถวเดิม (unique student + session)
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

-- ============================================================
-- 5. เช็คชื่อ: นับครั้งเพื่อสอบเฉพาะคลาสเบสิค (ข้อ 66, 76, 87)
-- ============================================================
create or replace function public.record_checkin(
  p_client_uuid uuid,
  p_branch uuid,
  p_barcode text,
  p_scanned_at timestamptz,
  p_class_session uuid,
  p_source public.attendance_source default 'online',
  p_method public.attendance_method default 'scan',
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_student public.students%rowtype;
  v_pkg public.student_packages%rowtype;
  v_booking public.bookings%rowtype;
  v_session public.class_sessions%rowtype;
  v_day date := (p_scanned_at at time zone 'Asia/Bangkok')::date;
  v_problem text;
  v_existing uuid;
  v_att uuid;
  v_counts boolean;
begin
  if not (public.has_branch(p_branch) and public.my_role() in ('admin', 'branch_manager', 'teacher', 'kiosk')) then
    raise exception 'FORBIDDEN';
  end if;

  select id into v_existing from public.attendances where client_uuid = p_client_uuid;
  if v_existing is not null then
    return jsonb_build_object('status', 'duplicate', 'attendance_id', v_existing);
  end if;
  if exists (select 1 from public.checkin_review_queue where client_uuid = p_client_uuid) then
    return jsonb_build_object('status', 'queued');
  end if;

  select * into v_student from public.students where code = p_barcode;
  select * into v_session from public.class_sessions where id = p_class_session and branch_id = p_branch;

  if v_student.id is null then
    v_problem := 'ไม่พบรหัสนักเรียน';
  elsif v_session.id is null or v_session.class_date <> v_day then
    v_problem := 'ไม่พบคลาสของวันนี้';
  elsif exists (select 1 from public.attendances a where a.student_id = v_student.id
                  and a.class_session_id = v_session.id and a.voided_at is null) then
    -- ต้องมาก่อนหา booking: เช็คชื่อแล้ว booking เปลี่ยนเป็น attended
    v_problem := 'เช็คชื่อคลาสนี้แล้ว';
  else
    select b.* into v_booking from public.bookings b
      where b.student_id = v_student.id and b.class_session_id = v_session.id and b.status = 'booked';
    if v_booking.id is null then
      v_problem := 'ไม่ได้จองคลาสนี้';
    else
      select * into v_pkg from public.student_packages where id = v_booking.student_package_id for update;
      if v_pkg.branch_id <> p_branch then
        v_problem := 'แพ็กเกจของสาขาอื่น';
      elsif v_pkg.status <> 'active'
         or (v_pkg.expires_on is not null and v_pkg.expires_on < v_day)
         or (v_pkg.starts_on is null and v_pkg.must_start_by < v_day) then
        v_problem := 'แพ็กเกจหมดอายุ';
      elsif v_pkg.sessions_total is not null and v_pkg.sessions_used >= v_pkg.sessions_total + v_pkg.bonus_sessions then
        v_problem := 'ครั้งคงเหลือ = 0';
      end if;
    end if;
  end if;

  if v_problem is not null then
    if p_source = 'offline_sync' then
      insert into public.checkin_review_queue (branch_id, client_uuid, student_id, barcode, scanned_at, problem)
        values (p_branch, p_client_uuid, v_student.id, p_barcode, p_scanned_at, v_problem);
      return jsonb_build_object('status', 'queued', 'problem', v_problem);
    end if;
    return jsonb_build_object('status', 'rejected', 'problem', v_problem,
      'student', v_student.nickname, 'student_name', nullif(trim(coalesce(v_student.first_name, '') || ' ' || coalesce(v_student.last_name, '')), ''));
  end if;

  v_counts := v_session.class_type = 'basic';
  insert into public.attendances (branch_id, student_id, student_package_id, booking_id, class_session_id,
      client_uuid, scanned_at, method, source, recorded_by, reason, counts_for_exam)
    values (p_branch, v_student.id, v_pkg.id, v_booking.id, v_session.id,
      p_client_uuid, p_scanned_at, p_method, p_source, auth.uid(), p_reason, v_counts)
    returning id into v_att;

  update public.student_packages
     set sessions_used = sessions_used + 1,
         starts_on = coalesce(starts_on, v_day),
         expires_on = coalesce(expires_on, v_day + duration_days - 1)
   where id = v_pkg.id;
  update public.bookings set status = 'attended' where id = v_booking.id;
  if v_counts then
    update public.students set exam_counter = exam_counter + 1 where id = v_student.id;
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'checkin', 'attendances', v_att,
            jsonb_build_object('source', p_source, 'method', p_method, 'reason', p_reason));

  return jsonb_build_object('status', 'ok', 'attendance_id', v_att, 'student', v_student.nickname,
    'student_name', v_student.first_name || ' ' || v_student.last_name,
    'remaining', case when v_pkg.sessions_total is null then null
                      else v_pkg.sessions_total + v_pkg.bonus_sessions - v_pkg.sessions_used - 1 end);
end $$;

create or replace function public.void_attendance(p_attendance uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a public.attendances%rowtype;
  v_date date;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into a from public.attendances where id = p_attendance for update;
  if a.id is null then raise exception 'FORBIDDEN'; end if;
  if a.voided_at is not null then raise exception 'ALREADY_VOID'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  update public.attendances set voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason)
   where id = a.id;

  if a.student_package_id is not null and not a.is_trial then
    update public.student_packages set sessions_used = greatest(sessions_used - 1, 0) where id = a.student_package_id;
    -- ครั้งแรกที่ใช้ถูกยกเลิก และไม่มีการเช็คชื่ออื่น → กลับเป็น "ยังไม่เริ่ม" (ยอดยกมา = กลับเป็นวันหมดอายุที่ยกมา)
    if not exists (select 1 from public.attendances x
                    where x.student_package_id = a.student_package_id and x.voided_at is null) then
      update public.student_packages
         set expires_on = opening_expires_on, starts_on = opening_expires_on - duration_days + 1
       where id = a.student_package_id;
    end if;
  end if;

  if a.booking_id is not null then
    select s.class_date into v_date from public.class_sessions s where s.id = a.class_session_id;
    -- ย้ายสาขาไปแล้ว: คลาสของสาขาเดิมที่ยังไม่ผ่านไม่กลับมาเป็น "จอง" เพราะการย้ายยกเลิกที่จองไว้ทั้งหมด
    update public.bookings
       set status = case when v_date < public.bkk_today() then 'absent'
                         when exists (select 1 from public.students st where st.id = a.student_id and st.branch_id <> a.branch_id)
                         then 'cancelled' else 'booked' end::public.booking_status
     where id = a.booking_id and status = 'attended';
  end if;

  if not a.is_trial and a.counts_for_exam then
    update public.students set exam_counter = greatest(exam_counter - 1, 0) where id = a.student_id;
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (a.branch_id, auth.uid(), 'void_checkin', 'attendances', a.id,
            jsonb_build_object('reason', trim(p_reason), 'student_id', a.student_id,
                               'class_session_id', a.class_session_id, 'method', a.method));
  return '{}'::jsonb;
end $$;

-- ============================================================
-- 6. ขาย: เฉพาะแพ็กเกจที่สาขาสอน · แพ็กเกจของนักเรียนเก็บประเภทและเพดาน ณ วันขาย
-- ============================================================
create or replace function public._create_package_order(p_student uuid, p_template uuid, p_with_membership boolean,
    p_status public.order_status, p_method public.payment_method, p_slip text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  t public.package_templates%rowtype;
  bs public.branch_settings%rowtype;
  v_today date := public.bkk_today();
  v_mem_price numeric := 0;
  v_mem_new boolean;
  v_net numeric; v_vat numeric; v_total numeric;
  v_account uuid;
  v_order uuid;
begin
  select * into st from public.students where id = p_student for update;
  select * into t from public.package_templates where id = p_template;
  if t.id is null or not t.is_active or (t.branch_id is not null and t.branch_id <> st.branch_id) then
    raise exception 'TEMPLATE_INACTIVE';
  end if;
  if not public.branch_teaches(st.branch_id, t.class_types) then raise exception 'CLASS_TYPE_UNAVAILABLE'; end if;
  if not coalesce(p_with_membership, false)
     and (st.membership_expires_on is null or st.membership_expires_on < v_today) then
    raise exception 'MEMBERSHIP_REQUIRED';
  end if;

  select * into bs from public.branch_settings where branch_id = st.branch_id;
  if p_with_membership then
    v_mem_new := st.membership_expires_on is null;
    select amount into v_mem_price from public.price_settings
     where key = case when v_mem_new then 'membership_new' else 'membership_renewal' end
       and (branch_id = st.branch_id or branch_id is null)
     order by branch_id nulls last limit 1;
    v_mem_price := coalesce(v_mem_price, 0);
  end if;

  select c.net, c.vat, c.total into v_net, v_vat, v_total
    from public.compute_vat(t.price + v_mem_price, coalesce(bs.vat_enabled, false), coalesce(bs.vat_inclusive, true),
                            coalesce(bs.vat_rate, 0)) c;

  select sa.account_id into v_account
    from public.student_accounts sa join public.profiles p on p.id = sa.account_id
   where sa.student_id = st.id
   order by (sa.account_id = auth.uid()) desc, p.created_at limit 1;

  insert into public.orders (branch_id, account_id, created_by, status, pay_method, slip_path,
      subtotal, discount, vat_amount, total)
  values (st.branch_id, v_account, auth.uid(), p_status, p_method, p_slip, v_net, 0, v_vat, v_total)
  returning id into v_order;

  insert into public.order_items (order_id, item_type, student_id, package_template_id, description, unit_price, amount)
  values (v_order, 'package', st.id, t.id, t.name, t.price, t.price);
  if p_with_membership then
    insert into public.order_items (order_id, item_type, student_id, description, unit_price, amount)
    values (v_order, case when v_mem_new then 'membership' else 'membership_renewal' end::public.order_item_type,
            st.id, case when v_mem_new then 'ค่าสมาชิกรายปี' else 'ต่ออายุสมาชิกรายปี' end, v_mem_price, v_mem_price);
  end if;
  return v_order;
end $$;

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
          sessions_total, makeup_allowed, duration_days, paid_on, must_start_by, class_types, weekly_limit)
      values (o.branch_id, st.id, t.id, it.id, t.name, t.price, t.sessions, t.makeup_allowed, t.duration_days,
              v_paid, (v_paid + interval '1 year')::date, t.class_types, t.weekly_limit)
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

create or replace function public.purchase_options(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  st public.students%rowtype;
  bs public.branch_settings%rowtype;
  v_today date := public.bkk_today();
  v_key text;
begin
  select * into st from public.students where id = p_student;
  if st.id is null or not (public.owns_student(st.id) or public.staff_sees_student(st.id)) then
    raise exception 'FORBIDDEN';
  end if;
  select * into bs from public.branch_settings where branch_id = st.branch_id;
  v_key := case when st.membership_expires_on is null then 'membership_new' else 'membership_renewal' end;
  return jsonb_build_object(
    'student', jsonb_build_object('id', st.id, 'code', st.code, 'name', st.first_name || ' ' || st.last_name,
                                  'nickname', st.nickname, 'membership_expires_on', st.membership_expires_on),
    'membership_required', st.membership_expires_on is null or st.membership_expires_on < v_today,
    'membership_kind', case when st.membership_expires_on is null then 'new' else 'renewal' end,
    'membership_price', coalesce((select amount from public.price_settings
                                   where key = v_key and (branch_id = st.branch_id or branch_id is null)
                                   order by branch_id nulls last limit 1), 0),
    'vat', jsonb_build_object('enabled', coalesce(bs.vat_enabled, false), 'inclusive', coalesce(bs.vat_inclusive, true),
                              'rate', coalesce(bs.vat_rate, 0)),
    'payment', jsonb_build_object('promptpay_id', bs.promptpay_id, 'bank_account', bs.bank_account),
    'templates', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'price', t.price,
                              'list_price', t.list_price, 'sessions', t.sessions, 'duration_days', t.duration_days,
                              'class_types', t.class_types, 'weekly_limit', t.weekly_limit) order by t.sort_order, t.price, t.id)
                             from public.branch_templates(st.branch_id) t), '[]'::jsonb),
    'pending_order', (select jsonb_build_object('id', o.id, 'total', o.total, 'created_at', o.created_at,
                                                'method', o.pay_method,
                                                'items', (select coalesce(jsonb_agg(jsonb_build_object(
                                                                   'description', i2.description, 'amount', i2.amount)
                                                                   order by i2.amount desc), '[]'::jsonb)
                                                            from public.order_items i2 where i2.order_id = o.id))
                        from public.orders o
                       where o.status = 'pending_review'
                         and exists (select 1 from public.order_items i where i.order_id = o.id and i.student_id = st.id)
                       order by o.created_at desc limit 1));
end $$;

-- ============================================================
-- 7. ใครติดต่อได้: เด็กต้องมีผู้ปกครอง · อายุ 20 ปีขึ้นไปใช้เบอร์ตัวเอง + ผู้ติดต่อฉุกเฉิน (Spec v1 บัญชีลูกค้า)
-- ============================================================
create function public._is_adult(p_birth date) returns boolean
language sql stable set search_path = public as $$ select p_birth <= (public.bkk_today() - interval '20 years')::date $$;

create function public._check_contacts(p_birth date, p jsonb) returns void
language plpgsql stable set search_path = public as $$
begin
  if p_birth is null then raise exception 'FIELDS_REQUIRED'; end if;
  if public._is_adult(p_birth) then
    if btrim(coalesce(p ->> 'phone', '')) = '' or btrim(coalesce(p ->> 'emergency_name', '')) = ''
       or btrim(coalesce(p ->> 'emergency_phone', '')) = '' then
      raise exception 'EMERGENCY_REQUIRED';
    end if;
  elsif not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'guardians') = 'array' then p -> 'guardians' else '[]' end) g
                     where btrim(coalesce(g ->> 'full_name', '')) <> '' and btrim(coalesce(g ->> 'relation', '')) <> ''
                       and btrim(coalesce(g -> 'phones' ->> 0, '')) <> '') then
    raise exception 'GUARDIAN_REQUIRED';
  end if;
end $$;

-- ใบสมัครเขียนตรงจากแอป (current_user = authenticated): ตรวจใน trigger
create function public.registrations_contacts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._check_contacts(nullif(new.payload ->> 'birth_date', '')::date, new.payload);
  return new;
end $$;
create trigger registrations_contacts before insert on public.registrations
  for each row when (current_user = 'authenticated') execute function public.registrations_contacts();

-- เหมือนเดิม + students.phone + ตรวจว่ามีคนให้ติดต่อ (ครูแก้ใบสมัครก่อนอนุมัติได้ จึงเอาผู้ปกครองคนสุดท้ายออกไม่ได้)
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
  perform public._check_contacts((src ->> 'birth_date')::date, src);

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
      birth_date, gender, height_cm, weight_kg, uniform_size, medical_notes, phone, emergency_name, emergency_phone,
      publish_consent, pdpa_consent_at, photo_path, health_consent_at)
  values (r.branch_id, v_code, src ->> 'first_name', src ->> 'last_name', src ->> 'first_name_en', src ->> 'last_name_en',
      nullif(src ->> 'nickname', ''), (src ->> 'birth_date')::date, nullif(src ->> 'gender', ''),
      nullif(src ->> 'height_cm', '')::numeric, nullif(src ->> 'weight_kg', '')::numeric,
      nullif(src ->> 'uniform_size', ''), v_notes, nullif(src ->> 'phone', ''),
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

-- เหมือนเดิม + phone (บันทึกแค่ว่ามีการแก้ไข)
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
    phone          = case when f ? 'phone' then nullif(f ->> 'phone', '') else phone end,
    emergency_name = case when f ? 'emergency_name' then nullif(f ->> 'emergency_name', '') else emergency_name end,
    emergency_phone = case when f ? 'emergency_phone' then nullif(f ->> 'emergency_phone', '') else emergency_phone end
  where id = p_student
  returning * into v_new;

  select jsonb_object_agg(k, case when k in ('medical_notes', 'phone', 'emergency_name', 'emergency_phone') then 'true'::jsonb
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

-- ============================================================
-- 8. นักเรียนเก่า: ไฟล์นำเข้า และเพิ่มทีละคน (S-004 · ข้อ 13–16, 37, 126, 138)
--    ยอดยกมา = แพ็กเกจที่ไม่มีบิลและไม่มีใบเสร็จ ไม่นับเป็นรายได้
-- ============================================================
create function public._import_rows(p_branch uuid, p_rows jsonb, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  n int := 0;
  errs jsonb := '[]'::jsonb;
  parsed jsonb := '[]'::jsonb;
  made jsonb := '[]'::jsonb;
  v_code text;
  v_codes text[] := '{}';
  v_birth date;
  v_exp date;
  v_belt smallint;
  v_belt_txt text;
  v_gender text;
  v_phone text;
  v_exam text;
  v_pkg text;
  v_left text;
  v_pexp_txt text;
  v_pexp date;
  t public.package_templates%rowtype;
  p jsonb;
  v_no int;
  v_student uuid;
  v_carried int := 0;
  v_today date := public.bkk_today();
  f text;
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    if jsonb_typeof(r) <> 'object' then
      errs := errs || jsonb_build_object('row', n, 'field', 'first_name', 'code', 'REQUIRED');
      continue;
    end if;

    foreach f in array array['first_name', 'last_name', 'birth_date'] loop
      if coalesce(trim(r ->> f), '') = '' then
        errs := errs || jsonb_build_object('row', n, 'field', f, 'code', 'REQUIRED');
      end if;
    end loop;

    v_birth := public._parse_import_date(r ->> 'birth_date');
    if coalesce(trim(r ->> 'birth_date'), '') <> '' and (v_birth is null or v_birth > v_today) then
      errs := errs || jsonb_build_object('row', n, 'field', 'birth_date', 'code', 'BAD_DATE');
    end if;

    v_exp := public._parse_import_date(r ->> 'membership_expires_on');
    if coalesce(trim(r ->> 'membership_expires_on'), '') <> '' and v_exp is null then
      errs := errs || jsonb_build_object('row', n, 'field', 'membership_expires_on', 'code', 'BAD_DATE');
    end if;

    v_belt_txt := trim(coalesce(r ->> 'belt', ''));
    v_belt := null;
    if v_belt_txt = '' then
      v_belt := 0;
    elsif v_belt_txt ~ '^\d{1,2}$' then
      select id into v_belt from public.belt_ranks where id = v_belt_txt::smallint;
    else
      select id into v_belt from public.belt_ranks
       where name_th = v_belt_txt or name_th = 'สาย' || v_belt_txt or name_th = regexp_replace(v_belt_txt, '\s+', ' ', 'g');
    end if;
    if v_belt is null then
      errs := errs || jsonb_build_object('row', n, 'field', 'belt', 'code', 'BAD_BELT');
    end if;

    v_gender := case trim(coalesce(r ->> 'gender', ''))
                  when '' then '' when 'ชาย' then 'male' when 'หญิง' then 'female'
                  when 'male' then 'male' when 'female' then 'female' else null end;
    if v_gender is null then
      errs := errs || jsonb_build_object('row', n, 'field', 'gender', 'code', 'BAD_GENDER');
    end if;

    v_phone := regexp_replace(coalesce(r ->> 'guardian_phone', ''), '\D', '', 'g');
    if coalesce(trim(r ->> 'guardian_name'), '') <> '' or coalesce(trim(r ->> 'guardian_relation'), '') <> ''
       or coalesce(trim(r ->> 'guardian_phone'), '') <> '' then
      if coalesce(trim(r ->> 'guardian_name'), '') = '' then
        errs := errs || jsonb_build_object('row', n, 'field', 'guardian_name', 'code', 'REQUIRED');
      end if;
      if length(v_phone) not between 9 and 10 then
        errs := errs || jsonb_build_object('row', n, 'field', 'guardian_phone',
                                           'code', case when v_phone = '' then 'REQUIRED' else 'BAD_PHONE' end);
      end if;
    end if;

    v_exam := trim(coalesce(r ->> 'exam_count', ''));
    if v_exam <> '' and v_exam !~ '^\d{1,3}$' then
      errs := errs || jsonb_build_object('row', n, 'field', 'exam_count', 'code', 'BAD_NUMBER');
      v_exam := '';
    end if;

    -- ยอดยกมา: ชื่อแพ็กเกจตามหน้าแพ็กเกจ + ครั้งที่เหลือ + วันหมดอายุ
    v_pkg := regexp_replace(trim(coalesce(r ->> 'package', '')), '\s+', ' ', 'g');
    v_left := trim(coalesce(r ->> 'sessions_left', ''));
    v_pexp_txt := trim(coalesce(r ->> 'package_expires_on', ''));
    v_pexp := public._parse_import_date(v_pexp_txt);
    t := null;
    if v_pkg = '' then
      if v_left <> '' or v_pexp_txt <> '' then
        errs := errs || jsonb_build_object('row', n, 'field', 'package', 'code', 'REQUIRED');
      end if;
    elsif (select count(*) from public.branch_templates(p_branch) b where b.name = v_pkg) <> 1 then
      errs := errs || jsonb_build_object('row', n, 'field', 'package', 'code', 'BAD_PACKAGE');
    else
      select b.* into t from public.branch_templates(p_branch) b where b.name = v_pkg;
      if v_pexp_txt <> '' and (v_pexp is null or v_pexp < v_today or v_pexp > v_today + t.duration_days - 1) then
        errs := errs || jsonb_build_object('row', n, 'field', 'package_expires_on', 'code', 'BAD_DATE');
      end if;
      if t.sessions is null then
        if v_left <> '' then
          errs := errs || jsonb_build_object('row', n, 'field', 'sessions_left', 'code', 'BAD_NUMBER');
        end if;
      elsif v_left = '' then
        errs := errs || jsonb_build_object('row', n, 'field', 'sessions_left', 'code', 'REQUIRED');
      elsif v_left !~ '^\d{1,4}$' or v_left::int not between 1 and t.sessions then
        errs := errs || jsonb_build_object('row', n, 'field', 'sessions_left', 'code', 'BAD_NUMBER');
      elsif v_pexp_txt = '' and v_left::int < t.sessions then
        errs := errs || jsonb_build_object('row', n, 'field', 'package_expires_on', 'code', 'REQUIRED');
      end if;
    end if;

    v_code := upper(trim(coalesce(r ->> 'code', '')));
    if v_code <> '' then
      if v_code !~ '^[A-Z0-9-]{1,20}$' then
        errs := errs || jsonb_build_object('row', n, 'field', 'code', 'code', 'BAD_CODE');
      elsif v_code = any (v_codes) then
        errs := errs || jsonb_build_object('row', n, 'field', 'code', 'code', 'DUPLICATE_IN_FILE');
      elsif exists (select 1 from public.students where code = v_code) then
        errs := errs || jsonb_build_object('row', n, 'field', 'code', 'code', 'CODE_TAKEN');
      end if;
      v_codes := v_codes || v_code;
    end if;

    parsed := parsed || jsonb_build_object(
      'code', v_code, 'first_name', trim(coalesce(r ->> 'first_name', '')), 'last_name', trim(coalesce(r ->> 'last_name', '')),
      'first_name_en', nullif(trim(coalesce(r ->> 'first_name_en', '')), ''),
      'last_name_en', nullif(trim(coalesce(r ->> 'last_name_en', '')), ''),
      'nickname', nullif(trim(coalesce(r ->> 'nickname', '')), ''), 'birth_date', v_birth, 'gender', nullif(v_gender, ''),
      'belt', v_belt, 'membership_expires_on', v_exp, 'exam_count', coalesce(nullif(v_exam, ''), '0'),
      'guardian_name', nullif(trim(coalesce(r ->> 'guardian_name', '')), ''),
      'guardian_relation', nullif(trim(coalesce(r ->> 'guardian_relation', '')), ''), 'guardian_phone', nullif(v_phone, ''),
      'template', t.id, 'sessions_left', nullif(v_left, ''), 'package_expires_on', v_pexp);
  end loop;

  if not coalesce(p_commit, false) or jsonb_array_length(errs) > 0 then
    return jsonb_build_object('total', n, 'errors', errs, 'created', 0);
  end if;

  insert into public.student_code_sequences (branch_id) values (p_branch) on conflict do nothing;
  for p in select * from jsonb_array_elements(parsed) loop
    v_code := p ->> 'code';
    if v_code = '' then
      loop
        update public.student_code_sequences set last_no = last_no + 1 where branch_id = p_branch returning last_no into v_no;
        v_code := 'S' || lpad(v_no::text, 5, '0');
        exit when not exists (select 1 from public.students where code = v_code) and not v_code = any (v_codes);
      end loop;
    end if;

    insert into public.students (branch_id, code, first_name, last_name, first_name_en, last_name_en, nickname,
        birth_date, gender, belt_rank_id, membership_expires_on, exam_counter)
    values (p_branch, v_code, p ->> 'first_name', p ->> 'last_name', p ->> 'first_name_en', p ->> 'last_name_en',
        p ->> 'nickname', (p ->> 'birth_date')::date, p ->> 'gender', (p ->> 'belt')::smallint,
        (p ->> 'membership_expires_on')::date, (p ->> 'exam_count')::int)
    returning id into v_student;

    if p ->> 'membership_expires_on' is not null then
      insert into public.memberships (student_id, kind, starts_on, expires_on, waived_by, waive_reason)
      values (v_student, 'renewal', ((p ->> 'membership_expires_on')::date - interval '1 year')::date,
              (p ->> 'membership_expires_on')::date, auth.uid(), 'นำเข้าข้อมูลเดิม');
    end if;
    if p ->> 'guardian_name' is not null then
      insert into public.guardians (student_id, full_name, relation, phones, sort_order)
      values (v_student, p ->> 'guardian_name', coalesce(p ->> 'guardian_relation', 'ผู้ปกครอง'),
              array[p ->> 'guardian_phone'], 1);
    end if;
    if p ->> 'template' is not null then
      select * into t from public.package_templates where id = (p ->> 'template')::uuid;
      v_pexp := (p ->> 'package_expires_on')::date;
      insert into public.student_packages (branch_id, student_id, template_id, name, price, sessions_total, sessions_used,
          makeup_allowed, duration_days, paid_on, starts_on, expires_on, must_start_by, class_types, weekly_limit,
          carried_over, opening_expires_on)
      values (p_branch, v_student, t.id, t.name, 0, t.sessions, coalesce(t.sessions - (p ->> 'sessions_left')::int, 0),
          t.makeup_allowed, t.duration_days, coalesce(v_pexp - t.duration_days + 1, v_today), v_pexp - t.duration_days + 1, v_pexp,
          (v_today + interval '1 year')::date, t.class_types, t.weekly_limit, true, v_pexp);
      v_carried := v_carried + 1;
    end if;
    made := made || jsonb_build_object('student_id', v_student, 'code', v_code);
  end loop;

  return jsonb_build_object('total', n, 'errors', errs, 'created', jsonb_array_length(made), 'carried', v_carried, 'students', made);
end $$;

create or replace function public.import_students(p_branch uuid, p_rows jsonb, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not (public.is_manager() and public.has_branch(p_branch)) then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'BAD_INPUT'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'TOO_MANY'; end if;
  res := public._import_rows(p_branch, p_rows, p_commit);
  if (res ->> 'created')::int > 0 then
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (p_branch, auth.uid(), 'import_students', 'students', null,
              jsonb_build_object('created', res -> 'created', 'carried', res -> 'carried'));
  end if;
  return res - 'students' - 'carried';
end $$;

-- ครูเพิ่มนักเรียนเก่าทีละคน: ตรวจแบบเดียวกับไฟล์ · ทุกครั้งมีประวัติว่าใครใส่ยอดยกมาให้ใคร
create function public.add_old_student(p_branch uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  res jsonb;
  v_student uuid;
begin
  if not (public.is_staff() and public.has_branch(p_branch)) then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_row) is distinct from 'object' then raise exception 'BAD_INPUT'; end if;
  res := public._import_rows(p_branch, jsonb_build_array(p_row - 'code'), true);
  if (res ->> 'created')::int = 0 then return jsonb_build_object('errors', res -> 'errors'); end if;
  v_student := (res -> 'students' -> 0 ->> 'student_id')::uuid;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    select p_branch, auth.uid(), 'add_old_student', 'students', v_student,
           jsonb_strip_nulls(jsonb_build_object('code', st.code, 'exam_count', nullif(st.exam_counter, 0),
             'membership_expires_on', st.membership_expires_on, 'package', sp.name,
             'sessions_left', sp.sessions_total - sp.sessions_used, 'package_expires_on', sp.expires_on))
      from public.students st left join public.student_packages sp on sp.student_id = st.id
     where st.id = v_student;
  return jsonb_build_object('errors', '[]'::jsonb) || (res -> 'students' -> 0);
end $$;

-- ============================================================
-- 9. QR ให้ผู้ปกครองเชื่อมกับลูก (ข้อ 15, 36, 45, 46, 50, 52, 136, 137)
-- ============================================================
create table public.student_claims (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  token text not null unique,                  -- อยู่ในลิงก์ของ QR · ใช้ได้ครั้งเดียว
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  show_until timestamptz,                      -- แสดงบนเครื่องเช็คชื่อของสาขาถึงเมื่อไร
  used_at timestamptz,
  used_by uuid references public.profiles(id),
  filled text[] not null default '{}'          -- ช่องที่ผู้ปกครองกรอก (ลบคืนเมื่อสแกนผิดคน)
);
create index on public.student_claims (student_id);
alter table public.student_claims enable row level security;   -- ไม่มี policy: ใช้ผ่านฟังก์ชันเท่านั้น

create function public.open_student_claim(p_student uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  c public.student_claims%rowtype;
begin
  select * into st from public.students where id = p_student for update;
  if st.id is null or st.anonymized_at is not null or not (public.is_staff() and public.has_branch(st.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if (select count(*) from public.student_accounts where student_id = st.id) >= 2 then raise exception 'ACCOUNT_LIMIT'; end if;

  select * into c from public.student_claims where student_id = st.id and used_at is null and expires_at > now()
   order by created_at desc limit 1;
  if c.id is null then
    insert into public.student_claims (student_id, token, created_by, expires_at)
    values (st.id, replace(gen_random_uuid()::text, '-', ''), auth.uid(), now() + interval '7 days') returning * into c;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (st.branch_id, auth.uid(), 'open_claim', 'students', st.id, jsonb_build_object('expires_at', c.expires_at));
  end if;

  -- เครื่องเช็คชื่อของสาขาแสดงทีละ QR
  update public.student_claims x set show_until = null
    from public.students s
   where s.id = x.student_id and s.branch_id = st.branch_id and x.show_until is not null and x.id <> c.id;
  update public.student_claims set show_until = now() + interval '10 minutes' where id = c.id returning * into c;
  return jsonb_build_object('token', c.token, 'expires_at', c.expires_at, 'show_until', c.show_until);
end $$;

create function public.hide_student_claim(p_student uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_branch uuid;
begin
  select branch_id into v_branch from public.students where id = p_student;
  if v_branch is null or not (public.has_branch(v_branch) and (public.is_staff() or public.my_role() = 'kiosk')) then
    raise exception 'FORBIDDEN';
  end if;
  update public.student_claims set show_until = null where student_id = p_student and show_until is not null;
  return '{}'::jsonb;
end $$;

create function public.kiosk_claim(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_branch(p_branch) and (public.is_staff() or public.my_role() = 'kiosk')) then raise exception 'FORBIDDEN'; end if;
  return (select jsonb_build_object('student_id', st.id, 'token', c.token,
                                    'name', coalesce(nullif(btrim(st.nickname), ''), st.first_name),
                                    'adult', public._is_adult(st.birth_date), 'show_until', c.show_until)
            from public.student_claims c join public.students st on st.id = c.student_id
           where st.branch_id = p_branch and c.used_at is null and c.expires_at > now() and c.show_until > now()
           order by c.show_until desc limit 1);
end $$;

-- สิ่งที่ผู้ปกครองเห็นก่อนยืนยัน: ไม่มีวันเกิด ไม่มีข้อมูลสุขภาพ
create function public.claim_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'FORBIDDEN'; end if;
  select jsonb_build_object('name', st.first_name || ' ' || st.last_name, 'nickname', st.nickname, 'branch', b.name,
                            'belt_rank_id', st.belt_rank_id, 'adult', public._is_adult(st.birth_date),
                            'needs_names', st.first_name_en is null or st.last_name_en is null,
                            'needs_consent', st.pdpa_consent_at is null)
    into v
    from public.student_claims c join public.students st on st.id = c.student_id join public.branches b on b.id = st.branch_id
   where c.token = p_token and c.used_at is null and c.expires_at > now() and st.anonymized_at is null;
  if v is null then raise exception 'CLAIM_INVALID'; end if;
  return v;
end $$;

create function public.claim_student(p_token text, p_details jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.student_claims%rowtype;
  st public.students%rowtype;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  g jsonb := case when jsonb_typeof(d -> 'guardian') = 'object' then d -> 'guardian' end;
  v_filled text[];
  v_consent boolean;
  v_health boolean := coalesce((d ->> 'health')::boolean, false);
  v_publish boolean := coalesce((d ->> 'publish')::boolean, false);
  v_notes text := nullif(btrim(coalesce(d ->> 'medical_notes', '')), '');
  v_version text := nullif(btrim(coalesce(d ->> 'version', '')), '');
  v_phones text[];
  v_slot smallint;
  k text;
begin
  -- บัญชีเจ้าหน้าที่เชื่อมเป็นผู้ปกครองไม่ได้ (เหมือน link_parent)
  if public.my_role() is distinct from 'customer' then raise exception 'FORBIDDEN'; end if;
  select * into c from public.student_claims where token = p_token for update;
  if c.id is null or c.used_at is not null or c.expires_at <= now() then raise exception 'CLAIM_INVALID'; end if;
  select * into st from public.students where id = c.student_id for update;
  if st.anonymized_at is not null then raise exception 'CLAIM_INVALID'; end if;
  if exists (select 1 from public.student_accounts where student_id = st.id and account_id = auth.uid()) then
    raise exception 'ALREADY_LINKED';
  end if;
  if (select count(*) from public.student_accounts where student_id = st.id) >= 2 then raise exception 'ACCOUNT_LIMIT'; end if;

  -- เติมเฉพาะช่องที่ยังว่าง
  select coalesce(array_agg(x), '{}') into v_filled
    from unnest(array['first_name_en', 'last_name_en', 'nickname', 'gender', 'height_cm', 'phone', 'emergency_name', 'emergency_phone']) x
   where to_jsonb(st) ->> x is null and btrim(coalesce(d ->> x, '')) <> '';
  if (st.first_name_en is null and not 'first_name_en' = any (v_filled))
     or (st.last_name_en is null and not 'last_name_en' = any (v_filled)) then
    raise exception 'FIELDS_REQUIRED';
  end if;
  perform public._check_contacts(st.birth_date, jsonb_build_object(
    'phone', coalesce(st.phone, d ->> 'phone'), 'emergency_name', coalesce(st.emergency_name, d ->> 'emergency_name'),
    'emergency_phone', coalesce(st.emergency_phone, d ->> 'emergency_phone'),
    'guardians', case when g is null then '[]'::jsonb else jsonb_build_array(g) end));

  v_consent := st.pdpa_consent_at is null;
  if v_consent then
    if not coalesce((d ->> 'pdpa')::boolean, false) then raise exception 'PDPA_REQUIRED'; end if;
    if v_version is null then raise exception 'BAD_INPUT'; end if;
    if v_notes is not null and not v_health then raise exception 'HEALTH_CONSENT_REQUIRED'; end if;
  else
    v_health := false; v_publish := false; v_notes := null;   -- ผู้ปกครองคนที่ 2 ไม่แก้ความยินยอมที่คนแรกให้ไว้
  end if;

  update public.students set
    first_name_en   = case when 'first_name_en' = any (v_filled) then btrim(d ->> 'first_name_en') else first_name_en end,
    last_name_en    = case when 'last_name_en' = any (v_filled) then btrim(d ->> 'last_name_en') else last_name_en end,
    nickname        = case when 'nickname' = any (v_filled) then btrim(d ->> 'nickname') else nickname end,
    gender          = case when 'gender' = any (v_filled) then btrim(d ->> 'gender') else gender end,
    height_cm       = case when 'height_cm' = any (v_filled) then (d ->> 'height_cm')::numeric else height_cm end,
    phone           = case when 'phone' = any (v_filled) then btrim(d ->> 'phone') else phone end,
    emergency_name  = case when 'emergency_name' = any (v_filled) then btrim(d ->> 'emergency_name') else emergency_name end,
    emergency_phone = case when 'emergency_phone' = any (v_filled) then btrim(d ->> 'emergency_phone') else emergency_phone end,
    pdpa_consent_at = coalesce(pdpa_consent_at, now()),
    health_consent_at = case when v_health then now() else health_consent_at end,
    medical_notes   = coalesce(v_notes, medical_notes),
    publish_consent = publish_consent or v_publish
   where id = st.id;
  if v_consent then
    foreach k in array array['pdpa', 'health', 'publish'] loop
      -- ไม่ติ๊ก = ไม่ยินยอม เว้นแต่เจ้าหน้าที่บันทึกจากเอกสารไว้ก่อนแล้ว
      if (k = 'pdpa') or (k = 'health' and v_health) or (k = 'publish' and v_publish)
         or not exists (select 1 from public.consent_log where student_id = st.id and kind = k) then
        insert into public.consent_log (student_id, kind, granted, version, given_by)
        values (st.id, k, case k when 'pdpa' then true when 'health' then v_health else v_publish end, v_version, auth.uid());
      end if;
    end loop;
  end if;

  -- ผู้ปกครองที่โรงเรียนมีเบอร์อยู่แล้ว = แถวเดิม · ไม่มี = เพิ่มในช่องที่ว่าง
  if g is not null and btrim(coalesce(g ->> 'full_name', '')) <> '' then
    v_phones := array(select regexp_replace(x, '\D', '', 'g') from jsonb_array_elements_text(coalesce(g -> 'phones', '[]'::jsonb)) x
                       where regexp_replace(x, '\D', '', 'g') <> '' limit 3);
    if exists (select 1 from public.guardians where student_id = st.id and phones && v_phones) then
      update public.guardians set account_id = auth.uid() where student_id = st.id and phones && v_phones and account_id is null;
    elsif cardinality(v_phones) > 0 then
      select min(s) into v_slot from generate_series(1, 2) s
       where not exists (select 1 from public.guardians where student_id = st.id and sort_order = s);
      if v_slot is not null then
        insert into public.guardians (student_id, account_id, full_name, relation, phones, sort_order)
        values (st.id, auth.uid(), btrim(g ->> 'full_name'), btrim(g ->> 'relation'), v_phones, v_slot);
        v_filled := array_append(v_filled, 'guardian');
      end if;
    end if;
  end if;

  insert into public.student_accounts (student_id, account_id) values (st.id, auth.uid());
  update public.student_claims set used_at = now(), used_by = auth.uid(), show_until = null, filled = v_filled where id = c.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (st.branch_id, auth.uid(), 'claim_student', 'students', st.id,
            jsonb_build_object('account_id', auth.uid(), 'filled', to_jsonb(v_filled)));
  return jsonb_build_object('student_id', st.id);
end $$;

-- ยกเลิกการเชื่อมบัญชี · สแกนผิดคน = ลบสิ่งที่บัญชีนั้นกรอกและถอนความยินยอมที่บัญชีนั้นให้ไว้
create function public.unlink_parent(p_student uuid, p_account uuid, p_wrong_person boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  v_filled text[];
  k text;
  l public.consent_log%rowtype;
begin
  select * into st from public.students where id = p_student for update;
  if st.id is null or not (public.is_staff() and public.has_branch(st.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'REASON_REQUIRED'; end if;
  delete from public.student_accounts where student_id = st.id and account_id = p_account;
  if not found then raise exception 'NOT_LINKED'; end if;

  if coalesce(p_wrong_person, false) then
    select coalesce(array_agg(x), '{}') into v_filled from public.student_claims c, unnest(c.filled) x
     where c.student_id = st.id and c.used_by = p_account;
    update public.students set
      first_name_en   = case when 'first_name_en' = any (v_filled) then null else first_name_en end,
      last_name_en    = case when 'last_name_en' = any (v_filled) then null else last_name_en end,
      nickname        = case when 'nickname' = any (v_filled) then null else nickname end,
      gender          = case when 'gender' = any (v_filled) then null else gender end,
      height_cm       = case when 'height_cm' = any (v_filled) then null else height_cm end,
      phone           = case when 'phone' = any (v_filled) then null else phone end,
      emergency_name  = case when 'emergency_name' = any (v_filled) then null else emergency_name end,
      emergency_phone = case when 'emergency_phone' = any (v_filled) then null else emergency_phone end
     where id = st.id;
    if 'guardian' = any (v_filled) then
      delete from public.guardians where student_id = st.id and account_id = p_account;
    end if;
    foreach k in array array['pdpa', 'health', 'publish'] loop
      select * into l from public.consent_log where student_id = st.id and kind = k order by id desc limit 1;
      if l.granted and l.given_by = p_account then
        insert into public.consent_log (student_id, kind, granted, version, note, given_by)
        values (st.id, k, false, l.version, 'ยกเลิกการเชื่อมบัญชี: ' || btrim(p_reason), auth.uid());
        update public.students set
          pdpa_consent_at   = case when k = 'pdpa' then null else pdpa_consent_at end,
          health_consent_at = case when k = 'health' then null else health_consent_at end,
          medical_notes     = case when k = 'health' then null else medical_notes end,
          publish_consent   = case when k = 'publish' then false else publish_consent end
         where id = st.id;
        if k = 'health' then
          update public.registrations set payload = payload - 'medical_notes' where student_id = st.id and payload ? 'medical_notes';
        end if;
      end if;
    end loop;
  end if;
  update public.guardians set account_id = null where student_id = st.id and account_id = p_account;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (st.branch_id, auth.uid(), 'unlink_parent', 'students', st.id,
            jsonb_build_object('account_id', p_account, 'wrong_person', coalesce(p_wrong_person, false), 'reason', btrim(p_reason)));
  return '{}'::jsonb;
end $$;

-- ============================================================
-- 10. ย้ายนักเรียนไปอีกสาขา (S-011 · Spec v1 สาขา · ข้อ 139)
-- ============================================================
create function public.move_student(p_student uuid, p_branch uuid, p_with_packages boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st public.students%rowtype;
  v_today date := public.bkk_today();
  v_pkgs uuid[];
  n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into st from public.students where id = p_student for update;
  if st.id is null or not exists (select 1 from public.branches where id = p_branch) then raise exception 'FORBIDDEN'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'REASON_REQUIRED'; end if;
  if st.branch_id = p_branch then raise exception 'SAME_BRANCH'; end if;
  if exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
              where i.student_id = st.id and o.status = 'pending_review') then
    raise exception 'ORDER_PENDING';
  end if;

  -- แพ็กเกจที่ยังใช้ได้: ปกติต้องเรียนให้หมดก่อน · กรณีพิเศษย้ายทั้งคอร์ส
  select array_agg(x.id) into v_pkgs from (
    select id from public.student_packages
     where student_id = st.id and branch_id = st.branch_id and status = 'active'
       and (expires_on is null or expires_on >= v_today) and (starts_on is not null or must_start_by >= v_today)
       and (sessions_total is null or sessions_used < sessions_total + bonus_sessions)
       for update) x;
  if v_pkgs is not null then
    if not coalesce(p_with_packages, false) then raise exception 'PACKAGE_ACTIVE'; end if;
    if exists (select 1 from public.student_packages where id = any (v_pkgs) and not public.branch_teaches(p_branch, class_types)) then
      raise exception 'CLASS_TYPE_UNAVAILABLE';
    end if;
    update public.student_packages set branch_id = p_branch where id = any (v_pkgs);
  end if;

  update public.bookings b set status = 'cancelled' from public.class_sessions cs
   where cs.id = b.class_session_id and b.student_id = st.id and b.status = 'booked' and cs.class_date >= v_today;
  get diagnostics n = row_count;
  update public.student_claims set show_until = null where student_id = st.id and show_until is not null;
  update public.students set branch_id = p_branch where id = st.id;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'move_student', 'students', st.id,
            jsonb_build_object('from_branch', st.branch_id, 'to_branch', p_branch, 'reason', btrim(p_reason),
                               'cancelled', n, 'moved_packages', coalesce(cardinality(v_pkgs), 0)));
  return jsonb_build_object('cancelled', n, 'packages', coalesce(cardinality(v_pkgs), 0));
end $$;

-- รายชื่อคลาสเก่าของสาขาเดิมต้องนับคนที่ย้ายไปแล้วด้วย (เห็นแถวการจองและเช็คชื่อ ไม่เห็นข้อมูลนักเรียน)
drop policy bookings_read on public.bookings;
create policy bookings_read on public.bookings for select to authenticated
  using (public.owns_student(student_id) or public.staff_sees_student(student_id) or (public.is_staff() and public.has_branch(branch_id)));
drop policy attendances_read on public.attendances;
create policy attendances_read on public.attendances for select to authenticated
  using (public.owns_student(student_id) or public.staff_sees_student(student_id) or (public.is_staff() and public.has_branch(branch_id)));

-- ============================================================
-- 11. สิทธิ์
-- ============================================================
revoke execute on function public.schedule_kind_changed(), public.session_kind_guard(), public.registrations_contacts(),
  public._is_adult(date), public._check_contacts(date, jsonb), public._import_rows(uuid, jsonb, boolean)
  from public, anon, authenticated;
revoke execute on function
  public.branch_teaches(uuid, public.class_type[]), public.branch_templates(uuid), public.package_blocked_by(uuid, date),
  public.add_old_student(uuid, jsonb), public.open_student_claim(uuid), public.hide_student_claim(uuid), public.kiosk_claim(uuid),
  public.claim_info(text), public.claim_student(text, jsonb), public.unlink_parent(uuid, uuid, boolean, text),
  public.move_student(uuid, uuid, boolean, text)
  from public, anon;
grant execute on function
  public.branch_teaches(uuid, public.class_type[]), public.branch_templates(uuid), public.package_blocked_by(uuid, date),
  public.add_old_student(uuid, jsonb), public.open_student_claim(uuid), public.hide_student_claim(uuid), public.kiosk_claim(uuid),
  public.claim_info(text), public.claim_student(text, jsonb), public.unlink_parent(uuid, uuid, boolean, text),
  public.move_student(uuid, uuid, boolean, text)
  to authenticated;
