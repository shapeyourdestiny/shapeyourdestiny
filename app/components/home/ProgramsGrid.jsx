import Image from "next/image";
import Link from "next/link";
import styles from "./ProgramsGrid.module.css";

export default function ProgramsGrid() {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.eyebrow}>OUR PROGRAMS</span>
          <h2 className={styles.heading}>Everything we do, in one place</h2>
          <Link href="/contact?interest=school" className={styles.headerBtn}>
            Talk to us about your school
          </Link>
        </div>

        <div className={styles.grid}>
          {/* Youth Wellness - Big card */}
          <div className={styles.cardBig}>
            <div className={styles.cardImage}>
              <span className={styles.badge}>8-WEEK PROGRAM</span>
              <Image
                src="/Images/wellness/indoor-class.webp"
                alt="Youth wellness class with kids doing yoga"
                fill
                className={styles.cardImg}
              />
            </div>
            <div className={styles.cardContent}>
              <h3 className={styles.cardTitle}>Youth Wellness and Yoga</h3>
              <p className={styles.cardDesc}>
                Our signature program combines breathwork, yoga, stress
                management, fitness, nutrition, and teamwork for grades K-8.
              </p>
              <div className={styles.facts}>
                <span className={styles.fact}>Breathwork</span>
                <span className={styles.fact}>Yoga</span>
                <span className={styles.fact}>Nutrition</span>
                <span className={styles.fact}>SEL</span>
              </div>
              <Link href="/youth-wellness" className={styles.cardLink}>
                Learn about Youth Wellness
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>
            </div>
          </div>

          {/* Right column */}
          <div className={styles.rightCol}>
            {/* Intramurals */}
            <div className={styles.cardSmall}>
              <div className={styles.cardSmallImage}>
                <span className={styles.badgeTeal}>SPORTS</span>
                <Image
                  src="/Images/intramurals/soccer-group.webp"
                  alt="Kids playing intramural soccer"
                  fill
                  className={styles.cardImg}
                />
              </div>
              <div className={styles.cardSmallContent}>
                <h3 className={styles.cardSmallTitle}>Intramural Sports</h3>
                <p className={styles.cardSmallDesc}>
                  Fun, inclusive sports leagues for all skill levels.
                </p>
                <Link href="/intramural-sports" className={styles.cardLink}>
                  Learn more
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 8h10M9 4l4 4-4 4" />
                  </svg>
                </Link>
              </div>
            </div>

            {/* Camp Shape */}
            <div className={styles.cardSmall}>
              <div className={styles.cardSmallImage}>
                <span className={styles.badgeOrange}>SUMMER</span>
                <Image
                  src="/Images/wellness/gym-stretch.webp"
                  alt="Kids stretching at summer camp"
                  fill
                  className={styles.cardImg}
                />
              </div>
              <div className={styles.cardSmallContent}>
                <h3 className={styles.cardSmallTitle}>Camp Shape</h3>
                <p className={styles.cardSmallDesc}>
                  Summer wellness camp for ages 6-14.
                </p>
                <a
                  href="http://campshape.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.cardLink}
                >
                  Visit campshape.org
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M9 3L3 9M9 3H5M9 3V7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Staff Wellness - Wide bottom card */}
          <div className={styles.cardWide}>
            <div className={styles.cardWideIcon}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className={styles.cardWideContent}>
              <h3 className={styles.cardWideTitle}>Staff Wellness</h3>
              <p className={styles.cardWideDesc}>
                Workshops for educators and staff on stress management,
                mindfulness, and team wellness.
              </p>
            </div>
            <Link href="/corporate-training" className={styles.cardWideCta}>
              Learn more
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
