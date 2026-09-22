import { CheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { House } from "@phosphor-icons/react/dist/ssr/House";
import { UserCircle } from "@phosphor-icons/react/dist/ssr/UserCircle";
import { Wrench } from "@phosphor-icons/react/dist/ssr/Wrench";

const AUDIENCES = [
  {
    icon: UserCircle,
    title: "Morador",
    color: "bg-blue-500/10 text-blue-400",
    items: [
      "Solicita manutenção em segundos",
      "Acompanha o status em tempo real",
      "Aprova e gerencia visitantes",
    ],
  },
  {
    icon: House,
    title: "Síndico",
    color: "bg-indigo-500/10 text-indigo-400",
    items: [
      "Centraliza todas as solicitações",
      "Aprova orçamentos e prestadores",
      "Acompanha estatísticas do condomínio",
    ],
  },
  {
    icon: Wrench,
    title: "Prestador",
    color: "bg-emerald-500/10 text-emerald-400",
    items: [
      "Recebe ordens organizadas",
      "Atualiza o andamento do serviço",
      "Histórico de tudo que executou",
    ],
  },
];

export function LandingAudience() {
  return (
    <section
      id="para-quem"
      className="scroll-mt-16 border-t border-white/5 py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-8">
        <div className="landing-reveal mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Feito para cada papel no condomínio
          </h2>
          <p className="mt-4 text-lg text-zinc-400">
            Cada pessoa interage com a parte que lhe diz respeito.
          </p>
        </div>

        <div className="landing-reveal mt-12 grid gap-5 md:grid-cols-3">
          {AUDIENCES.map((audience) => (
            <div
              key={audience.title}
              className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/25 hover:bg-zinc-900/80"
            >
              <span
                className={`flex size-11 items-center justify-center rounded-xl ${audience.color}`}
              >
                <audience.icon size={22} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">
                {audience.title}
              </h3>
              <ul className="mt-4 space-y-3">
                {audience.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-zinc-400"
                  >
                    <CheckCircle
                      size={16}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-emerald-400"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}