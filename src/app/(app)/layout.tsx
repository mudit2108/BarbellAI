import { AuthGate } from "@/components/layout/AuthGate";
import { NavBar, Sidebar } from "@/components/layout/NavBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <Sidebar />
      <div className="flex min-h-screen flex-col pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-60">
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-5 pt-3 pb-8 lg:px-10 lg:pt-8">{children}</main>
      </div>
      <NavBar />
    </AuthGate>
  );
}
