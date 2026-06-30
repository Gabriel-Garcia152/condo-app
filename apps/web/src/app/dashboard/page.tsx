"use client";

import { useAuth } from "@/providers/auth-context";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-3xl font-bold">Dashboard</h1>
      {user && (
        <p className="text-zinc-400">
          Bem-vindo, <span className="text-zinc-100 font-semibold">{user.name}</span>
        </p>
      )}
      <button
        onClick={handleLogout}
        className="px-4 py-2 bg-red-600/80 hover:bg-red-600 text-white rounded-lg text-sm transition-colors"
      >
        Sair
      </button>
    </div>
  );
}
