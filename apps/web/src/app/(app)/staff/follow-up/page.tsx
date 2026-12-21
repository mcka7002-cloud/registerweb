import { getTranslations } from "next-intl/server";
import { PhoneCall } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { FollowUpFilters } from "@/features/followup/components/follow-up-filters";
import { FollowUpList } from "@/features/followup/components/follow-up-list";
import { listBranchOptions, listFollowUp } from "@/features/followup/queries";
import { countByTab, followUpTab, rowsForTab } from "@/features/followup/shared";
import { requireRole, STAFF_ROLES } from "@/lib/auth";

/**
 * D11 · รายชื่อติดตาม (MVP3b #98, answers 123, 143): every staff role; `follow_up_list` gives the children of the
 * caller's branches, longest first. Tabs by reason; admins also pick a branch. A row opens the call dialog (D11b).
 */
export default async function FollowUpPage({ searchParams }: { searchParams: Promise<{ tab?: string; branch?: string }> }) {
  const me = await requireRole(...STAFF_ROLES);
  const sp = await searchParams;
  const tab = followUpTab(sp.tab);
  const isAdmin = me.role === "admin";

  const branches = isAdmin ? await listBranchOptions() : [];
  const branch = isAdmin && branches.some((b) => b.id === sp.branch) ? (sp.branch as string) : "all";
  const [t, all] = await Promise.all([getTranslations("followup"), listFollowUp(branch === "all" ? null : branch)]);
  const rows = rowsForTab(all, tab);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      {all.length === 0 && branch === "all" ? (
        <EmptyState icon={PhoneCall} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <>
          <FollowUpFilters
            tab={tab}
            counts={countByTab(all)}
            branch={isAdmin ? branch : undefined}
            branches={isAdmin ? branches : undefined}
          />
          <PendingArea fallback={<PageSkeleton kind="panel" />}>
            {rows.length === 0 ? <EmptyState icon={PhoneCall} title={t("empty.tab")} /> : <FollowUpList rows={rows} />}
          </PendingArea>
        </>
      )}
      <p className="mt-4 text-meta text-muted-foreground">{t("footnote")}</p>
    </>
  );
}
