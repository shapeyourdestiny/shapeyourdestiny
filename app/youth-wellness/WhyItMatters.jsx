import Image from "next/image";
import styles from "./WhyItMatters.module.css";

export default function WhyItMatters() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.content}>
            <div className={styles.eyebrow}>Why It Matters</div>
            <h2 className={styles.heading}>
              Kids face more pressure than ever. We give them{" "}
              <span className={styles.highlight}>tools they can use for life.</span>
            </h2>
            <p className={styles.description}>
              Children need ways to handle stress, build confidence and understand how their body, emotions and learning connect. That&apos;s the whole child, and that&apos;s what this program is built for.
            </p>
          </div>

          <div className={styles.quoteCard}>
            <svg className={styles.quoteIcon} viewBox="0 0 40 32" fill="currentColor">
              <path d="M0 20.8C0 12.267 5.6 5.067 16.8 0l2.8 4.8C10.133 9.067 7.2 13.867 8 18.4c.8-.267 1.733-.4 2.8-.4 4.8 0 8 3.2 8 7.2s-3.467 6.8-8 6.8C4.267 32 0 27.467 0 20.8zm21.6 0C21.6 12.267 27.2 5.067 38.4 0l2.8 4.8c-9.467 4.267-12.4 9.067-11.6 13.6.8-.267 1.733-.4 2.8-.4 4.8 0 8 3.2 8 7.2s-3.467 6.8-8 6.8c-6.533 0-10.8-4.533-10.8-11.2z"/>
            </svg>
            <p className={styles.quoteText}>
              When I asked a group of 3rd-5th graders if they&apos;d ever felt anxious, nearly every hand went up. That broke my heart, but it also gave me a mission.
            </p>
            <div className={styles.author}>
              <div className={styles.authorPhoto}>
                <Image
                  src="/Images/destiny.webp"
                  alt="Destiny Owen"
                  width={48}
                  height={48}
                />
              </div>
              <div>
                <div className={styles.authorName}>Destiny Owen</div>
                <div className={styles.authorTitle}>Founder, Shape Your Destiny</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
