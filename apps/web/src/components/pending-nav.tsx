"use client";

import { createContext, useContext, useOptimistic, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * การเปลี่ยนเฉพาะ query string (แท็บ ตัวกรอง เลือกรายการ) ไม่ทำให้ loading.tsx ทำงาน Next จะค้างหน้าเก่าจนข้อมูลมา
 * จึงนำทางผ่าน transition ที่นี่ แล้วให้ PendingArea ของส่วนนั้น (scope) แสดง skeleton แทนทันที
 */
interface NavOptions {
  replace?: boolean;
  scroll?: boolean;
  /** ส่วนของหน้าที่จะเป็น skeleton ค่าเริ่มต้นคือ "main" */
  scope?: string;
  /** ตั้งค่า useOptimistic ของผู้เรียก ให้ตัวเลือกที่กดดูถูกเลือกทันที */
  optimistic?: () => void;
}

interface PendingNav {
  navigate: (href: string, options?: NavOptions) => void;
  pending: { scope: string; href: string } | null;
}

const Context = createContext<PendingNav | null>(null);

export function PendingNavProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useOptimistic<PendingNav["pending"]>(null);

  function navigate(href: string, { replace = false, scroll, scope = "main", optimistic }: NavOptions = {}) {
    startTransition(() => {
      setTarget({ scope, href });
      optimistic?.();
      router[replace ? "replace" : "push"](href, { scroll });
    });
  }

  return <Context value={{ navigate, pending: isPending ? target : null }}>{children}</Context>;
}

export function usePendingNav(): PendingNav {
  const value = useContext(Context);
  if (!value) throw new Error("usePendingNav ต้องอยู่ใน PendingNavProvider");
  return value;
}

/** Link ที่ชี้หน้าเดิมแต่เปลี่ยน query ยังเปิดแท็บใหม่และ prefetch ได้ตามปกติ */
export function QueryLink({
  href,
  scope,
  replace,
  scroll,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string; scope?: string }) {
  const { navigate } = usePendingNav();
  return (
    <Link
      {...props}
      href={href}
      replace={replace}
      scroll={scroll}
      onNavigate={(e) => {
        e.preventDefault();
        navigate(href, { replace, scroll, scope });
      }}
    />
  );
}

/** ฟอร์มค้นหาแบบ GET ที่ส่งกลับหน้าเดิม แทนการโหลดใหม่ทั้งหน้า */
export function QueryForm({ action, children, ...props }: Omit<React.ComponentProps<"form">, "action" | "onSubmit" | "method"> & { action: string }) {
  const { navigate } = usePendingNav();
  return (
    <form
      {...props}
      action={action}
      method="get"
      onSubmit={(e) => {
        e.preventDefault();
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(e.currentTarget)) if (typeof value === "string") query.append(key, value);
        navigate(`${action}?${query}`);
      }}
    >
      {children}
    </form>
  );
}

/** ซ่อน (ไม่ถอด) เนื้อหาเดิมระหว่างรอ state ข้างในจึงไม่หาย */
export function PendingArea({
  scope = "main",
  fallback,
  children,
}: {
  scope?: string;
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  const waiting = usePendingNav().pending?.scope === scope;
  return (
    <>
      {waiting ? fallback : null}
      <div data-pending-hidden={waiting || undefined} className={waiting ? "hidden" : "contents"}>
        {children}
      </div>
    </>
  );
}
