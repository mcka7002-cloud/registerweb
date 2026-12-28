-- record_checkin: หานักเรียนจากรหัสเฉพาะในสาขาที่เรียกมา (p_branch)
-- รหัสของสาขาอื่นถือเป็นรหัสที่ไม่พบ ('ไม่พบรหัสนักเรียน') · นักเรียนของสาขาที่เรียกมาได้ผลเหมือนเดิมทุกกรณี
-- เนื้อฟังก์ชันที่เหลือเหมือน 20261206000001_mvp3a · ทดสอบใน tests/record_checkin_scope_test.sql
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

-- create or replace เก็บสิทธิ์เดิมไว้อยู่แล้ว · ระบุซ้ำให้ชัดว่า API role ที่เรียกได้มีแค่ authenticated (anon เรียกไม่ได้)
grant execute on function public.record_checkin(uuid, uuid, text, timestamptz, uuid, public.attendance_source,
  public.attendance_method, text) to authenticated;
