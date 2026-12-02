import Image from "next/image";
import styles from "./HomeTrustBar.module.css";

const PARTNERS = [
  { src: "/Images/partner3.png", alt: "Claremont McKenna College" },
  { src: "/Images/partner4.webp", alt: "Chino Valley Unified School District" },
  { src: "/Images/partner5.png", alt: "Etiwanda School District" },
  { src: "/Images/partner7.png", alt: "Fontana Unified School District" },
  { src: "/Images/partner9.png", alt: "Startup Smartup" },
  { src: "/Images/partner10.png", alt: "University of Redlands" },
];

export default function HomeTrustBar() {
  const looped = [...PARTNERS, ...PARTNERS];

  return (
    <section className={styles.trust}>
      <div className={styles.card}>
        <b className={styles.label}>Trusted by schools and districts across the IE</b>
        <div className={styles.marquee}>
          <div className={styles.track}>
            {looped.map((partner, i) => (
              <div key={i} className={styles.logoWrap} aria-hidden={i >= PARTNERS.length}>
                <Image
                  src={partner.src}
                  alt={i < PARTNERS.length ? partner.alt : ""}
                  width={100}
                  height={46}
                  className={styles.logo}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
