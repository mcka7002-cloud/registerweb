-- ตารางเรียนจริงของ Little Walk กรุงเทพกรีฑา (สาขา BKK) และ JAS Green Village Prawet (สาขา TWO)
-- วิธีรัน: วางทั้งไฟล์ใน Supabase → SQL Editor → Run (หรือ psql -f) · ไม่มีบัญชีหรือรหัสผ่าน
--
-- ทำอะไร
--   * เปลี่ยนชื่อสาขา BKK และ TWO เป็นชื่อจริง (ที่อยู่เดิมไม่แตะ · ถ้ายังไม่มีสาขา สร้างให้)
--   * ปิดตารางเรียนเดิมที่ไม่อยู่ในตารางจริง (ไม่ลบ)
--   * ใส่คลาสตามตารางเป็น "เปิด" และช่องว่างของตารางเป็น "ปิด" (เบสิค ทุกวัย ไม่จำกัดจำนวน)
--     แอดมินเปิดช่องที่ปิดได้ในหน้า ตารางเรียน และแก้ประเภทหรือช่วงอายุก่อนได้
--
-- ทำครั้งเดียวต่อสาขา: ถ้าชื่อสาขาเป็นชื่อจริงแล้ว จะข้ามสาขานั้น
-- รันซ้ำจึงไม่ซ้ำแถว และไม่ทับสิ่งที่แอดมินแก้ทีหลัง ตราบใดที่ชื่อสาขายังเป็นชื่อจริง
-- ข้อควรระวัง: อย่ารัน cloud_demo.sql ซ้ำหลังไฟล์นี้ เพราะจะตั้งชื่อสาขากลับเป็นชื่อเดโม
-- แล้วการรันไฟล์นี้อีกครั้งจะปิดคลาสที่แอดมินเปิดเพิ่มไว้
--
-- คลาสรายวันของคาบที่ปิดและยังไม่มีคนจองจะถูกปิด แล้วสร้างคลาสรายวันตามตารางใหม่ 3 เดือนให้เลย

do $$
declare
  b record;
  v_branch uuid;
begin
  for b in
    select * from (values
      ('BKK', 'Little Walk กรุงเทพกรีฑา', 'โครงการ Little Walk กรุงเทพกรีฑา ชั้น 2'),
      ('TWO', 'JAS Green Village Prawet', 'JAS Green Village Prawet ชั้น 2')
    ) as t(code, name, address)
  loop
    if exists (select 1 from public.branches where code = b.code and name = b.name) then
      raise notice 'ข้ามสาขา %: ใส่ตารางจริงแล้ว', b.code;
      continue;
    end if;

    insert into public.branches (code, name, address) values (b.code, b.name, b.address)
    on conflict (code) do update set name = excluded.name
    returning id into v_branch;

    drop table if exists pg_temp.real_slots;
    create temp table real_slots as
    -- ช่องทั้งหมดของตาราง = 7 วัน × ช่วงเวลา (09:00 มีเฉพาะ TWO) · 0 = อาทิตย์
    select d.weekday::smallint as weekday, h.starts_at, h.ends_at,
           'basic'::public.class_type as class_type, null::int as age_min, null::int as age_max, false as is_open
      from generate_series(0, 6) as d(weekday)
      cross join (values (time '09:00', time '10:30'), (time '10:30', time '12:00'), (time '12:00', time '13:00'),
                         (time '13:00', time '14:30'), (time '14:30', time '16:00'), (time '16:00', time '17:30'),
                         (time '17:30', time '19:00')) as h(starts_at, ends_at)
     where b.code = 'TWO' or h.starts_at <> time '09:00';

    update real_slots s
       set class_type = o.class_type::public.class_type, age_min = o.age_min, age_max = o.age_max, is_open = true
      from (
        -- (สาขา, วัน, เวลาเริ่ม, ประเภท, อายุต่ำสุด, อายุสูงสุด)
        select v.code, unnest(v.days) as weekday, v.starts_at, v.class_type, v.age_min, v.age_max
          from (values
            ('BKK', array[1,2,3,4,5], time '16:00', 'basic', 4, 8),
            ('BKK', array[1,2,3,4,5], time '17:30', 'basic', 9, null::int),
            ('BKK', array[6,0], time '10:30', 'basic', 4, 8),
            ('BKK', array[6,0], time '13:00', 'basic', null, null),
            ('BKK', array[6,0], time '14:30', 'basic', 9, null),
            ('TWO', array[1,2], time '16:00', 'basic', 4, 8),
            ('TWO', array[1,2], time '17:30', 'basic', 9, null),
            ('TWO', array[3,4,5], time '16:00', 'basic', null, null),
            ('TWO', array[3,4,5], time '17:30', 'athletes', null, null),
            ('TWO', array[6,0], time '09:00', 'poomsae', null, null),
            ('TWO', array[6,0], time '10:30', 'basic', 4, 8),
            ('TWO', array[6,0], time '13:00', 'basic', null, null),
            ('TWO', array[6,0], time '14:30', 'basic', 9, null),
            ('TWO', array[6,0], time '16:00', 'athletes', null, null)
          ) as v(code, days, starts_at, class_type, age_min, age_max)
         where v.code = b.code
      ) o
     where s.weekday = o.weekday and s.starts_at = o.starts_at;

    -- ปิดแถวเดิมที่ไม่ใช่คลาสเปิดในตารางจริง
    update public.class_schedules cs set is_active = false
     where cs.branch_id = v_branch and cs.is_active
       and not exists (select 1 from real_slots s
                        where s.is_open and s.weekday = cs.weekday and s.starts_at = cs.starts_at and s.ends_at = cs.ends_at);

    -- แถวเดิมที่เวลาตรงกับคลาสจริง: ใช้ต่อ
    update public.class_schedules cs
       set class_type = s.class_type, age_min = s.age_min, age_max = s.age_max, capacity = null, is_active = true
      from real_slots s
     where cs.branch_id = v_branch and s.is_open
       and s.weekday = cs.weekday and s.starts_at = cs.starts_at and s.ends_at = cs.ends_at;

    insert into public.class_schedules (branch_id, weekday, starts_at, ends_at, capacity, class_type, age_min, age_max, is_active)
    select v_branch, s.weekday, s.starts_at, s.ends_at, null, s.class_type, s.age_min, s.age_max, s.is_open
      from real_slots s
     where not exists (select 1 from public.class_schedules cs
                        where cs.branch_id = v_branch and cs.weekday = s.weekday and cs.starts_at = s.starts_at
                          and cs.ends_at = s.ends_at);

    drop table real_slots;

    -- คลาสรายวันตามตารางใหม่: ปิดคลาสของคาบที่ปิดแล้วที่ยังไม่มีคนจอง แล้วสร้าง 3 เดือน
    update public.class_sessions cs set cancelled = true, cancel_reason = 'schedule_off'
      from public.class_schedules w
     where w.id = cs.schedule_id and w.branch_id = v_branch and not w.is_active and not cs.cancelled
       and cs.class_date > public.bkk_today()
       and not exists (select 1 from public.bookings bk where bk.class_session_id = cs.id and bk.status <> 'cancelled')
       and not exists (select 1 from public.registrations r where r.trial_session_id = cs.id and r.status = 'trial_booked');
    perform public._generate_sessions(v_branch, public.bkk_today(), public._horizon(public.bkk_today()));
  end loop;
end $$;
