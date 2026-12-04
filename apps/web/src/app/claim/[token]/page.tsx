import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { User } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ClaimForm } from "@/features/claim/components/claim-form";
import { ClaimBar, ClaimInvalid, ClaimStaff, ClaimUnavailable } from "@/features/claim/components/claim-screens";
import { isClaimToken, type ClaimInfo } from "@/features/claim/details";
import { getBeltName } from "@/features/claim/queries";
import { requireRole } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "same-origin" };

/**
 * M8 · where the QR of the school leads: the parent confirms the child and fills in the rest (M8b when the QR is used up or
 * expired). Signed-out visitors go through /login and come back here (middleware).
 */
export default async function ClaimPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, me, t] = await Promise.all([params, requireRole(), getTranslations("claim.link")]);
  if (!isClaimToken(token)) return <ClaimInvalid email={me.email} />;
  if (me.role !== "customer") return <ClaimStaff me={me} token={token} />;

  const res = await callRpc<ClaimInfo>("claim_info", { p_token: token });
  if (!res.ok) {
    return res.code === "CLAIM_INVALID" ? <ClaimInvalid email={me.email} /> : <ClaimUnavailable token={token} email={me.email} />;
  }
  const info = res.data;
  const belt = await getBeltName(info.belt_rank_id);

  return (
    <div className="flex min-h-dvh flex-col">
      <ClaimBar me={me} token={token} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-4">
        <PageHeader title={t(info.adult ? "titleAdult" : "title")} description={t(info.adult ? "leadAdult" : "lead")} className="mb-4" />
        <div className="mb-4 flex items-center gap-3 rounded-xl border bg-card p-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
            <User className="size-5 text-muted-foreground" />
          </span>
          <div className="min-w-0">
            <p className="text-label font-semibold break-words">
              {info.nickname ? t("nameWithNickname", { name: info.name, nickname: info.nickname }) : info.name}
            </p>
            <p className="text-meta text-muted-foreground">{[info.branch, belt].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <ClaimForm token={token} info={info} />
      </main>
    </div>
  );
}
