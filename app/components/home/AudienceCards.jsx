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
              <svg width="26" height="26" viewBox="0 0 1200 1200" fill="#C2621A">
                <path d="m750.91 207.94c21.168 0 35.219-18.098 38.34-39.949 3.1445-21.984-19.523-40.309-38.34-39.949-24.602 0.48047-38.398 17.891-38.398 39.949 0 22.066 17.184 39.949 38.398 39.949z"/>
                <path d="m834.63 319.95c0-53.027 43.02-96.012 96.012-96.012 53.027 0 96.012 43.02 96.012 96.012 0 53.027-43.02 96.012-96.012 96.012-53.027 0-96.012-43.02-96.012-96.012z"/>
                <path d="m653.86 347.76c51.359 0 87.254-41.977 93-93.023 5.9531-52.668-34.285-98.496-85.691-98.496-51.359 0-100.33 47.113-100.33 98.496 0 51.387 41.625 93.023 93.023 93.023z"/>
                <path d="m508.98 696.3c0 36.047 28.691 62.617 63.875 65.281 44.676 3.3945 70.559-35.746 68.195-71.734-2.8906-43.754-32.914-58.824-68.195-58.824-35.289-0.003906-63.875 29.215-63.875 65.277z"/>
                <path d="m350.2 195.14c28.367 2.1602 44.855-22.715 43.32-45.59-1.8359-27.828-20.902-37.402-43.32-37.402-22.414 0-40.633 18.574-40.633 41.496 0 22.906 18.254 39.805 40.633 41.496z"/>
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
              <svg width="26" height="26" viewBox="0 0 1200 1200" fill="#1F3168">
                <path d="m1138.6 147.05-1081.1 85.301v502.45l313.82 26.074c2.6758 3.875 5.5742 7.7734 8.7383 11.727-0.1875 0.53906-0.27344 1.2617-0.51172 1.6484-11.625 19.102-9.8984 99.387-9.0391 125.26l-313.01-27.352v150.26h932.16l98.387-60.273-78.625-6.8633 0.78906-3.2383c11.176-46.723 11.363-105.59 10.438-137.19l121.9 10.137z"/>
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
