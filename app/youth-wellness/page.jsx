import Header from "../components/Header";
import Footer from "../components/Footer";
import YouthWellnessHero from "./YouthWellnessHero";
import QuickFacts from "./QuickFacts";
import WhyItMatters from "./WhyItMatters";
import WhatKidsLearn from "./WhatKidsLearn";
import ClassFlow from "./ClassFlow";
import Journey from "./Journey";
import ParentsDay from "./ParentsDay";
import InAction from "./InAction";
import ResearchSection from "./ResearchSection";
import Partners from "./Partners";
import FinalCTA from "./FinalCTA";

export const metadata = {
  title: "Youth Wellness and Yoga Program | Shape Your Destiny",
  description:
    "An 8-week program where kids learn yoga, breathwork, fitness, nutrition and teamwork, and how all of it helps them feel their best.",
  openGraph: {
    title: "Youth Wellness and Yoga Program | Shape Your Destiny",
    description:
      "An 8-week program where kids learn yoga, breathwork, fitness, nutrition and teamwork, and how all of it helps them feel their best.",
    url: "https://shapeyourdestiny.co/youth-wellness",
    siteName: "Shape Your Destiny",
    images: [
      {
        url: "/Images/hero-kids.webp",
        width: 1200,
        height: 630,
        alt: "Shape Your Destiny - Youth Wellness Programs",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Youth Wellness and Yoga Program | Shape Your Destiny",
    description:
      "An 8-week program where kids learn yoga, breathwork, fitness, nutrition and teamwork, and how all of it helps them feel their best.",
    images: ["/Images/hero-kids.webp"],
  },
  alternates: {
    canonical: "https://shapeyourdestiny.co/youth-wellness",
  },
};

export default function YouthWellness() {
  return (
    <>
      <Header />

      <main>
        <YouthWellnessHero />
        <QuickFacts />
        <WhyItMatters />
        <WhatKidsLearn />
        <ClassFlow />
        <Journey />
        <ParentsDay />
        <InAction />
        <ResearchSection />
        <Partners />
        <FinalCTA />
      </main>

      <Footer />
    </>
  );
}
