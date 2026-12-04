/** What the "ย้ายสาขา" dialog tells the admin before the move (Figma D3d). */
export interface MoveBranchProps {
  studentId: string;
  studentName: string;
  branchId: string;
  branchName: string;
  /** Active packages with something left, as shown on the student page. */
  packages: { id: string; label: string; remaining: number | null }[];
  /** Classes booked from today on: the move cancels them. */
  upcomingBookings: number;
}

/** Student page (D3): admins move a student to the other branch. WS-B builds the dialog (#97). */
export function MoveBranchButton(props: MoveBranchProps) {
  void props;
  return null;
}
