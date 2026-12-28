-- MVP3c รอบ 2: การลาและสิทธิ์ชดเชย · สัญญางาน docs/mvp3c/contracts.md · ทดสอบใน tests/mvp3c_leave_test.sql
--   สิทธิ์ที่ "กันครั้ง" = ยังไม่ถูกยกเลิก ยังไม่ได้จองคลาสชดเชย และการจองเดิมยังไม่ถูกนับว่าเสีย
--   หมดเขตแล้วยังไม่ใช้ → งานกลางคืนตั้ง forfeited ให้การจองเดิม (นับเป็นครั้งที่เสียครั้งเดียว)

alter table public.bookings add column left_at timestamptz, add column left_by uuid references public.profiles(id);

create table public.makeup_rights (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  student_id uuid not null references public.students(id),
  package_id uuid not null references public.student_packages(id),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  source text not null check (source in ('leave', 'closure', 'exam_day', 'staff')),
  reason text,
  granted_by uuid references public.profiles(id),
  makeup_booking_id uuid references public.bookings(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index makeup_rights_one_per_booking on public.makeup_rights (booking_id) where revoked_at is null;
create index on public.makeup_rights (package_id);
create index on public.makeup_rights (student_id);
create index on public.makeup_rights (makeup_booking_id);
alter table public.makeup_rights enable row level security;
create policy makeup_rights_read on public.makeup_rights for select to authenticated
  using (public.owns_student(student_id) or (public.is_staff() and public.has_branch(branch_id)));

-- ขาด = เสียครั้ง (ยกเว้นคลาสที่ยกเลิก/วันหยุด) · กลับเป็นจอง/มาเรียน = คืน · cancelled ใช้ค่าที่ผู้เรียกตั้ง (ลา)
create or replace function public._booking_forfeit() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status in ('booked', 'attended') then
    new.forfeited := false;
  elsif new.status = 'absent' and old.status <> 'absent' then
    new.forfeited := new.student_package_id is not null and exists (
      select 1 from public.class_sessions cs
       where cs.id = new.class_session_id and not cs.cancelled
         and not exists (select 1 from public.holidays h
                          where h.holiday_date = cs.class_date and (h.branch_id is null or h.branch_id = cs.branch_id)));
  end if;
  return new;
end $$;

-- คลาสชดเชยที่ถูกยกเลิกโดยไม่ได้ลา (ครูแก้ · ย้ายสาขา · ยกเลิกใบเสร็จ) → สิทธิ์กลับมา
create function public._free_makeup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.makeup_rights set makeup_booking_id = null where makeup_booking_id = new.id;
  return null;
end $$;
create trigger free_makeup after update of status on public.bookings
  for each row when (new.status = 'cancelled' and old.status <> 'cancelled' and old.is_makeup and new.left_at is null)
  execute function public._free_makeup();

-- ย้ายสาขา: สิทธิ์ตามแพ็กเกจไปสาขาใหม่ ไม่งั้นครูสาขาใหม่มองไม่เห็น
create function public._rights_follow_package() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.makeup_rights set branch_id = new.branch_id where package_id = new.id;
  return null;
end $$;
create trigger rights_follow_package after update of branch_id on public.student_packages
  for each row when (new.branch_id <> old.branch_id) execute function public._rights_follow_package();

create or replace function public._package_left(p_package uuid) returns int
language sql stable security definer set search_path = public as $$
  select p.sessions_total + p.bonus_sessions - p.sessions_used - p.sessions_lost
         - (select count(*) from public.bookings b where b.student_package_id = p.id and b.status = 'booked')::int
         - (select count(*) from public.makeup_rights r join public.bookings b on b.id = r.booking_id
             where r.package_id = p.id and r.revoked_at is null and r.makeup_booking_id is null and not b.forfeited)::int
    from public.student_packages p where p.id = p_package
$$;

-- ช่วง 30 วันที่เท่าไรของแพ็ก (แพ็ก 30 วันมีช่วงเดียว)
create function public._right_block(p public.student_packages, p_date date, p_first date) returns int
language sql immutable set search_path = public as $$
  select greatest(0, least((p_date - p_first) / 30, (p.duration_days + 29) / 30 - 1))
$$;

-- วันสุดท้ายที่ใช้สิทธิ์ได้ · p_without = การจองที่กำลังจะลา (คิดเหมือนลาไปแล้ว)
create function public._right_deadline(p_package uuid, p_date date, p_source text, p_without uuid) returns date
language plpgsql stable security definer set search_path = public as $$
declare
  pk public.student_packages%rowtype;
  v_first date;
  v_end date;
begin
  select * into pk from public.student_packages where id = p_package;
  v_first := coalesce(pk.starts_on,
    (select min(cs.class_date) from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
      where b.student_package_id = pk.id and b.status in ('booked', 'attended') and b.id is distinct from p_without), p_date);
  v_end := coalesce(pk.expires_on, v_first + pk.duration_days - 1);
  if p_source in ('closure', 'exam_day') then return v_end + 14; end if;
  if pk.duration_days > 30 then
    v_end := least(v_end, v_first + 30 * (public._right_block(pk, p_date, v_first) + 1) - 1);
  end if;
  return v_end + 7;
end $$;

create function public._booking_deadline(p_right public.makeup_rights) returns date
language sql stable security definer set search_path = public as $$
  select public._right_deadline(p_right.package_id, cs.class_date, p_right.source, p_right.booking_id)
    from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id where b.id = p_right.booking_id
$$;

-- คลาสชดเชยที่เช็คชื่อได้แม้แพ็กหมดอายุแล้ว
create function public._makeup_live(p_booking uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.makeup_rights r join public.student_packages p on p.id = r.package_id
                  where r.makeup_booking_id = p_booking and r.revoked_at is null and p.status <> 'void'
                    and p_day <= public._booking_deadline(r))
$$;

create function public.take_leave(p_booking uuid, p_commit boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings%rowtype;
  pk public.student_packages%rowtype;
  v_date date;
  v_first date;
  v_out text;
  v_deadline date;
  v_left int;
begin
  select * into b from public.bookings where id = p_booking;
  if b.id is null or not (public.owns_student(b.student_id) or (public.is_staff() and public.has_branch(b.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  -- ล็อกแพ็กก่อน: ลาพร้อมกันสองคลาสต้องไม่ได้โควตาเดียวกันทั้งคู่
  select * into pk from public.student_packages where id = b.student_package_id for update;
  select * into b from public.bookings where id = p_booking for update;
  if b.status <> 'booked' then raise exception 'NOT_BOOKED'; end if;
  if pk.id is null or pk.status = 'void' then raise exception 'NOT_ALLOWED'; end if;
  select class_date into v_date from public.class_sessions where id = b.class_session_id;
  if v_date - public.bkk_today() < 2 then raise exception 'TOO_LATE'; end if;

  if pk.sessions_total is null then
    v_out := 'free';
  elsif b.is_makeup then
    v_out := 'lost';
  else
    v_first := coalesce(pk.starts_on,
      (select min(cs.class_date) from public.bookings x join public.class_sessions cs on cs.id = x.class_session_id
        where x.student_package_id = pk.id and x.status in ('booked', 'attended') and x.id <> b.id), v_date);
    -- โควตา: ช่วงละ 1 ครั้ง รวมไม่เกิน makeup_allowed (นับเฉพาะสิทธิ์จากการลา)
    if (select count(*) from public.makeup_rights r
         where r.package_id = pk.id and r.source = 'leave' and r.revoked_at is null) < pk.makeup_allowed
       and not exists (select 1 from public.makeup_rights r join public.bookings x on x.id = r.booking_id
                         join public.class_sessions cs on cs.id = x.class_session_id
                        where r.package_id = pk.id and r.source = 'leave' and r.revoked_at is null
                          and public._right_block(pk, cs.class_date, v_first) = public._right_block(pk, v_date, v_first)) then
      v_out := 'right';
      v_deadline := public._right_deadline(pk.id, v_date, 'leave', b.id);
    else
      v_out := 'lost';
    end if;
  end if;
  v_left := pk.sessions_total + pk.bonus_sessions - pk.sessions_used - pk.sessions_lost
            - case when v_out = 'lost' then 1 else 0 end;

  if p_commit then
    update public.bookings set status = 'cancelled', forfeited = (v_out = 'lost'), left_at = now(), left_by = auth.uid()
     where id = b.id;
    if v_out = 'right' then
      insert into public.makeup_rights (branch_id, student_id, package_id, booking_id, source)
        values (pk.branch_id, b.student_id, pk.id, b.id, 'leave');
    end if;
    insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
      values (b.branch_id, auth.uid(), 'leave', 'bookings', b.id, jsonb_build_object('outcome', v_out));
  end if;
  return jsonb_build_object('outcome', v_out, 'deadline', v_deadline, 'left', v_left,
                            'total', pk.sessions_total + pk.bonus_sessions);
end $$;

-- ครู/admin ให้สิทธิ์ (ลากะทันหัน ข้อ 84) · ไม่กินโควตาลา
create function public.grant_makeup(p_booking uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings%rowtype;
  pk public.student_packages%rowtype;
  v_date date;
  v_deadline date;
begin
  select * into b from public.bookings where id = p_booking;
  if b.id is null or not (public.is_staff() and public.has_branch(b.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select * into pk from public.student_packages where id = b.student_package_id for update;
  select * into b from public.bookings where id = p_booking for update;
  if exists (select 1 from public.makeup_rights where booking_id = b.id and revoked_at is null) then
    raise exception 'ALREADY_GRANTED';
  end if;
  -- ได้เฉพาะคลาสที่ยังจองอยู่ หรือที่ถูกนับว่าเสียไปแล้ว (การขาดเก่าที่ไม่เคยหักจะกลายเป็นหัก)
  if pk.id is null or pk.status = 'void' or pk.sessions_total is null or b.is_makeup
     or not (b.status = 'booked' or b.forfeited) then
    raise exception 'NOT_ALLOWED';
  end if;
  select class_date into v_date from public.class_sessions where id = b.class_session_id;
  v_deadline := public._right_deadline(pk.id, v_date, 'staff', b.id);
  if v_deadline < public.bkk_today() then raise exception 'RIGHT_EXPIRED'; end if;

  if b.status = 'booked' then
    update public.bookings set status = 'cancelled', left_at = now(), left_by = auth.uid() where id = b.id;
  else
    update public.bookings set forfeited = false where id = b.id;
  end if;
  insert into public.makeup_rights (branch_id, student_id, package_id, booking_id, source, reason, granted_by)
    values (pk.branch_id, b.student_id, pk.id, b.id, 'staff', btrim(p_reason), auth.uid());
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (b.branch_id, auth.uid(), 'grant_makeup', 'bookings', b.id, jsonb_build_object('reason', btrim(p_reason)));
  return jsonb_build_object('deadline', v_deadline);
end $$;

-- คลาสที่ใช้สิทธิ์นี้ได้ (ไม่ตรวจที่ว่าง) · ข้อ 6, 29, 69, 72, 75
create function public._makeup_sessions(p_right uuid) returns setof public.class_sessions
language plpgsql stable security definer set search_path = public as $$
declare
  r public.makeup_rights%rowtype;
  pk public.student_packages%rowtype;
  v_birth date;
  v_first date;
begin
  select * into r from public.makeup_rights where id = p_right;
  select * into pk from public.student_packages where id = r.package_id;
  select birth_date into v_birth from public.students where id = r.student_id;
  v_first := public._package_first_day(pk.id);
  return query
  select cs.* from public.class_sessions cs
   where cs.branch_id = pk.branch_id and not cs.cancelled and cs.class_type = any (pk.class_types)
     and cs.class_date between public.bkk_today() and least(public._booking_deadline(r), public.bkk_today() + 27)
     -- เลือกแล้วเปลี่ยนเองไม่ได้: ผู้ปกครองต้องไม่เห็นคลาสของวันนี้ที่เริ่มไปแล้ว (ครูยังเลือกได้ เพื่อเช็คชื่อ)
     and (public.is_staff() or cs.class_date > public.bkk_today()
          or cs.starts_at > (now() at time zone 'Asia/Bangkok')::time)
     and not coalesce(cs.schedule_id = any (pk.regular_schedules), false)
     and public._age_fits(public._age_on(v_birth, coalesce(v_first, cs.class_date)), cs.age_min, cs.age_max)
     and not exists (select 1 from public.holidays h where h.holiday_date = cs.class_date
                       and (h.branch_id is null or h.branch_id = cs.branch_id))
     and not exists (select 1 from public.bookings x where x.student_id = r.student_id and x.class_session_id = cs.id
                       and (x.status <> 'cancelled' or x.left_at is not null))
     and not exists (select 1 from public.bookings x join public.class_sessions o on o.id = x.class_session_id
                      where x.student_id = r.student_id and x.status <> 'cancelled' and not o.cancelled
                        and o.class_date = cs.class_date and o.starts_at < cs.ends_at and cs.starts_at < o.ends_at);
end $$;

-- สิทธิ์นี้ยังใช้ได้ไหม (ใช้ร่วมกันระหว่างดูตัวเลือกกับจอง)
create function public._open_right(p_right uuid) returns public.makeup_rights
language plpgsql stable security definer set search_path = public as $$
declare r public.makeup_rights%rowtype;
begin
  select * into r from public.makeup_rights where id = p_right;
  if r.id is null or not (public.owns_student(r.student_id) or (public.is_staff() and public.has_branch(r.branch_id))) then
    raise exception 'FORBIDDEN';
  end if;
  if r.revoked_at is not null or exists (select 1 from public.student_packages where id = r.package_id and status = 'void') then
    raise exception 'NOT_ALLOWED';
  end if;
  if r.makeup_booking_id is not null then raise exception 'RIGHT_USED'; end if;
  if public._booking_deadline(r) < public.bkk_today()
     or exists (select 1 from public.bookings where id = r.booking_id and forfeited) then
    raise exception 'RIGHT_EXPIRED';
  end if;
  return r;
end $$;

create function public.makeup_options(p_right uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._open_right(p_right);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'class_date', s.class_date, 'starts_at', s.starts_at,
             'ends_at', s.ends_at, 'class_type', s.class_type,
             'free', s.capacity - (select count(*) from public.bookings b
                                    where b.class_session_id = s.id and b.status <> 'cancelled'))
             order by s.class_date, s.starts_at)
      from public._makeup_sessions(p_right) s), '[]'::jsonb);
end $$;

create function public.book_makeup(p_right uuid, p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.makeup_rights%rowtype;
  s public.class_sessions%rowtype;
  v_staff boolean;
  v_id uuid;
begin
  r := public._open_right(p_right);
  perform 1 from public.student_packages where id = r.package_id for update;
  perform 1 from public.students where id = r.student_id for update;
  r := public._open_right(p_right);   -- ตรวจซ้ำหลังล็อก
  select * into s from public.class_sessions where id = p_session for update;
  if not exists (select 1 from public._makeup_sessions(p_right) x where x.id = p_session) then
    raise exception 'SESSION_UNAVAILABLE';
  end if;
  v_staff := public.is_staff() and public.has_branch(r.branch_id);
  if not v_staff and s.capacity is not null
     and (select count(*) from public.bookings b where b.class_session_id = s.id and b.status <> 'cancelled') >= s.capacity then
    raise exception 'CLASS_FULL';
  end if;

  update public.bookings set status = 'booked', student_package_id = r.package_id, is_makeup = true,
         makeup_for_booking_id = r.booking_id, created_by = auth.uid(), created_at = now()
   where student_id = r.student_id and class_session_id = s.id and status = 'cancelled'
  returning id into v_id;
  if v_id is null then
    insert into public.bookings (branch_id, student_id, student_package_id, class_session_id, is_makeup,
                                 makeup_for_booking_id, created_by)
      values (r.branch_id, r.student_id, r.package_id, s.id, true, r.booking_id, auth.uid())
      returning id into v_id;
  end if;
  update public.makeup_rights set makeup_booking_id = v_id where id = r.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (r.branch_id, auth.uid(), 'book_makeup', 'bookings', v_id, jsonb_build_object('right', r.id));
  return jsonb_build_object('booking_id', v_id);
end $$;

create function public.makeup_list(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_staff boolean;
begin
  v_staff := public.is_staff() and public.staff_sees_student(p_student);
  if not (v_staff or public.owns_student(p_student)) then raise exception 'FORBIDDEN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'booking_id', r.booking_id, 'package_id', r.package_id, 'source', r.source,
             'reason', r.reason, 'granted_by', (select full_name from public.profiles where id = r.granted_by),
             'class_date', cs.class_date, 'starts_at', cs.starts_at, 'deadline', public._booking_deadline(r),
             'used_date', (select s2.class_date from public.bookings m join public.class_sessions s2 on s2.id = m.class_session_id
                            where m.id = r.makeup_booking_id),
             'state', case when r.makeup_booking_id is not null then 'used'
                           when b.forfeited or public._booking_deadline(r) < public.bkk_today() then 'expired'
                           else 'open' end)
           order by r.created_at desc, cs.class_date desc)
      from public.makeup_rights r
      join public.bookings b on b.id = r.booking_id
      join public.class_sessions cs on cs.id = b.class_session_id
     where r.student_id = p_student and r.revoked_at is null
       and (not v_staff or public.has_branch(r.branch_id))), '[]'::jsonb);
end $$;

-- ฟังก์ชันเดิมที่ต้องรู้จักการลา
create or replace function public._book_sessions(p_package uuid, p_sessions uuid[]) returns jsonb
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
  -- ล็อกนักเรียนด้วย: กฎเวลาทับนับข้ามแพ็ก คำขอสองแพ็กพร้อมกันต้องรอกัน
  perform 1 from public.students where id = pk.student_id for update;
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

  -- คลาสที่ลาแล้วจองกลับเข้าไปไม่ได้
  if exists (select 1 from public.bookings b where b.student_id = pk.student_id and b.class_session_id = any (v_ids)
               and b.status = 'cancelled' and b.left_at is not null) then
    raise exception 'ON_LEAVE';
  end if;

  select min(class_date), max(class_date) into v_min, v_max from public.class_sessions where id = any (v_ids);
  if pk.expires_on is not null then
    if v_max > pk.expires_on then raise exception 'OUT_OF_WINDOW'; end if;
  else
    select least(v_min, min(cs.class_date)), greatest(v_max, max(cs.class_date)) into v_min, v_max
      from public.bookings b join public.class_sessions cs on cs.id = b.class_session_id
     where b.student_package_id = pk.id and b.status in ('booked', 'attended') and not b.is_makeup;
    if v_max > v_min + pk.duration_days - 1 or v_min > pk.must_start_by then raise exception 'OUT_OF_WINDOW'; end if;
  end if;

  if pk.sessions_total is not null then
    if cardinality(v_ids) > public._package_left(pk.id) then
      raise exception 'TOO_MANY';
    end if;
  end if;

  -- วันละหลายคลาสได้ แต่เวลาต้องไม่ทับกัน (นับต่อนักเรียน ข้ามแพ็ก) ต่อกันพอดีได้
  if exists (
    select 1 from public.class_sessions n
      join public.class_sessions o on o.id <> n.id and o.class_date = n.class_date
           and not o.cancelled and n.starts_at < o.ends_at and o.starts_at < n.ends_at
     where n.id = any (v_ids)
       and (o.id = any (v_ids) or exists (select 1 from public.bookings b where b.class_session_id = o.id
              and b.student_id = pk.student_id and b.status <> 'cancelled'))
  ) then raise exception 'TIME_OVERLAP'; end if;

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

  update public.bookings set status = 'booked', student_package_id = pk.id, is_makeup = false, makeup_for_booking_id = null, created_by = auth.uid(), created_at = now()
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
    select d::date as dd, cs.id as sid, cs.starts_at as st, cs.ends_at as en, cs.capacity as cap, se.id as sess, se.cancelled as canc,
           (select count(*) from public.bookings b where b.class_session_id = se.id and b.status <> 'cancelled')::int as cnt,
           -- ข้ามคลาสที่จองไว้แล้ว หรือนักเรียนมีคลาสอื่นที่เวลาทับในวันนั้น ไม่นับที่กำลังจะถูกย้าย
           exists (select 1 from public.bookings b join public.class_sessions s2 on s2.id = b.class_session_id
                    where b.student_id = pk.student_id and (b.status <> 'cancelled' or (b.left_at is not null and s2.id = se.id))
                      and (s2.id = se.id or (s2.class_date = d::date and not s2.cancelled and s2.starts_at < cs.ends_at and cs.starts_at < s2.ends_at))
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

create or replace function public.bookable_sessions(p_package uuid) returns jsonb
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
  if public._package_mode(pk) = 'staff' then raise exception 'NOT_SINGLE'; end if;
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
                 else public._package_left(pk.id) end,
    'booked', v_booked,
    -- คลาสของสัปดาห์นี้ที่ผ่านไปแล้ว: ไม่อยู่ในรายการ แต่ยังนับในเพดานต่อสัปดาห์
    'earlier', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'class_date', o.class_date, 'starts_at', o.starts_at, 'ends_at', o.ends_at)
                       order by o.class_date, o.starts_at)
        from public.bookings b join public.class_sessions o on o.id = b.class_session_id
       where b.student_package_id = pk.id and b.status <> 'cancelled' and not b.is_makeup
         and o.class_date >= date_trunc('week', v_today::timestamp)::date and o.class_date < v_today), '[]'::jsonb),
    'last_day', case when v_first is null and pk.expires_on is null then null else v_last end,
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'class_date', s.class_date, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
                                          'class_type', s.class_type, 'age_min', s.age_min, 'age_max', s.age_max,
                                          'mine', s.mine, 'full', s.cap is not null and s.cnt >= s.cap, 'clash', s.clash)
                       order by s.class_date, s.starts_at)
        from (select cs.*, cs.capacity as cap,
                     (select count(*) from public.bookings b where b.class_session_id = cs.id and b.status <> 'cancelled') as cnt,
                     exists (select 1 from public.bookings b where b.class_session_id = cs.id and b.student_package_id = pk.id
                               and b.status <> 'cancelled') as mine,
                     exists (select 1 from public.bookings b join public.class_sessions o on o.id = b.class_session_id
                              where b.student_id = pk.student_id and b.status <> 'cancelled' and not o.cancelled
                                and o.class_date = cs.class_date and o.starts_at < cs.ends_at and cs.starts_at < o.ends_at) as clash
                from public.class_sessions cs
               where cs.branch_id = pk.branch_id and not cs.cancelled and cs.class_type = any (pk.class_types)
                 and cs.class_date between v_today and least(v_last, v_today + 27)) s
       -- คลาสที่จองแล้วต้องอยู่ในรายการเสมอ ไม่งั้นจอนับเพดานต่อสัปดาห์ขาด
       where (s.mine or public._own_regular(pk, s.schedule_id)
          or public._age_fits(public._age_on(v_birth, coalesce(v_first, s.class_date)), s.age_min, s.age_max))
         and not exists (select 1 from public.bookings b where b.class_session_id = s.id and b.student_id = pk.student_id
                           and b.status = 'cancelled' and b.left_at is not null)),
      '[]'::jsonb));
end $$;

create or replace function public.choose_regular_classes(p_package uuid, p_schedules uuid[], p_first date, p_commit boolean) returns jsonb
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

  v_left := public._package_left(pk.id);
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

  select * into v_student from public.students where code = p_barcode and branch_id = p_branch;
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
      elsif (v_pkg.status <> 'active'
         or (v_pkg.expires_on is not null and v_pkg.expires_on < v_day)
         or (v_pkg.starts_on is null and v_pkg.must_start_by < v_day))
         and not (v_booking.is_makeup and public._makeup_live(v_booking.id, v_day)) then
        v_problem := 'แพ็กเกจหมดอายุ';
      elsif v_pkg.sessions_total is not null and v_pkg.sessions_used + v_pkg.sessions_lost >= v_pkg.sessions_total + v_pkg.bonus_sessions then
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
                      else v_pkg.sessions_total + v_pkg.bonus_sessions - v_pkg.sessions_used - v_pkg.sessions_lost - 1 end);
end $$;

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

  -- MVP3b: คลาส 4 สัปดาห์ข้างหน้าของทุกสาขา ให้ผู้ปกครองเลือกได้ (ปุ่มของแอดมินยังใช้ได้)
  for b in select id from public.branches loop
    perform public._generate_sessions(b.id, p_today, p_today + 27);
  end loop;

  -- S-010: บอก app_health ว่างานทุกคืนทำงานแล้ว และล้างข้อผิดพลาดเก่า
  delete from public.app_errors where created_at < now() - interval '30 days';
  insert into public.job_runs (job, ran_at) values ('nightly', now()) on conflict (job) do update set ran_at = excluded.ran_at;
end $$;

create or replace function public.follow_up_list(p_branch uuid default null) returns table (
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
           (select max(cs.class_date) from public.bookings bk join public.class_sessions cs on cs.id = bk.class_session_id
             where bk.student_id = st.id and bk.left_at is not null and cs.class_date <= v_today) as last_leave,
           (select max(a.scanned_at) from public.attendances a
             where a.student_id = st.id and a.voided_at is null and not a.is_trial) as last_att_at,
           -- ยอดยกมาจากระบบเดิม: วันจ่ายย้อนหลังตามวันหมดอายุ จึงนับจากวันที่นำเข้า
           (select min(case when p.carried_over then greatest(p.paid_on, (p.created_at at time zone 'Asia/Bangkok')::date) else p.paid_on end)
              from public.student_packages p
             where p.student_id = st.id and p.status = 'active'
               and not (p.expires_on is not null and p.expires_on < v_today)
               and not (p.starts_on is null and p.must_start_by < v_today)
               and (p.sessions_total is null or p.sessions_used + p.sessions_lost < p.sessions_total + p.bonus_sessions)) as running_paid,
           (select max(case when p.sessions_total is not null and p.sessions_used + p.sessions_lost >= p.sessions_total + p.bonus_sessions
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
           case when x.running_paid is not null then greatest(x.last_att, x.running_paid, x.last_leave) else x.ended end as snc
      from base x
     where (x.running_paid is not null and greatest(x.last_att, x.running_paid, x.last_leave) <= v_today - 14)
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

revoke execute on function public._free_makeup(), public._rights_follow_package(), public._package_left(uuid),
  public._right_block(public.student_packages, date, date), public._right_deadline(uuid, date, text, uuid),
  public._booking_deadline(public.makeup_rights), public._makeup_live(uuid, date), public._makeup_sessions(uuid),
  public._open_right(uuid) from public, anon, authenticated;
revoke execute on function public.take_leave(uuid, boolean), public.grant_makeup(uuid, text), public.makeup_options(uuid),
  public.book_makeup(uuid, uuid), public.makeup_list(uuid) from public, anon;
grant execute on function public.take_leave(uuid, boolean), public.grant_makeup(uuid, text), public.makeup_options(uuid),
  public.book_makeup(uuid, uuid), public.makeup_list(uuid) to authenticated;
