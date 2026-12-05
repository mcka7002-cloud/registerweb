"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/features/admin/use-run-action";
import { chooseRegularClasses } from "../actions";

/** M9b "ยืนยันวันเรียน": books the previewed classes once (`choose_regular_classes(…, true)`), then back to the home page. */
export function ConfirmDaysButton({
  packageId,
  scheduleIds,
  first,
  homeHref,
  disabled = false,
}: {
  packageId: string;
  scheduleIds: string[];
  first: string;
  homeHref: string;
  disabled?: boolean;
}) {
  const t = useTranslations("booking.pick");
  const router = useRouter();
  const { pending, run } = useRunAction();
  return (
    <Button
      size="lg"
      disabled={pending || disabled}
      onClick={() =>
        run(
          () => chooseRegularClasses({ package_id: packageId, schedule_ids: scheduleIds, first }),
          (d) => {
            toast.success(t("done", { count: d.booked }));
            router.replace(homeHref);
          },
        )
      }
    >
      {t("confirm")}
    </Button>
  );
}
