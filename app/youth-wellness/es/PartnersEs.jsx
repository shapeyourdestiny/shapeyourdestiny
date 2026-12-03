import Image from "next/image";
import styles from "../Partners.module.css";

const PARTNERS = [
  { src: "/Images/partner3.png", alt: "Distrito escolar asociado" },
  { src: "/Images/partner4.webp", alt: "Organizacion educativa asociada" },
  { src: "/Images/partner5.png", alt: "Escuela primaria asociada" },
  { src: "/Images/Garden-City-Community-College-NSKS.jpg", alt: "Garden City Community College" },
  { src: "/Images/partner7.png", alt: "Escuela asociada" },
  { src: "/Images/partner10.png", alt: "Institucion asociada" },
];

export default function PartnersEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.inner}>
          <div className={styles.grid}>
            <div className={styles.label}>
              Escuelas y Organizaciones con las que Trabajamos
              <span className={styles.labelSub}>Desde escuelas primarias hasta universidades en California</span>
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
