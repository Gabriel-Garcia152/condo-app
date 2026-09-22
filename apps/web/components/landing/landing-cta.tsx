import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { buttonVariants } from "@/components/ui/button";

export function LandingCta() {
  return (
    <section className="px-4 py-20 sm:px-8 lg:py-24">
      <div className="relative mx-auto w-full max-w-7xl overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-blue-600/20 via-zinc-900 to-indigo-600/20 px-6 py-16 text-center sm:px-16">
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-blue-500/20 blur-[100px]"
        />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Seu condomínio pronto para as solicitações modernas
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-zinc-400">
            Cadastre o condomínio e deixe moradores e síndico trabalhando juntos
            na manutenção desde hoje.
          </p>
          <a
            href="mailto:contato@condogarcia.com.br"
            className={buttonVariants({ size: "lg", className: "mt-8" })}
          >
            Começar agora
            <ArrowRight size={16} weight="bold" />
          </a>
        </div>
      </div>
    </section>
  );
}