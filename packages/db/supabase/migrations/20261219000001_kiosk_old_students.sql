-- นักเรียนเดิมที่คีออส (#117) · คำถาม Story ข้อ 163–170 · สัญญางาน docs/kiosk-old-student/contracts.md
-- ครู/เครื่องเช็คชื่อใส่แค่ชื่อ → QR ให้ผู้ปกครองกรอกใบสมัคร → เข้าคิวอนุมัติ → ครูใส่สายและยอดยกมาตอนอนุมัติ

-- สวิตช์รายสาขา (เจ้าของตั้ง) · ปิด = เพิ่มใหม่และออก QR ใหม่ไม่ได้ · QR ที่ออกไปแล้วใช้ได้จนหมดอายุ (ข้อ 169)
alter table public.branch_settings add column old_student_kiosk_enabled boolean not null default false;
alter table public.registrations add column old_student boolean not null default false;

create table public.old_student_invites (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  first_name text not null,
  last_name text not null,
  token text not null unique,
  expires_at timestamptz not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  registration_id uuid references public.registrations(id)
);
create index on public.old_student_invites (branch_id, created_at);
alter table public.old_student_invites enable row level security;   -- ไม่มี policy: ใช้ผ่านฟังก์ชันเท่านั้น

-- ============================================================
-- ตัวช่วย
-- ============================================================
-- เที่ยงคืนถัดไปตามเวลาไทย (ข้อ 166)
create function public._bkk_next_midnight(p_at timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select (((p_at at time zone 'Asia/Bangkok')::date + 1)::timestamp) at time zone 'Asia/Bangkok'
$$;

create function public._kiosk_guard(p_branch uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_branch is null or not coalesce(public.has_branch(p_branch) and (public.is_staff() or public.my_role() = 'kiosk'), false) then
    raise exception 'FORBIDDEN';
  end if;
end $$;

create function public._kiosk_old_on(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select old_student_kiosk_enabled from public.branch_settings where branch_id = p_branch), false)
$$;

create function public._new_invite_token() returns text
language sql volatile set search_path = public as $$
  select replace(gen_random_uuid()::text, '-', '')
$$;

-- ============================================================
-- คีออส
-- ============================================================
create function public.add_kiosk_student(p_branch uuid, p_first text, p_last text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_first text := btrim(coalesce(p_first, ''));
  v_last text := btrim(coalesce(p_last, ''));
  i public.old_student_invites%rowtype;
begin
  perform public._kiosk_guard(p_branch);
  if not public._kiosk_old_on(p_branch) then raise exception 'KIOSK_OLD_OFF'; end if;
  if char_length(v_first) not between 1 and 100 or char_length(v_last) not between 1 and 100 then
    raise exception 'NAME_REQUIRED';
  end if;
  insert into public.old_student_invites (branch_id, first_name, last_name, token, expires_at, created_by)
  values (p_branch, v_first, v_last, public._new_invite_token(), public._bkk_next_midnight(now()), auth.uid())
  returning * into i;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (p_branch, auth.uid(), 'add_kiosk_student', 'old_student_invites', i.id, '{}'::jsonb);
  return jsonb_build_object('id', i.id, 'token', i.token, 'expires_at', i.expires_at);
end $$;

-- token คืนเฉพาะรายการที่ยังใช้ได้ · รายการที่กรอกแล้วอยู่ถึงสิ้นวันที่กรอก (ข้อ 167)
create function public.kiosk_students(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._kiosk_guard(p_branch);
  return jsonb_build_object(
    'enabled', public._kiosk_old_on(p_branch),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'first_name', i.first_name, 'last_name', i.last_name,
                         'used', i.used_at is not null, 'expires_at', i.expires_at,
                         'token', case when i.used_at is null and i.expires_at > now() then i.token end)
                       order by i.used_at is not null, i.created_at desc)
        from public.old_student_invites i
       where i.branch_id = p_branch
         and (i.used_at is null or (i.used_at at time zone 'Asia/Bangkok')::date = public.bkk_today())), '[]'::jsonb));
end $$;

-- QR ใหม่ = token ใหม่ ของเดิมใช้ไม่ได้ทันที · นับเป็นการเพิ่มใหม่ จึงทำไม่ได้ตอนปิดสวิตช์
create function public.renew_kiosk_student(p_invite uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.old_student_invites%rowtype;
begin
  select * into i from public.old_student_invites where id = p_invite for update;
  perform public._kiosk_guard(i.branch_id);
  if not public._kiosk_old_on(i.branch_id) then raise exception 'KIOSK_OLD_OFF'; end if;
  if i.used_at is not null then raise exception 'INVITE_USED'; end if;
  update public.old_student_invites
     set token = public._new_invite_token(), expires_at = public._bkk_next_midnight(now())
   where id = i.id returning * into i;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (i.branch_id, auth.uid(), 'renew_kiosk_student', 'old_student_invites', i.id, '{}'::jsonb);
  return jsonb_build_object('id', i.id, 'token', i.token, 'expires_at', i.expires_at);
end $$;

create function public.delete_kiosk_student(p_invite uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.old_student_invites%rowtype;
begin
  select * into i from public.old_student_invites where id = p_invite for update;
  if i.id is null or not (public.is_staff() and public.has_branch(i.branch_id)) then raise exception 'FORBIDDEN'; end if;
  delete from public.old_student_invites where id = i.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (i.branch_id, auth.uid(), 'delete_kiosk_student', 'old_student_invites', i.id, '{}'::jsonb);
  return '{}'::jsonb;
end $$;

-- ============================================================
-- ผู้ปกครอง
-- ============================================================
create function public.kiosk_student_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'FORBIDDEN'; end if;
  select jsonb_build_object('first_name', i.first_name, 'last_name', i.last_name, 'branch_id', b.id, 'branch', b.name)
    into v
    from public.old_student_invites i join public.branches b on b.id = i.branch_id
   where i.token = p_token and i.used_at is null and i.expires_at > now();
  if v is null then raise exception 'INVITE_INVALID'; end if;
  return v;
end $$;

-- ใบสมัครจาก QR: ชื่อและสาขามาจากรายการ ไม่ใช่จากฟอร์ม · ไม่ตรวจสวิตช์ (ข้อ 169)
create function public.submit_kiosk_registration(p_token text, p_payload jsonb, p_health boolean, p_publish boolean,
    p_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  i public.old_student_invites%rowtype;
  v_payload jsonb;
  v_id uuid;
begin
  if public.my_role() is distinct from 'customer' then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or nullif(btrim(coalesce(p_version, '')), '') is null then
    raise exception 'BAD_INPUT';
  end if;
  select * into i from public.old_student_invites where token = p_token for update;
  if i.id is null or i.used_at is not null or i.expires_at <= now() then raise exception 'INVITE_INVALID'; end if;
  v_payload := p_payload || jsonb_build_object('first_name', i.first_name, 'last_name', i.last_name);
  -- trigger registrations_contacts ทำงานเฉพาะ insert ตรงจากแอป จึงตรวจเองที่นี่
  perform public._check_contacts(nullif(v_payload ->> 'birth_date', '')::date, v_payload);
  insert into public.registrations (branch_id, account_id, payload, pdpa_consent, health_consent, publish_consent,
      consent_version, status, old_student)
  values (i.branch_id, auth.uid(), v_payload, true, coalesce(p_health, false), coalesce(p_publish, false),
      p_version, 'pending', true)
  returning id into v_id;
  update public.old_student_invites set used_at = now(), registration_id = v_id where id = i.id;
  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    values (i.branch_id, auth.uid(), 'submit_kiosk_registration', 'registrations', v_id, '{}'::jsonb);
  return jsonb_build_object('id', v_id);
end $$;

-- ============================================================
-- อนุมัติพร้อมยอดยกมา (ข้อ 165) · ตรวจด้วยกฎเดียวกับ "เพิ่มนักเรียนเก่า" (_import_rows แบบไม่บันทึก)
-- ============================================================
create function public.approve_old_registration(p_registration uuid, p_student jsonb, p_carry jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.registrations%rowtype;
  src jsonb;
  c jsonb := coalesce(p_carry, '{}'::jsonb);
  check_res jsonb;
  res jsonb;
  v_student uuid;
  v_belt smallint;
  v_belt_txt text := btrim(coalesce(c ->> 'belt', ''));
  v_member date;
  v_pkg text := regexp_replace(btrim(coalesce(c ->> 'package', '')), '\s+', ' ', 'g');
  v_left int;
  v_pexp date;
  v_today date := public.bkk_today();
  t public.package_templates%rowtype;
begin
  select * into r from public.registrations where id = p_registration for update;
  if r.id is null or not (public.is_staff() and public.has_branch(r.branch_id)) then raise exception 'FORBIDDEN'; end if;
  if not r.old_student then raise exception 'NOT_OLD_STUDENT'; end if;
  src := coalesce(r.payload, '{}'::jsonb) || coalesce(p_student, '{}'::jsonb);
  -- ผู้ปกครองตรวจแล้วใน approve_registration จึงส่งเฉพาะช่องของยอดยกมา
  check_res := public._import_rows(r.branch_id, jsonb_build_array(jsonb_build_object(
    'first_name', src ->> 'first_name', 'last_name', src ->> 'last_name', 'birth_date', src ->> 'birth_date',
    'belt', c ->> 'belt', 'exam_count', c ->> 'exam_count', 'membership_expires_on', c ->> 'membership_expires_on',
    'package', c ->> 'package', 'sessions_left', c ->> 'sessions_left', 'package_expires_on', c ->> 'package_expires_on')),
    false);
  if jsonb_array_length(check_res -> 'errors') > 0 then
    return jsonb_build_object('errors', check_res -> 'errors');
  end if;

  res := public.approve_registration(p_registration, p_student);
  v_student := (res ->> 'student_id')::uuid;

  if v_belt_txt = '' then
    v_belt := 0;
  elsif v_belt_txt ~ '^\d{1,2}$' then
    select id into v_belt from public.belt_ranks where id = v_belt_txt::smallint;
  else
    select id into v_belt from public.belt_ranks
     where name_th = v_belt_txt or name_th = 'สาย' || v_belt_txt or name_th = regexp_replace(v_belt_txt, '\s+', ' ', 'g');
  end if;
  v_member := public._parse_import_date(c ->> 'membership_expires_on');
  update public.students set belt_rank_id = v_belt, membership_expires_on = v_member,
         exam_counter = coalesce(nullif(btrim(coalesce(c ->> 'exam_count', '')), ''), '0')::int
   where id = v_student;
  if v_member is not null then
    insert into public.memberships (student_id, kind, starts_on, expires_on, waived_by, waive_reason)
    values (v_student, 'renewal', (v_member - interval '1 year')::date, v_member, auth.uid(), 'นำเข้าข้อมูลเดิม');
  end if;
  if v_pkg <> '' then
    select b.* into t from public.branch_templates(r.branch_id) b where b.name = v_pkg;
    v_left := nullif(btrim(coalesce(c ->> 'sessions_left', '')), '')::int;
    v_pexp := public._parse_import_date(c ->> 'package_expires_on');
    insert into public.student_packages (branch_id, student_id, template_id, name, price, sessions_total, sessions_used,
        makeup_allowed, duration_days, paid_on, starts_on, expires_on, must_start_by, class_types, weekly_limit,
        carried_over, opening_expires_on)
    values (r.branch_id, v_student, t.id, t.name, 0, t.sessions, coalesce(t.sessions - v_left, 0),
        t.makeup_allowed, t.duration_days, coalesce(v_pexp - t.duration_days + 1, v_today), v_pexp - t.duration_days + 1, v_pexp,
        (v_today + interval '1 year')::date, t.class_types, t.weekly_limit, true, v_pexp);
  end if;

  insert into public.audit_logs (branch_id, actor_id, action, entity, entity_id, data)
    select r.branch_id, auth.uid(), 'add_old_student', 'students', v_student,
           jsonb_strip_nulls(jsonb_build_object('code', st.code, 'exam_count', nullif(st.exam_counter, 0),
             'membership_expires_on', st.membership_expires_on, 'package', sp.name,
             'sessions_left', sp.sessions_total - sp.sessions_used, 'package_expires_on', sp.expires_on))
      from public.students st left join public.student_packages sp on sp.student_id = st.id
     where st.id = v_student;
  return res || jsonb_build_object('errors', '[]'::jsonb);
end $$;

revoke execute on function public._bkk_next_midnight(timestamptz), public._kiosk_guard(uuid), public._kiosk_old_on(uuid),
  public._new_invite_token() from public, anon, authenticated;
revoke execute on function public.add_kiosk_student(uuid, text, text), public.kiosk_students(uuid),
  public.renew_kiosk_student(uuid), public.delete_kiosk_student(uuid), public.kiosk_student_info(text),
  public.submit_kiosk_registration(text, jsonb, boolean, boolean, text), public.approve_old_registration(uuid, jsonb, jsonb)
  from public, anon;
grant execute on function public.add_kiosk_student(uuid, text, text), public.kiosk_students(uuid),
  public.renew_kiosk_student(uuid), public.delete_kiosk_student(uuid), public.kiosk_student_info(text),
  public.submit_kiosk_registration(text, jsonb, boolean, boolean, text), public.approve_old_registration(uuid, jsonb, jsonb)
  to authenticated;
