import Header from "../../components/Header";
import Footer from "../../components/Footer";
import YouthWellnessHeroEs from "./YouthWellnessHeroEs";
import QuickFactsEs from "./QuickFactsEs";
import WhyItMattersEs from "./WhyItMattersEs";
import WhatKidsLearnEs from "./WhatKidsLearnEs";
import ClassFlowEs from "./ClassFlowEs";
import JourneyEs from "./JourneyEs";
import ParentsDayEs from "./ParentsDayEs";
import InActionEs from "./InActionEs";
import ResearchSectionEs from "./ResearchSectionEs";
import PartnersEs from "./PartnersEs";
import FinalCTAEs from "./FinalCTAEs";

export const metadata = {
  title: "Programa de Bienestar y Yoga para Jovenes | Shape Your Destiny",
  description:
    "Un programa de 8 semanas donde los ninos aprenden yoga, respiracion, ejercicio, nutricion y trabajo en equipo, y como todo esto les ayuda a sentirse mejor.",
  openGraph: {
    title: "Programa de Bienestar y Yoga para Jovenes | Shape Your Destiny",
    description:
      "Un programa de 8 semanas donde los ninos aprenden yoga, respiracion, ejercicio, nutricion y trabajo en equipo.",
    url: "https://shapeyourdestiny.co/youth-wellness/es",
    siteName: "Shape Your Destiny",
    images: [
      {
        url: "/Images/hero-kids.webp",
        width: 1200,
        height: 630,
        alt: "Shape Your Destiny - Programas de Bienestar Juvenil",
      },
    ],
    locale: "es_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Programa de Bienestar y Yoga para Jovenes | Shape Your Destiny",
    description:
      "Un programa de 8 semanas donde los ninos aprenden yoga, respiracion, ejercicio, nutricion y trabajo en equipo.",
    images: ["/Images/hero-kids.webp"],
  },
  alternates: {
    canonical: "https://shapeyourdestiny.co/youth-wellness/es",
    languages: {
      en: "https://shapeyourdestiny.co/youth-wellness",
      es: "https://shapeyourdestiny.co/youth-wellness/es",
    },
  },
};

export default function YouthWellnessEs() {
  return (
    <>
      <Header />

      <main>
        <YouthWellnessHeroEs />
        <QuickFactsEs />
        <WhyItMattersEs />
        <WhatKidsLearnEs />
        <ClassFlowEs />
        <JourneyEs />
        <ParentsDayEs />
        <InActionEs />
        <ResearchSectionEs />
        <PartnersEs />
        <FinalCTAEs />
      </main>

      <Footer />
    </>
  );
}
