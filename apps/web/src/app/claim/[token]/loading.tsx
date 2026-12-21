import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-xl px-5 py-6">
      <PageSkeleton kind="form" />
    </main>
  );
}
