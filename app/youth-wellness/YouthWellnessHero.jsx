import Image from "next/image";
import Link from "next/link";
import styles from "./YouthWellnessHero.module.css";

export default function YouthWellnessHero() {
  return (
    <section className={styles.hero}>
      <div className={styles.circleOverlay} aria-hidden="true" />

      <div className={`wrap ${styles.inner}`}>
        <div className={styles.content}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/#programs">Programs</Link>
            <span> &gt; </span>
            <span>Youth Wellness and Yoga</span>
          </nav>

          <div className={styles.tags}>
            <span className={`${styles.tag} ${styles.tagOrange}`}>8-Week Program</span>
            <span className={`${styles.tag} ${styles.tagOutline}`}>Grades K to 5</span>
            <span className={`${styles.tag} ${styles.tagOutline}`}>Before or after school</span>
          </div>

          <h1 className={styles.headline}>
            <span className={styles.lineWhite}>Healthy bodies.</span>
            <span className={styles.lineTeal}>Calm minds.</span>
            <span className={styles.lineGold}>Confident hearts.</span>
          </h1>

          <p className={styles.description}>
            An 8-week program where kids learn yoga, breathwork, fitness, nutrition and teamwork, and how all of it helps them feel their best.
          </p>

          <div className={styles.photos} aria-hidden="true">
            <div className={styles.dashedRing} />

            <div className={styles.photoLarge}>
              <Image
                src="/Images/home/yoga_circle.webp"
                alt=""
                width={380}
                height={380}
                sizes="(max-width: 860px) 220px, 380px"
                priority
              />
            </div>

            <div className={styles.photoMedium}>
              <Image
                src="/Images/wellness/partner-pose.webp"
                alt=""
                width={210}
                height={210}
                sizes="(max-width: 860px) 140px, 210px"
              />
            </div>

            <div className={styles.photoSmall}>
              <Image
                src="/Images/wellness/outdoor-class.webp"
                alt=""
                width={150}
                height={150}
                sizes="(max-width: 860px) 100px, 150px"
              />
            </div>

            <div className={`${styles.sticker} ${styles.stickerWhite}`}>
              <svg className={styles.stickerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
                <path d="M12 6v6l4 2"/>
              </svg>
              Breathe it out
            </div>

            <div className={`${styles.sticker} ${styles.stickerOrange}`}>
              Parents&apos; Day included
            </div>
          </div>

          <div className={styles.ctas}>
            <Link href="/contact?interest=school" className={styles.btnPrimary}>
              Bring this program to my school
            </Link>
            <a href="#flow" className={styles.btnGhost}>
              See how a class flows
            </a>
          </div>
        </div>

        <div className={styles.photosDesktop} aria-hidden="true">
          <div className={styles.dashedRing} />

          <div className={styles.photoLarge}>
            <Image
              src="/Images/home/yoga_circle.webp"
              alt=""
              width={380}
              height={380}
              sizes="380px"
              priority
            />
          </div>

          <div className={styles.photoMedium}>
            <Image
              src="/Images/wellness/partner-pose.webp"
              alt=""
              width={210}
              height={210}
              sizes="210px"
            />
          </div>

          <div className={styles.photoSmall}>
            <Image
              src="/Images/wellness/outdoor-class.webp"
              alt=""
              width={150}
              height={150}
              sizes="150px"
            />
          </div>

          <div className={`${styles.sticker} ${styles.stickerWhite}`}>
            <svg className={styles.stickerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
              <path d="M12 6v6l4 2"/>
            </svg>
            Breathe it out
          </div>

          <div className={`${styles.sticker} ${styles.stickerOrange}`}>
            Parents&apos; Day included
          </div>
        </div>
      </div>
    </section>
  );
}
