import Image from "next/image";
import styles from "./ApproachSection.module.css";

export default function ApproachSection() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.photos}>
          <div className={styles.photoA}>
            <Image src="/Images/home/yoga_circle.webp" alt="Kids working together on mats" fill className={styles.img} />
          </div>
          <div className={styles.photoB}>
            <Image src="/Images/home/yoga_gym.webp" alt="Kids stretching in a gym" fill className={styles.img} />
          </div>
        </div>
        <div className={styles.content}>
          <p className={styles.eyebrow}>OUR APPROACH</p>
          <h2 className={styles.heading}>The whole child, not just the workout</h2>
          <p className={styles.sub}>Kids grow when they connect the dots: moving their bodies and eating well also shape how they feel. That&apos;s the thread through every program we run.</p>
          <div className={styles.pillars}>
            <div className={styles.pil}>
              <b className={styles.pilTitle}>
                <i className={styles.pilIcon} style={{ background: "var(--tealL, #DDF0F3)" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2F8C9E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="5" r="2"/>
                    <path d="M4 21l4-7 4 2 4-2 4 7M12 7v9"/>
                  </svg>
                </i>
                Move
              </b>
              <p className={styles.pilDesc}>Yoga, sports and fitness that feel like play.</p>
            </div>
            <div className={styles.pil}>
              <b className={styles.pilTitle}>
                <i className={styles.pilIcon} style={{ background: "var(--orangeL, #FDEBD9)" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C2621A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 12c3-4 5 4 8 0s5 4 8 0"/>
                  </svg>
                </i>
                Breathe
              </b>
              <p className={styles.pilDesc}>Tools to calm down, focus and reset.</p>
            </div>
            <div className={styles.pil}>
              <b className={styles.pilTitle}>
                <i className={styles.pilIcon} style={{ background: "var(--orangeL, #FDEBD9)" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C2621A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>
                  </svg>
                </i>
                Fuel
              </b>
              <p className={styles.pilDesc}>Simple lessons on food and water.</p>
            </div>
            <div className={styles.pil}>
              <b className={styles.pilTitle}>
                <i className={styles.pilIcon} style={{ background: "var(--tealL, #DDF0F3)" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2F8C9E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20V10M8 14l4-4 4 4M5 20h14"/>
                  </svg>
                </i>
                Grow
              </b>
              <p className={styles.pilDesc}>Confidence, teamwork and kindness.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
