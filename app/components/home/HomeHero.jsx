import Image from "next/image";
import Link from "next/link";
import styles from "./HomeHero.module.css";

const CHIPS = [
  { icon: "wellness", label: "Wellness" },
  { icon: "sports", label: "Sports" },
  { icon: "camp", label: "Camp" },
  { icon: "staff", label: "Staff" },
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
            From yoga and mindfulness to intramural sports and educator
            training, we bring holistic wellness programs to schools across the
            Inland Empire.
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
          {/* Main large circle - wellness */}
          <div className={styles.circleMain}>
            <div className={styles.circleRing} />
            <div className={styles.circleInner}>
              <Image
                src="/Images/hero-kids.webp"
                alt="Kids in wellness program"
                width={400}
                height={400}
                className={styles.circleImg}
                priority
              />
            </div>
          </div>

          {/* Secondary circle - soccer (overlapping) */}
          <div className={styles.circleSecondary}>
            <div className={styles.circleRingTeal} />
            <div className={styles.circleInnerSmall}>
              <Image
                src="/Images/intramurals/soccer-group.webp"
                alt="Kids playing soccer"
                width={200}
                height={200}
                className={styles.circleImg}
              />
            </div>
          </div>

          {/* Decorative circles */}
          <div className={styles.decoCircleOrange} />
          <div className={styles.decoCircleTeal} />
          <div className={styles.decoCircleNavy} />

          <span className={styles.wholeChildTag}>Whole child approach</span>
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
