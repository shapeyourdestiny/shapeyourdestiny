import Header from "../components/Header";
import Hero from "../components/Hero";
import Intro from "../components/Intro";
import TrustMarquee from "../components/TrustMarquee";
import Statement from "../components/Statement";
import SplitSection from "../components/SplitSection";
import ProgramActivities from "../components/ProgramActivities";
import ResearchGrid from "../components/ResearchGrid";
import CTA from "../components/CTA";
import Footer from "../components/Footer";

export const metadata = {
  title: "Youth Wellness and Yoga Program | Shape Your Destiny",
  description:
    "Our 8-week youth wellness program combines breathwork and yoga, stress management, fitness, nutrition and hydration, confidence and teamwork. Every program includes a Parents' Day so families can join in.",
  openGraph: {
    title: "Youth Wellness and Yoga Program | Shape Your Destiny",
    description:
      "8-week youth wellness program combining breathwork, yoga, stress management, fitness, nutrition, and teamwork for children in the Inland Empire.",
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
      "8-week youth wellness program combining breathwork, yoga, stress management, fitness, nutrition, and teamwork.",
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
        <Hero
          eyebrow="8-WEEK PROGRAM"
          additionalLine="Breathwork and yoga, stress management, fitness, nutrition and hydration, confidence and teamwork"
          parentsNote="Every program includes a Parents' Day so families can join in."
        />
        <Intro />
        <TrustMarquee />
        <Statement />

        <SplitSection
          eyebrow="Our Approach"
          heading={'Our "Whole Child" Approach'}
          paragraphs={[
            "At Shape Your Destiny, we know kids need more than fitness or nutrition alone. True growth happens when children connect the dots. They see that moving their bodies and eating well also shapes how they feel emotionally.",
            "This approach makes them more engaged, confident, and resilient.",
          ]}
          imageSrc="/Images/whole-child-main.webp"
          imageAlt="Instructor leading kids through a mindfulness activity"
        />

        <SplitSection
          reverse
          eyebrow="Youth Wellness Programs"
          heading="Before & After School"
          paragraphs={[
            "Our programs help children stay active while also learning skills that support them at school, at home, and in life. They connect movement, breathing, and social-emotional learning (SEL) so kids understand the link between how their bodies feel and how their emotions work.",
            "Our instructors are trained to create a safe, encouraging space for every child, whether shy, full of energy, or somewhere in between, meeting them where they are and helping them grow.",
          ]}
          imageSrc="/Images/whole-child-inset.webp"
          imageAlt="Kids doing yoga outdoors with instructor"
        />

        <ProgramActivities />
        <ResearchGrid />
        <CTA />
      </main>

      <Footer />
    </>
  );
}
