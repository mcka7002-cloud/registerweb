/**
 * The reason a teacher gives when rejecting a slip (D1b) is stored as one string: the chosen chips, then the
 * teacher's note after ": " ("ยอดไม่ตรง: โอนมา 1,000.00 บาท …"). The parent's notice (M2b) shows the chips in the
 * red title and the note underneath, so both sides split and join it the same way.
 */
export function joinRejectReason(chips: string[], note: string): string {
  const head = chips.join(", ");
  const tail = note.trim();
  return head && tail ? `${head}: ${tail}` : head || tail;
}

export function splitRejectReason(reason: string): { title: string; detail: string } {
  const text = reason.trim();
  const at = text.indexOf(": ");
  return at > 0 ? { title: text.slice(0, at), detail: text.slice(at + 2).trim() } : { title: text, detail: "" };
}
