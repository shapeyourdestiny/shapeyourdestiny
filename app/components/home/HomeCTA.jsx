import Link from "next/link";
import styles from "./HomeCTA.module.css";

const OPTIONS = [
  {
    label: "I'm with a school or district",
    sub: "Wellness, sports or staff programs",
    href: "/contact?interest=school",
  },
  {
    label: "I'm a parent",
    sub: "Find a program or summer camp",
    href: "/contact?interest=parent",
  },
  {
    label: "I want to coach",
    sub: "Join our team",
    href: "/join",
  },
];

export default function HomeCTA() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.card}>
          <div className={styles.circle} aria-hidden="true" />
          <div className={styles.left}>
            <h2 className={styles.heading}>Let&apos;s shape something great together</h2>
            <p className={styles.sub}>Tell us a little about your school or team and we&apos;ll get back to you within a couple of days.</p>
          </div>
          <div className={styles.pick}>
            {OPTIONS.map((option) => (
              <Link key={option.label} href={option.href} className={styles.pk}>
                <div className={styles.pkText}>
                  <span className={styles.pkLabel}>{option.label}</span>
                  <span className={styles.pkSub}>{option.sub}</span>
                </div>
                <span className={styles.pkArrow}>›</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
