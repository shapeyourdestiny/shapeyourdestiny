import Image from "next/image";
import styles from "./HomeTrustBar.module.css";

const PARTNERS = [
  { src: "/Images/partner3.png", alt: "Partner school district" },
  { src: "/Images/partner4.webp", alt: "Partner educational organization" },
  { src: "/Images/partner5.png", alt: "Partner elementary school" },
  { src: "/Images/Garden-City-Community-College-NSKS.jpg", alt: "Garden City Community College" },
  { src: "/Images/partner7.png", alt: "Partner school" },
  { src: "/Images/partner9.png", alt: "Partner organization" },
  { src: "/Images/partner10.png", alt: "Partner institution" },
];

export default function HomeTrustBar() {
  return (
    <section className={styles.trustBar}>
      <div className={styles.card}>
        <p className={styles.label}>Trusted by schools and districts across the IE</p>
        <div className={styles.logos}>
          {PARTNERS.map((partner, i) => (
            <div className={styles.logoWrap} key={i}>
              <Image
                src={partner.src}
                alt={partner.alt}
                width={100}
                height={50}
                className={styles.logo}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
