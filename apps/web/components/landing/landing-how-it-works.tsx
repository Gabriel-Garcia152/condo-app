const STEPS = [
  {
    step: "01",
    title: "O morador solicita",
    description:
      "Abre um pedido de manutenção em segundos, com área, prioridade e foto do problema.",
  },
  {
    step: "02",
    title: "O síndico aprova",
    description:
      "Avalia, define prioridade e escolhe o prestador. Cada orçamento fica registrado.",
  },
  {
    step: "03",
    title: "Execução acompanhada",
    description:
      "O status evolui até a conclusão e o histórico fica salvo para futuras decisões.",
  },
];

export function LandingHowItWorks() {
  return (
    <section
      id="como-funciona"
      className="scroll-mt-16 border-t border-white/5 py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-8">
        <div className="landing-reveal mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Simples de ponta a ponta
          </h2>
          <p className="mt-4 text-lg text-zinc-400">
            Três passos para tirar a manutenção do papel.
          </p>
        </div>

        <div className="landing-reveal mt-14 grid gap-8 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div key={step.step} className="relative">
              {index < STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className="absolute top-6 left-[calc(50%+3rem)] hidden h-px w-[calc(100%-6rem)] border-t border-dashed border-white/15 md:block"
                />
              )}
              <div className="flex flex-col items-center text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-500/10 text-lg font-extrabold text-blue-400">
                  {step.step}
                </span>
                <h3 className="mt-5 text-lg font-semibold text-white">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-400">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}