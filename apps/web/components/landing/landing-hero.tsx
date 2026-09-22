import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { Drop } from "@phosphor-icons/react/dist/ssr/Drop";
import { User } from "@phosphor-icons/react/dist/ssr/User";
import { buttonVariants } from "@/components/ui/button";

export function LandingHero() {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-20 sm:px-8 lg:grid-cols-2 lg:py-28">
        <div className="max-w-xl">
          <span className="inline-flex animate-in fill-mode-both fade-in-0 slide-in-from-bottom-4 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300 duration-500">
            <CheckCircle size={14} className="text-emerald-400" />
            Solicitações de manutenção em um só lugar
          </span>

          <h1 className="mt-6 animate-in fill-mode-both fade-in-0 slide-in-from-bottom-4 text-4xl leading-tight font-extrabold tracking-tight text-white delay-100 duration-500 sm:text-5xl lg:text-6xl">
            A manutenção do seu condomínio{" "}
            <span className="bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
              sob controle
            </span>
          </h1>

          <p className="mt-6 animate-in fill-mode-both fade-in-0 slide-in-from-bottom-4 text-lg leading-relaxed text-zinc-400 delay-200 duration-500">
            Moradores registram, o síndico aprova e os prestadores executam.
            Tudo centralizado, com histórico e estatísticas — sem papel e sem
            mensagens perdidas no grupo.
          </p>

          <div className="mt-8 flex animate-in fill-mode-both fade-in-0 slide-in-from-bottom-4 flex-col gap-3 delay-300 duration-500 sm:flex-row">
            <Link
              href="/register"
              className={buttonVariants({ size: "lg" })}
            >
              Criar conta
              <ArrowRight size={16} weight="bold" />
            </Link>
            <Link
              href="/login"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "border-white/15 bg-transparent hover:bg-white/5 dark:border-white/15 dark:bg-transparent dark:hover:bg-white/5",
              })}
            >
              Entrar no painel
            </Link>
          </div>
        </div>

        <div className="relative hidden lg:block" aria-hidden="true">
          <div className="absolute -inset-6 animate-in fill-mode-both fade-in-0 zoom-in-95 rounded-3xl bg-blue-500/10 delay-200 duration-700 blur-3xl" />

          <div className="relative animate-float-slow animate-in fill-mode-both fade-in-0 zoom-in-95 rounded-2xl border border-white/10 bg-zinc-900/80 delay-200 duration-700 p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded bg-blue-600 text-[10px] font-extrabold text-white">
                  C
                </span>
                <span className="text-sm font-semibold text-zinc-100">
                  Painel do Condomínio
                </span>
              </div>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
                128 moradores
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-400">
                      <Drop size={18} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Vazamento no hall do 2º andar
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Hidráulica · Unidade 204
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-400">
                    Orçando
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                      <CheckCircle size={18} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Troca de lâmpadas da garagem
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Elétrica · Bloco B
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-400">
                    Em execução
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-zinc-950/60 p-4">
                <span className="flex size-8 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200">
                  JM
                </span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-zinc-100">
                    João Martins
                  </p>
                  <p className="text-xs text-zinc-500">
                    Pediu entrada de visitante
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-400">
                  <User size={12} /> Aprovado
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}