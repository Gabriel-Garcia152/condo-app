import { ChartBar } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { ClipboardText } from "@phosphor-icons/react/dist/ssr/ClipboardText";
import { Drop } from "@phosphor-icons/react/dist/ssr/Drop";
import { Lightning } from "@phosphor-icons/react/dist/ssr/Lightning";
import { ShieldCheck } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { Users } from "@phosphor-icons/react/dist/ssr/Users";
import { Wrench } from "@phosphor-icons/react/dist/ssr/Wrench";

const FEATURES = [
  {
    icon: ClipboardText,
    title: "Solicitações centralizadas",
    description:
      "Moradores abrem pedidos de manutenção com foto, área e prioridade. Nada se perde em grupos ou papéis.",
  },
  {
    icon: Users,
    title: "Gestão de moradores",
    description:
      "Portaria registra quem entra e sai, com aprovação do morador. Controle de acesso simples e rastreável.",
  },
  {
    icon: ChartBar,
    title: "Estatísticas do condomínio",
    description:
      "O síndico acompanha por área, prioridade e prestador. Decisões baseadas em dados, não em achismo.",
  },
  {
    icon: ShieldCheck,
    title: "Segurança e histórico",
    description:
      "Tudo registrado e auditável: quem pediu, quem aprovou, quem executou e quanto custou.",
  },
];

const AREAS = [
  { icon: Drop, label: "Hidráulica" },
  { icon: Lightning, label: "Elétrica" },
  { icon: Wrench, label: "Obras" },
  { icon: ShieldCheck, label: "Segurança" },
];

export function LandingFeatures() {
  return (
    <section
      id="recursos"
      className="scroll-mt-16 border-t border-white/5 py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-8">
        <div className="landing-reveal mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Tudo o que o condomínio precisa
          </h2>
          <p className="mt-4 text-lg text-zinc-400">
            Ferramentas pensadas para morador, síndico e prestador — sem
            complicação.
          </p>
        </div>

        <div className="landing-reveal mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/25 hover:bg-zinc-900/80"
            >
              <span className="flex size-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                <feature.icon size={22} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {feature.description}
              </p>
            </div>
          ))}
        </div>

        <div className="landing-reveal mt-10 flex flex-wrap items-center justify-center gap-3">
          {AREAS.map((area) => (
            <span
              key={area.label}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/60 px-4 py-2 text-sm font-medium text-zinc-300 transition-colors duration-300 hover:border-white/25 hover:text-white"
            >
              <area.icon size={16} />
              {area.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}