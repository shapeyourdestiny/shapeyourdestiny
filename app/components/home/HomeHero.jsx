import Image from "next/image";
import Link from "next/link";
import styles from "./HomeHero.module.css";

export default function HomeHero() {
  return (
    <section className={styles.hero}>
      <div className={styles.bgCircle} aria-hidden="true" />
      <div className={styles.container}>
        <div className={styles.content}>
          <p className={styles.eyebrow}>YOUTH WELLNESS · SPORTS · CAMP · STAFF WELLNESS</p>
          <h1 className={styles.title}>
            Helping kids and schools <span className={styles.gold}>move, grow and thrive.</span>
          </h1>
          <p className={styles.intro}>
            Shape Your Destiny brings wellness, yoga, sports and summer camp to schools across the Inland Empire, plus wellness for the educators who care for them.
          </p>
          <div className={styles.ctas}>
            <Link href="/contact?interest=school" className={styles.btnOrange}>
              Bring a program to your school
            </Link>
            <a href="#programs" className={styles.btnGhost}>
              Explore programs
            </a>
          </div>
          <div className={styles.chips}>
            <span className={styles.chip}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>
              </svg>
              Wellness and yoga
            </span>
            <span className={styles.chip}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9"/>
                <path d="M12 7.5l3.5 2.5-1.3 4h-4.4l-1.3-4z"/>
              </svg>
              Intramural sports
            </span>
            <span className={styles.chip}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 20l9-15 9 15zM9.5 20l2.5-4 2.5 4"/>
              </svg>
              Summer camp
            </span>
            <span className={styles.chip}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3"/>
                <path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16 11h5M18.5 8.5v5"/>
              </svg>
              Staff wellness
            </span>
          </div>
        </div>

        <div className={styles.collage}>
          {/* Tag with heart icon */}
          <div className={styles.tag}>
            <span className={styles.tagIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C2621A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/>
              </svg>
            </span>
            Whole child approach
          </div>

          {/* Main circle - top right */}
          <div className={styles.circle1}>
            <div className={styles.circleRing1} />
            <div className={styles.circleInner1}>
              <Image
                src="/Images/home/yoga_team.webp"
                alt="Kids doing a partner yoga pose"
                width={320}
                height={320}
                className={styles.circleImg}
                priority
              />
            </div>
          </div>

          {/* Secondary circle - middle left */}
          <div className={styles.circle2}>
            <div className={styles.circleRing2} />
            <div className={styles.circleInner2}>
              <Image
                src="/Images/home/soccer.webp"
                alt="Kids playing intramural soccer"
                width={200}
                height={200}
                className={styles.circleImg}
              />
            </div>
          </div>

          {/* Third circle - bottom right */}
          <div className={styles.circle3}>
            <div className={styles.circleRing3} />
            <div className={styles.circleInner3}>
              <Image
                src="/Images/home/yoga_out.webp"
                alt="Kids doing yoga outdoors"
                width={160}
                height={160}
                className={styles.circleImg}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
