import Link from "next/link";
import styles from "./AudienceCards.module.css";

export default function AudienceCards({ id }) {
  return (
    <section className={styles.section} id={id}>
      <div className={styles.wrap}>
        <p className={styles.eyebrow}>WHO WE SERVE</p>
        <h2 className={styles.heading}>Start where you are</h2>
        <div className={styles.grid}>
          {/* Schools */}
          <div className={styles.card}>
            <span className={styles.icon} style={{ background: "var(--tealL, #DDF0F3)" }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2F8C9E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6M2 10l10-6 10 6"/>
              </svg>
            </span>
            <h3 className={styles.title}>Schools and districts</h3>
            <p className={styles.desc}>Fully staffed programs that run before, during or after school.</p>
            <ul className={styles.list}>
              <li>8-week wellness and yoga</li>
              <li>Intramural soccer and softball</li>
              <li>Wellness for your staff</li>
            </ul>
            <Link href="/contact?interest=school" className={styles.go}>Bring us to your school ›</Link>
          </div>

          {/* Parents */}
          <div className={styles.card}>
            <span className={styles.icon} style={{ background: "var(--orangeL, #FDEBD9)" }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#C2621A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="7" r="3"/>
                <circle cx="17" cy="9" r="2.2"/>
                <path d="M3 20c.8-3.6 3.2-5.5 6-5.5s5.2 1.9 6 5.5M15 15c.6-.2 1.3-.3 2-.3 2.4 0 4 1.5 4.6 4.3"/>
              </svg>
            </span>
            <h3 className={styles.title}>Parents and families</h3>
            <p className={styles.desc}>Find a program at your child&apos;s school, or sign up for summer camp.</p>
            <ul className={styles.list}>
              <li>See what&apos;s at your school</li>
              <li>Camp Shape summer camp</li>
              <li>Parents&apos; days to join in</li>
            </ul>
            <Link href="/contact?interest=parent" className={styles.go}>Find a program ›</Link>
          </div>

          {/* Staff */}
          <div className={styles.card}>
            <span className={styles.icon} style={{ background: "#E8ECF8" }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1F3168" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="7" width="18" height="13" rx="2"/>
                <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>
              </svg>
            </span>
            <h3 className={styles.title}>Educators and staff</h3>
            <p className={styles.desc}>Yoga, breathwork and fitness that help your team feel their best.</p>
            <ul className={styles.list}>
              <li>On-site yoga and mobility</li>
              <li>Breathwork sessions</li>
              <li>SEL training workshops</li>
            </ul>
            <Link href="/corporate-training" className={styles.go}>Explore staff wellness ›</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
