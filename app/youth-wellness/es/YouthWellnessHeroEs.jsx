import Image from "next/image";
import Link from "next/link";
import styles from "../YouthWellnessHero.module.css";

export default function YouthWellnessHeroEs() {
  return (
    <section className={styles.hero}>
      <div className={styles.circleOverlay} aria-hidden="true" />

      <div className={`wrap ${styles.inner}`}>
        <div className={styles.content}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/#programs">Programas</Link>
            <span> &gt; </span>
            <span>Bienestar y Yoga para Jovenes</span>
          </nav>

          <div className={styles.tags}>
            <span className={`${styles.tag} ${styles.tagOrange}`}>Programa de 8 Semanas</span>
            <span className={`${styles.tag} ${styles.tagOutline}`}>Kinder a 5to grado</span>
            <span className={`${styles.tag} ${styles.tagOutline}`}>Antes o despues de clases</span>
          </div>

          <h1 className={styles.headline}>
            <span className={styles.lineWhite}>Cuerpos sanos.</span>
            <span className={styles.lineTeal}>Mentes tranquilas.</span>
            <span className={styles.lineGold}>Corazones seguros.</span>
          </h1>

          <p className={styles.description}>
            Un programa de 8 semanas donde los ninos aprenden yoga, respiracion, ejercicio, nutricion y trabajo en equipo, y como todo esto les ayuda a sentirse mejor.
          </p>

          <div className={styles.photos} aria-hidden="true">
            <div className={styles.dashedRing} />

            <div className={styles.photoLarge}>
              <Image
                src="/Images/home/yoga_circle.webp"
                alt=""
                width={380}
                height={380}
                sizes="(max-width: 860px) 220px, 380px"
                priority
              />
            </div>

            <div className={styles.photoMedium}>
              <Image
                src="/Images/wellness/partner-pose.webp"
                alt=""
                width={210}
                height={210}
                sizes="(max-width: 860px) 140px, 210px"
              />
            </div>

            <div className={styles.photoSmall}>
              <Image
                src="/Images/wellness/outdoor-class.webp"
                alt=""
                width={150}
                height={150}
                sizes="(max-width: 860px) 100px, 150px"
              />
            </div>

            <div className={`${styles.sticker} ${styles.stickerWhite}`}>
              <svg className={styles.stickerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
                <path d="M12 6v6l4 2"/>
              </svg>
              Respira profundo
            </div>

            <div className={`${styles.sticker} ${styles.stickerOrange}`}>
              Dia de Padres incluido
            </div>
          </div>

          <div className={styles.ctas}>
            <Link href="/contact?interest=school" className={styles.btnPrimary}>
              Traer este programa a mi escuela
            </Link>
            <a href="#flow" className={styles.btnGhost}>
              Ver como es una clase
            </a>
          </div>
        </div>

        <div className={styles.photosDesktop} aria-hidden="true">
          <div className={styles.dashedRing} />

          <div className={styles.photoLarge}>
            <Image
              src="/Images/home/yoga_circle.webp"
              alt=""
              width={380}
              height={380}
              sizes="380px"
              priority
            />
          </div>

          <div className={styles.photoMedium}>
            <Image
              src="/Images/wellness/partner-pose.webp"
              alt=""
              width={210}
              height={210}
              sizes="210px"
            />
          </div>

          <div className={styles.photoSmall}>
            <Image
              src="/Images/wellness/outdoor-class.webp"
              alt=""
              width={150}
              height={150}
              sizes="150px"
            />
          </div>

          <div className={`${styles.sticker} ${styles.stickerWhite}`}>
            <svg className={styles.stickerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
              <path d="M12 6v6l4 2"/>
            </svg>
            Respira profundo
          </div>

          <div className={`${styles.sticker} ${styles.stickerOrange}`}>
            Dia de Padres incluido
          </div>
        </div>
      </div>
    </section>
  );
}
