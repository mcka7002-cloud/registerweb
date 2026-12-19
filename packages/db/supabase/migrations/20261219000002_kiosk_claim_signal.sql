-- เครื่องเช็คชื่อไม่ต้องถาม kiosk_claim ทุก 5 วินาที: เมื่อ QR ของสาขาเปลี่ยน ฐานข้อมูลส่งสัญญาณ (Realtime Broadcast)
-- ไปช่อง kiosk-claim:<branch_id> สัญญาณไม่มีข้อมูล (ไม่มี token) เครื่องยังต้องเรียก kiosk_claim เองตามสิทธิ์เดิม
create function public._signal_kiosk_claim() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_branch uuid;
begin
  select branch_id into v_branch from public.students where id = new.student_id;
  -- ย้ายสาขา: สัญญาณไปสาขาใหม่ สาขาเดิมรู้จากการถามสำรองทุก 60 วินาที
  if v_branch is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'kiosk-claim:' || v_branch, true);
  end if;
  return null;
exception when others then  -- สัญญาณหายได้ แต่ห้ามทำให้การเปิด/ปิด/สแกน QR ล้ม
  raise warning '_signal_kiosk_claim: %', sqlerrm;
  return null;
end $$;
revoke execute on function public._signal_kiosk_claim() from public, anon, authenticated;

create trigger student_claims_signal_kiosk after update of show_until, used_at on public.student_claims
  for each row when (old.show_until is distinct from new.show_until or old.used_at is distinct from new.used_at)
  execute function public._signal_kiosk_claim();

-- ฟังได้อย่างเดียว (ไม่มี policy insert): คนของสาขานั้นและเครื่องเช็คชื่อ
create policy kiosk_claim_listen on realtime.messages for select to authenticated
using (
  extension = 'broadcast'
  and case
    when realtime.topic() ~ '^kiosk-claim:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_branch(substr(realtime.topic(), 13)::uuid) and (public.is_staff() or public.my_role() = 'kiosk')
    else false
  end
);
