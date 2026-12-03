import styles from "../Journey.module.css";

const STAGES = [
  {
    num: 1,
    color: "teal",
    title: "Calma y conexion",
    description: "Respiracion, atencion plena, nombrar emociones, gratitud y amabilidad.",
  },
  {
    num: 2,
    color: "green",
    title: "Combustible y movimiento",
    description: "Como la comida y el agua nos dan energia, una rutina de ejercicio, y enfocarse con los cinco sentidos.",
  },
  {
    num: 3,
    color: "berry",
    title: "Mentalidad y buenas decisiones",
    description: "Hablarse positivamente, grupos de alimentos y etiquetas, y habitos sanos con las pantallas.",
  },
  {
    num: 4,
    color: "orange",
    title: "Celebrar",
    description: "Un reto final de bienestar, una ceremonia de medallas y un recuerdo para llevarse a casa.",
    isCelebrate: true,
  },
];

const FAVORITES = [
  "Probar bocadillos sanos",
  "Juegos con los cinco sentidos",
  "Juegos de yoga",
  "Retos de amabilidad",
  "Ceremonia de medallas",
];

export default function JourneyEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>El Camino</div>
          <h2 className={styles.heading}>De la primera respiracion al dia de medallas</h2>
          <p className={styles.subtitle}>Cada programa se construye sobre el anterior, para que los ninos crezcan un poco mas en cada clase.</p>
        </div>

        <div className={styles.stages}>
          {STAGES.map((stage) => (
            <div
              key={stage.num}
              className={`${styles.stage} ${stage.isCelebrate ? styles.celebrateCard : ""}`}
            >
              <div className={`${styles.stageNum} ${styles[`num${stage.color.charAt(0).toUpperCase() + stage.color.slice(1)}`]}`}>
                {stage.num}
              </div>
              <div>
                <h3 className={styles.stageTitle}>{stage.title}</h3>
                <p className={styles.stageDesc}>{stage.description}</p>
              </div>
            </div>
          ))}
        </div>

        <div className={styles.favorites}>
          <div className={styles.favoritesLabel}>Favoritos de los Ninos</div>
          <div className={styles.pills}>
            {FAVORITES.map((fav) => (
              <span key={fav} className={styles.pill}>{fav}</span>
            ))}
          </div>
        </div>

        <p className={styles.note}>
          Cualquier actividad con comida solo se hace despues de revisar la informacion de alergias de su escuela.
        </p>
      </div>
    </section>
  );
}
