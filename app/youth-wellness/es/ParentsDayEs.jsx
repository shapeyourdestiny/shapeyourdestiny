import Image from "next/image";
import styles from "../ParentsDay.module.css";

const BENEFITS = [
  {
    icon: "join",
    text: "Unase a su hijo en la clase",
  },
  {
    icon: "tools",
    text: "Aprenda las herramientas que pueden usar en casa",
  },
  {
    icon: "coach",
    text: "Conozca al instructor de su hijo",
  },
];

function BenefitIcon({ type }) {
  switch (type) {
    case "join":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="3"/>
          <path d="M12 8v4"/>
          <circle cx="6" cy="10" r="2"/>
          <circle cx="18" cy="10" r="2"/>
          <path d="M6 12v3a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3"/>
        </svg>
      );
    case "tools":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z"/>
          <path d="M2 17l10 5 10-5"/>
          <path d="M2 12l10 5 10-5"/>
        </svg>
      );
    case "coach":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="7" r="4"/>
          <path d="M5.5 21a8.38 8.38 0 0 1 13 0"/>
        </svg>
      );
    default:
      return null;
  }
}

export default function ParentsDayEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.photoWrap}>
            <div className={styles.photo}>
              <Image
                src="/Images/wellness/outdoor-class.webp"
                alt="Padres y ninos haciendo yoga juntos durante el Dia de Padres"
                width={560}
                height={420}
              />
            </div>
            <div className={styles.sticker}>Familias bienvenidas</div>
          </div>

          <div className={styles.content}>
            <div className={styles.eyebrow}>Dia de Padres</div>
            <h2 className={styles.heading}>Vengan a jugar con nosotros</h2>
            <p className={styles.description}>
              Cada programa incluye un Dia de Padres. Las familias vienen a clase, ponen un tapete junto a sus hijos y ven de primera mano lo que estan aprendiendo.
            </p>

            <div className={styles.benefits}>
              {BENEFITS.map((benefit) => (
                <div key={benefit.text} className={styles.benefit}>
                  <div className={styles.benefitIcon}>
                    <BenefitIcon type={benefit.icon} />
                  </div>
                  <span className={styles.benefitText}>{benefit.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
