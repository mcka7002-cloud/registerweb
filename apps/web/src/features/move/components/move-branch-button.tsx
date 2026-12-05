import { listBranchOptions } from "@/features/admin/queries";
import { MoveBranchDialog } from "./move-branch-dialog";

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

/** Student page (D3): admins move a student to another branch (#97). Not shown while the school has only one branch. */
export async function MoveBranchButton({ branchId, ...props }: MoveBranchProps) {
  const targets = (await listBranchOptions()).filter((b) => b.id !== branchId);
  return targets.length > 0 ? <MoveBranchDialog {...props} targets={targets} /> : null;
}
