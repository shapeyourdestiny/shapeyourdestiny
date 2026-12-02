import Header from "./components/Header";
import Footer from "./components/Footer";
import HomeHero from "./components/home/HomeHero";
import HomeTrustBar from "./components/home/HomeTrustBar";
import AudienceCards from "./components/home/AudienceCards";
import ProgramsGrid from "./components/home/ProgramsGrid";
import ApproachSection from "./components/home/ApproachSection";
import ForSchoolsSteps from "./components/home/ForSchoolsSteps";
import TeamPreview from "./components/home/TeamPreview";
import HomeCTA from "./components/home/HomeCTA";

export const metadata = {
  title:
    "Shape Your Destiny | Youth Wellness, Sports, Camp and Staff Wellness in the Inland Empire",
  description:
    "Wellness and yoga, intramural sports, summer camp and staff wellness for schools across the Inland Empire.",
  openGraph: {
    title:
      "Shape Your Destiny | Youth Wellness, Sports, Camp and Staff Wellness",
    description:
      "Wellness and yoga, intramural sports, summer camp and staff wellness for schools across the Inland Empire.",
    url: "https://shapeyourdestiny.co",
    siteName: "Shape Your Destiny",
    images: [
      {
        url: "/Images/wellness/partner-pose.webp",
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
    title:
      "Shape Your Destiny | Youth Wellness, Sports, Camp and Staff Wellness",
    description:
      "Wellness and yoga, intramural sports, summer camp and staff wellness for schools across the Inland Empire.",
    images: ["/Images/wellness/partner-pose.webp"],
  },
  alternates: {
    canonical: "https://shapeyourdestiny.co",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Shape Your Destiny",
  url: "https://shapeyourdestiny.co",
  logo: "https://shapeyourdestiny.co/Images/logo.png",
  telephone: "(909) 684-3095",
  areaServed: "Inland Empire, CA",
  sameAs: [],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Header />
      <main>
        <HomeHero />
        <HomeTrustBar />
        <AudienceCards id="programs" />
        <ProgramsGrid />
        <ApproachSection />
        <ForSchoolsSteps />
        <TeamPreview />
        <HomeCTA />
      </main>
      <Footer />
    </>
  );
}
