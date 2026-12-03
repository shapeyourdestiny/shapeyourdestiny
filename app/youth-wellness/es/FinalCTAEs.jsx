import Link from "next/link";
import styles from "../FinalCTA.module.css";

export default function FinalCTAEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.mainCard}>
            <h2 className={styles.mainHeading}>Traiga el programa a su escuela</h2>
            <p className={styles.mainDesc}>
              Nosotros lo planeamos, lo organizamos y lo dirigimos. Diganos sus dias y horarios y nosotros nos encargamos del resto.
            </p>
            <Link href="/contact?interest=school" className={styles.btnPrimary}>
              Traer este programa a mi escuela
            </Link>
          </div>

          <div className={styles.sideCards}>
            <div className={`${styles.sideCard} ${styles.cardWhite}`}>
              <h3 className={styles.sideHeading}>Padre con una pregunta?</h3>
              <p className={styles.sideDesc}>
                Nos encantaria contarle mas sobre el programa en la escuela de su hijo.
              </p>
              <Link href="/contact?interest=parent" className={styles.link}>
                Contactenos
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </Link>
            </div>

            <div className={`${styles.sideCard} ${styles.cardOrange}`}>
              <h3 className={styles.sideHeading}>Ayudenos a llegar a mas ninos</h3>
              <p className={styles.sideDesc}>
                Las donaciones llevan bienestar a mas escuelas.
              </p>
              <a
                href="https://www.paypal.com/donate/?hosted_button_id=YOUR_BUTTON_ID"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
              >
                Donar a Shape Your Destiny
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
