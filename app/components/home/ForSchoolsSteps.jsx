import styles from "./ForSchoolsSteps.module.css";

const STEPS = [
  {
    num: 1,
    title: "Tell us what you need",
    description:
      "Share your goals, grade levels, and schedule. We'll work with you to find the right fit.",
  },
  {
    num: 2,
    title: "We plan and staff it",
    description:
      "Our team handles curriculum planning, instructor scheduling, and all the logistics.",
  },
  {
    num: 3,
    title: "Our coaches show up",
    description:
      "Trained, background-checked instructors arrive ready to lead engaging sessions.",
  },
  {
    num: 4,
    title: "You see the results",
    description:
      "Track progress with regular check-ins, surveys, and program reports.",
  },
];

export default function ForSchoolsSteps() {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <span className={styles.eyebrow}>FOR SCHOOLS</span>
        <h2 className={styles.heading}>Easy for your school, from day one</h2>

        <div className={styles.steps}>
          {STEPS.map((step) => (
            <div key={step.num} className={styles.step}>
              <div className={styles.stepNum}>{step.num}</div>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepDesc}>{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
