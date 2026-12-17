import { AuthGate } from "@/components/layout/AuthGate";
import { NavBar } from "@/components/layout/NavBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col pb-16">
        <main className="flex-1">{children}</main>
        <NavBar />
      </div>
    </AuthGate>
  );
}
