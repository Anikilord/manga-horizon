
import { Suspense } from "react";
import DashboardContent from "./dashboard-content";

export default function CreatorDashboard() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400">
          Loading Creator Dashboard...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
