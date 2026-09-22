import type { Metadata } from "next";
import { LandingBackdrop } from "@/components/landing/backdrop";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingFeatures } from "@/components/landing/landing-features";
import { LandingHowItWorks } from "@/components/landing/landing-how-it-works";
import { LandingAudience } from "@/components/landing/landing-audience";
import { LandingCta } from "@/components/landing/landing-cta";
import { LandingFooter } from "@/components/landing/landing-footer";

export const metadata: Metadata = {
  title: "Condo Garcia — Gestão de manutenção em condomínios",
  description:
    "Centralize as solicitações de manutenção do seu condomínio. Moradores solicitam, o síndico aprova e os prestadores executam com histórico e estatísticas.",
  openGraph: {
    title: "Condo Garcia — Gestão de manutenção em condomínios",
    description:
      "Solicitações de manutenção em um só lugar: morador solicita, síndico aprova, prestador executa.",
  },
};

export default function Home() {
  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-50 selection:bg-blue-500/30">
      <LandingBackdrop />
      <div className="relative z-10">
        <LandingHeader />
        <main id="conteudo">
          <LandingHero />
          <LandingFeatures />
          <LandingHowItWorks />
          <LandingAudience />
          <LandingCta />
        </main>
        <LandingFooter />
      </div>
    </div>
  );
}