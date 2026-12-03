import styles from "./Journey.module.css";

const STAGES = [
  {
    num: 1,
    color: "teal",
    title: "Calm and connect",
    description: "Breathing, mindfulness, naming emotions, gratitude and kindness.",
  },
  {
    num: 2,
    color: "green",
    title: "Fuel and move",
    description: "How food and water power us, a workout routine, and focusing with all five senses.",
  },
  {
    num: 3,
    color: "berry",
    title: "Mindset and smart choices",
    description: "Positive self-talk, food groups and labels, and healthy screen habits.",
  },
  {
    num: 4,
    color: "orange",
    title: "Celebrate",
    description: "A final wellness challenge, a medal ceremony and a keepsake to remember it all.",
    isCelebrate: true,
  },
];

const FAVORITES = [
  "Healthy snack tasting",
  "Five senses focus games",
  "Yoga games",
  "Kindness challenges",
  "Take-home healthy recipe",
  "Medal ceremony",
];

export default function Journey() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>The Journey</div>
          <h2 className={styles.heading}>From first breath to medal day</h2>
          <p className={styles.subtitle}>Each program builds on itself, so kids grow a little more every class.</p>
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
          <div className={styles.favoritesLabel}>Kid Favorites</div>
          <div className={styles.pills}>
            {FAVORITES.map((fav) => (
              <span key={fav} className={styles.pill}>{fav}</span>
            ))}
          </div>
        </div>

        <p className={styles.note}>
          Any food activity happens only after we check your school&apos;s allergy information.
        </p>
      </div>
    </section>
  );
}
