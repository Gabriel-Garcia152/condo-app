import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Redefinir Senha | Condo Garcia",
  description: "Defina uma nova senha para a sua conta.",
};

interface Props {
  searchParams: Promise<{ token?: string; email?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token, email } = await searchParams;

  if (!token || !email) {
    return (
      <div className="relative min-h-screen flex items-center justify-center py-12 px-4 bg-zinc-950 overflow-hidden font-sans">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c0c0c_1px,transparent_1px),linear-gradient(to_bottom,#0c0c0c_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />
        <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-6 animate-fade-in p-4 text-center">
          <span className="text-lg font-semibold text-zinc-300">
            Link inválido ou expirado
          </span>
          <a
            href="/forgot-password"
            className="text-sm font-semibold text-blue-400 hover:underline"
          >
            Solicitar novo link de recuperação
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center py-12 px-4 bg-zinc-950 overflow-hidden font-sans">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c0c0c_1px,transparent_1px),linear-gradient(to_bottom,#0c0c0c_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-6 animate-fade-in">
        <div className="flex items-center gap-2 mb-2 select-none">
          <div className="flex size-9 items-center justify-center rounded-xl bg-blue-600 text-white font-extrabold text-lg shadow-lg shadow-blue-500/30">
            C
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            Condo<span className="text-blue-500">Garcia</span>
          </span>
        </div>
        <ResetPasswordForm token={token} email={email} />
      </div>
    </div>
  );
}