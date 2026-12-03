import Image from "next/image";
import styles from "./Partners.module.css";

const PARTNERS = [
  { src: "/Images/partner3.png", alt: "Partner school district" },
  { src: "/Images/partner4.webp", alt: "Partner educational organization" },
  { src: "/Images/partner5.png", alt: "Partner elementary school" },
  { src: "/Images/Garden-City-Community-College-NSKS.jpg", alt: "Garden City Community College" },
  { src: "/Images/partner7.png", alt: "Partner school" },
  { src: "/Images/partner10.png", alt: "Partner institution" },
];

export default function Partners() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.inner}>
          <div className={styles.grid}>
            <div className={styles.label}>
              Schools and Organizations We Work With
              <span className={styles.labelSub}>From elementary schools to universities across California</span>
            </div>
            <div className={styles.logos}>
              {PARTNERS.map((partner, i) => (
                <Image
                  key={i}
                  src={partner.src}
                  alt={partner.alt}
                  width={100}
                  height={50}
                  className={styles.logo}
                  style={{ objectFit: "contain" }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
