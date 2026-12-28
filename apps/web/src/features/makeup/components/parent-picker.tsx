"use client";

import { useRouter } from "next/navigation";
import type { MakeupOption } from "../actions";
import { OptionList } from "./option-list";

export function ParentPicker({ rightId, options, backHref }: { rightId: string; options: MakeupOption[]; backHref: string }) {
  const router = useRouter();
  return <OptionList rightId={rightId} options={options} onBooked={() => router.push(backHref)} />;
}
