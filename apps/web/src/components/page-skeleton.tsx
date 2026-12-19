import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** โครงหน้าระหว่างรอข้อมูล ใช้ใน loading.tsx และ PendingArea (เปลี่ยนแท็บ/ตัวกรองในหน้าเดิม) */
export type SkeletonKind = "table" | "split" | "detail" | "form" | "cards" | "focus" | "staffFocus" | "kiosk" | "panel";

function Bone({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)} />;
}

function Stack({ count, className }: { count: number; className: string }) {
  return (
    <div className="grid gap-3">
      {Array.from({ length: count }, (_, i) => (
        <Bone key={i} className={className} />
      ))}
    </div>
  );
}

/** ขนาดเท่า PageHeader เพื่อไม่ให้เนื้อหากระโดดเมื่อข้อมูลมา */
function Title({ className }: { className?: string }) {
  return (
    <div className={cn("mb-6 grid gap-2", className)}>
      <Bone className="h-8 w-48 max-w-full" />
      <Bone className="h-5 w-72 max-w-full" />
    </div>
  );
}

/** data-focus-page ซ่อนแถบบนและแถบแท็บของมือถือ เหมือน FocusHeader จึงไม่กระพริบ */
function FocusBar({ className }: { className?: string }) {
  return (
    <div data-focus-page className={cn("-mx-5 -mt-4 mb-4 flex h-[61px] items-center gap-3 border-b bg-card px-4", className)}>
      <Bone className="size-7" />
      <Bone className="h-5 w-40" />
    </div>
  );
}

const body: Record<SkeletonKind, React.ReactNode> = {
  table: (
    <>
      <Title />
      <Bone className="mb-6 h-11 w-full max-w-xl" />
      <Stack count={6} className="h-14" />
    </>
  ),
  split: (
    <>
      <Title />
      <Bone className="mb-6 h-12 w-80 max-w-full" />
      <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Stack count={4} className="h-20" />
        <Bone className="h-96 max-lg:hidden" />
      </div>
    </>
  ),
  detail: (
    <>
      <Title />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Bone className="h-64" />
        <Stack count={3} className="h-28" />
      </div>
    </>
  ),
  form: (
    <div className="w-full max-w-xl">
      <Title />
      <Stack count={5} className="h-16" />
    </div>
  ),
  cards: (
    <div className="grid gap-4">
      <Bone className="h-11 w-48" />
      <Bone className="h-44" />
      <Stack count={3} className="h-24" />
    </div>
  ),
  focus: (
    <>
      <FocusBar />
      <Stack count={4} className="h-24" />
    </>
  ),
  staffFocus: (
    <>
      <FocusBar className="lg:hidden" />
      <Title className="max-lg:hidden" />
      <Stack count={4} className="h-24" />
    </>
  ),
  kiosk: (
    <div className="mx-auto grid min-h-dvh w-full max-w-5xl content-start gap-6 p-8">
      <Bone className="h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Bone key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
  ),
  panel: <Bone className="h-[420px] rounded-xl" />,
};

export function PageSkeleton({ kind }: { kind: SkeletonKind }) {
  const t = useTranslations("app");
  return (
    <div role="status" data-skeleton={kind} className="w-full">
      <span className="sr-only">{t("loading")}</span>
      {body[kind]}
    </div>
  );
}
