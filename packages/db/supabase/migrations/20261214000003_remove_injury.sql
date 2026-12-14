-- MVP3b.3: เจ้าของงานสั่งเอาบันทึกการบาดเจ็บออกทั้งหมด (S-014, #99) และอนุมัติให้ลบข้อมูลด้วย
-- ลบถาวร: บันทึกและประวัติการแก้ทุกแถว · แถวใน audit_logs (record_injury, edit_injury) คงอยู่ เพราะมีแค่รหัสนักเรียน
-- ข้อมูลสุขภาพที่ผู้ปกครองแจ้งตอนสมัคร (students.medical_notes) เป็นคนละอย่าง ไม่แตะ
-- ทดสอบใน tests/mvp3b_3_test.sql

drop function public.record_injury(uuid, uuid, jsonb);
drop function public.edit_injury(uuid, jsonb);
drop function public.student_injuries(uuid, boolean);
drop function public._injury_fields(jsonb, timestamptz);
drop table public.injury_report_edits;
drop table public.injury_reports;
