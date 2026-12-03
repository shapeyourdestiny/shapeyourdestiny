import Link from "next/link";
import styles from "./FinalCTA.module.css";

export default function FinalCTA() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.mainCard}>
            <h2 className={styles.mainHeading}>Bring the program to your school</h2>
            <p className={styles.mainDesc}>
              We plan it, staff it and run it. Tell us your days and times and we&apos;ll take it from there.
            </p>
            <Link href="/contact?interest=school" className={styles.btnPrimary}>
              Bring this program to my school
            </Link>
          </div>

          <div className={styles.sideCards}>
            <div className={`${styles.sideCard} ${styles.cardWhite}`}>
              <h3 className={styles.sideHeading}>Parent with a question?</h3>
              <p className={styles.sideDesc}>
                We&apos;d love to tell you more about the program at your child&apos;s school.
              </p>
              <Link href="/contact?interest=parent" className={styles.link}>
                Contact us
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </Link>
            </div>

            <div className={`${styles.sideCard} ${styles.cardOrange}`}>
              <h3 className={styles.sideHeading}>Help us reach more kids</h3>
              <p className={styles.sideDesc}>
                Donations bring whole-child wellness to more schools.
              </p>
              <a
                href="https://www.paypal.com/donate/?hosted_button_id=YOUR_BUTTON_ID"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
              >
                Donate to Shape Your Destiny
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
