import Image from "next/image";
import Link from "next/link";
import styles from "./HomeHero.module.css";

const CHIPS = [
  { icon: "wellness", label: "Wellness and yoga" },
  { icon: "sports", label: "Intramural sports" },
  { icon: "camp", label: "Summer camp" },
  { icon: "staff", label: "Staff wellness" },
];

function ChipIcon({ type }) {
  switch (type) {
    case "wellness":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z" />
          <path d="M12 6v6l4 2" />
        </svg>
      );
    case "sports":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          <path d="M2 12h20" />
        </svg>
      );
    case "camp":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="3" />
          <path d="M6.5 8a2 2 0 0 0-1.9 1.4L2 18h20l-2.6-8.6A2 2 0 0 0 17.5 8z" />
        </svg>
      );
    case "staff":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    default:
      return null;
  }
}

export default function HomeHero() {
  return (
    <section className={styles.hero}>
      <div className={styles.bgCircle} aria-hidden="true" />
      <div className={styles.container}>
        <div className={styles.content}>
          <p className={styles.eyebrow}>
            YOUTH WELLNESS &middot; SPORTS &middot; CAMP &middot; STAFF WELLNESS
          </p>
          <h1 className={styles.title}>
            Helping kids and schools{" "}
            <span className={styles.gold}>move, grow and thrive.</span>
          </h1>
          <p className={styles.intro}>
            Shape Your Destiny brings wellness, yoga, sports and summer camp to
            schools across the Inland Empire, plus wellness for the educators
            who care for them.
          </p>
          <div className={styles.ctas}>
            <Link href="/contact?interest=school" className={styles.ctaPrimary}>
              Bring a program to your school
            </Link>
            <a href="#programs" className={styles.ctaOutlined}>
              Explore programs
            </a>
          </div>
          <div className={styles.chips}>
            {CHIPS.map((chip) => (
              <span key={chip.label} className={styles.chip}>
                <ChipIcon type={chip.icon} />
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        <div className={styles.photos}>
          {/* Decorative curved shape */}
          <div className={styles.curvedBg} />

          {/* Whole child tag with heart */}
          <div className={styles.wholeChildTag}>
            <span className={styles.heartIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="var(--orange)" stroke="none">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </span>
            Whole child approach
          </div>

          {/* Top right - main photo (white border) */}
          <div className={styles.photoMain}>
            <Image
              src="/Images/hero-kids.webp"
              alt="Kids doing partner yoga poses"
              width={340}
              height={280}
              className={styles.photoImg}
              priority
            />
          </div>

          {/* Middle left - soccer (orange border) */}
          <div className={styles.photoSecondary}>
            <Image
              src="/Images/intramurals/soccer-group.webp"
              alt="Kids playing intramural soccer"
              width={280}
              height={200}
              className={styles.photoImg}
            />
          </div>

          {/* Bottom right - outdoor class (teal border) */}
          <div className={styles.photoTertiary}>
            <Image
              src="/Images/wellness/indoor-class.webp"
              alt="Kids in outdoor wellness class"
              width={220}
              height={160}
              className={styles.photoImg}
            />
          </div>
        </div>
      </div>

      <div className={styles.wave}>
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none">
          <path fill="var(--paper)" d="M0,60 C360,100 720,20 1080,60 C1260,80 1360,70 1440,55 L1440,100 L0,100 Z" />
        </svg>
      </div>
    </section>
  );
}
