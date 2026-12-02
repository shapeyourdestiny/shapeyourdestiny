import Image from "next/image";
import Link from "next/link";
import styles from "./TeamPreview.module.css";

const TEAM = [
  { src: "/Images/home/heather.webp", alt: "Coach Heather" },
  { src: "/Images/home/alexis.webp", alt: "Coach Alexis", stagger: true },
  { src: "/Images/home/eihab.webp", alt: "Coach Eihab" },
  { src: "/Images/home/leila.webp", alt: "Coach Leila", stagger: true },
];

export default function TeamPreview() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.grid}>
          <div className={styles.content}>
            <p className={styles.eyebrow}>OUR TEAM</p>
            <h2 className={styles.heading}>Coaches who meet kids where they are</h2>
            <p className={styles.sub}>Shy, full of energy, or somewhere in between, our coaches create a safe, encouraging space for every child.</p>
            <div className={styles.ctas}>
              <Link href="/our-team" className={styles.btn}>Meet our team</Link>
            </div>
            <div className={styles.joinCard}>
              <div className={styles.joinText}>
                <b className={styles.joinTitle}>Love working with kids?</b>
                <span className={styles.joinDesc}>We&apos;re hiring coaches for wellness and sports.</span>
              </div>
              <Link href="/join" className={styles.joinBtn}>Join our team</Link>
            </div>
          </div>
          <div className={styles.faces}>
            {TEAM.map((member, i) => (
              <div
                key={i}
                className={styles.face}
                style={member.stagger ? { marginTop: 28 } : undefined}
              >
                <Image
                  src={member.src}
                  alt={member.alt}
                  fill
                  className={styles.faceImg}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
