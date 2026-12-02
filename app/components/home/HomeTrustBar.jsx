import Image from "next/image";
import styles from "./HomeTrustBar.module.css";

const PARTNERS = [
  { src: "/Images/partner3.png", alt: "Partner" },
  { src: "/Images/partner4.webp", alt: "Partner" },
  { src: "/Images/partner5.png", alt: "Partner" },
  { src: "/Images/partner7.png", alt: "Partner" },
  { src: "/Images/partner9.png", alt: "Partner" },
  { src: "/Images/partner10.png", alt: "Partner" },
];

export default function HomeTrustBar() {
  return (
    <section className={styles.trust}>
      <div className={styles.wrap}>
        <div className={styles.card}>
          <b className={styles.label}>Trusted by schools and<br />districts across the IE</b>
          <div className={styles.logos}>
            {PARTNERS.map((partner, i) => (
              <Image
                key={i}
                src={partner.src}
                alt={partner.alt}
                width={100}
                height={46}
                className={styles.logo}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
