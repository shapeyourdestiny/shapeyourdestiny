import Image from "next/image";
import Link from "next/link";
import styles from "./TeamPreview.module.css";

const TEAM = [
  { src: "/Images/heather.webp", alt: "Heather - Program Director" },
  { src: "/Images/alexis.webp", alt: "Alexis - Wellness Instructor" },
  { src: "/Images/eihab.webp", alt: "Eihab - Sports Coach" },
  { src: "/Images/leila.webp", alt: "Leila - Wellness Instructor" },
];

export default function TeamPreview() {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <div className={styles.content}>
          <span className={styles.eyebrow}>OUR TEAM</span>
          <h2 className={styles.heading}>
            Coaches who meet kids where they are
          </h2>
          <p className={styles.intro}>
            Every instructor is trained, background-checked, and passionate
            about helping kids build confidence through movement and
            mindfulness.
          </p>
          <Link href="/our-team" className={styles.btn}>
            Meet our team
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </Link>
        </div>

        <div className={styles.photos}>
          {TEAM.map((member, i) => (
            <div
              key={i}
              className={`${styles.photo} ${styles[`photo${i + 1}`]}`}
            >
              <Image
                src={member.src}
                alt={member.alt}
                width={160}
                height={200}
                className={styles.photoImg}
              />
            </div>
          ))}
        </div>

        <div className={styles.hiringCard}>
          <div className={styles.hiringIcon}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className={styles.hiringContent}>
            <h3 className={styles.hiringTitle}>Love working with kids?</h3>
            <p className={styles.hiringDesc}>
              We&apos;re hiring wellness instructors and sports coaches across the
              Inland Empire.
            </p>
          </div>
          <Link href="/join" className={styles.hiringBtn}>
            Join our team
          </Link>
        </div>
      </div>
    </section>
  );
}
