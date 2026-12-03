import Image from "next/image";
import styles from "../ClassFlow.module.css";

const STOPS = [
  {
    num: 1,
    label: "Calma",
    color: "teal",
    title: "Yoga y respiracion",
    description: "Los ninos aprenden herramientas para calmar su cuerpo y manejar sus emociones.",
    image: "/Images/wellness/indoor-class.webp",
  },
  {
    num: 2,
    label: "Energia",
    color: "orange",
    title: "Ejercicio y juegos en grupo",
    description: "Fuerza, coordinacion y trabajo en equipo, mas una forma sana de liberar el estres.",
    image: "/Images/wellness/gym-stretch.webp",
  },
  {
    num: 3,
    label: "Combustible",
    color: "green",
    title: "Nutricion e hidratacion",
    description: "Lecciones cortas y practicas sobre comer bien y tomar suficiente agua.",
    image: "/Images/wellness/core-circle.webp",
  },
];

export default function ClassFlowEs() {
  return (
    <section id="flow" className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>Como Es Una Clase</div>
          <h2 className={styles.heading}>Tres paradas, en cada clase</h2>
          <p className={styles.subtitle}>Cada sesion va de calma, a energia, a combustible.</p>
        </div>

        <div className={styles.stops}>
          {STOPS.map((stop) => (
            <div key={stop.num} className={styles.stop}>
              <div className={styles.photoWrap}>
                <div className={styles.photo}>
                  <Image
                    src={stop.image}
                    alt=""
                    width={220}
                    height={220}
                  />
                </div>
                <span className={`${styles.pill} ${styles[`pill${stop.color.charAt(0).toUpperCase() + stop.color.slice(1)}`]}`}>
                  Parada {stop.num} - {stop.label}
                </span>
              </div>
              <h3 className={styles.stopTitle}>{stop.title}</h3>
              <p className={styles.stopDesc}>{stop.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
