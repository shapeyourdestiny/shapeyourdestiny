import styles from "./ForSchoolsSteps.module.css";

const STEPS = [
  {
    num: 1,
    title: "Tell us what you need",
    desc: "Pick a program, days and times that work for your campus.",
  },
  {
    num: 2,
    title: "We plan and staff it",
    desc: "We build the schedule and assign trained coaches.",
  },
  {
    num: 3,
    title: "Our coaches show up",
    desc: "Every class runs with our curriculum and equipment.",
  },
  {
    num: 4,
    title: "You see the results",
    desc: "We check in with your staff and share their feedback.",
  },
];

export default function ForSchoolsSteps() {
  return (
    <section id="for-schools" className={styles.section}>
      <div className={styles.wrap}>
        <p className={styles.eyebrow}>FOR SCHOOLS</p>
        <h2 className={styles.heading}>Easy for your school, from day one</h2>
        <p className={styles.sub}>We handle the planning, staffing and scheduling, so your team doesn&apos;t have to.</p>
        <div className={styles.steps}>
          {STEPS.map((step) => (
            <div key={step.num} className={styles.step}>
              <span className={styles.num}>{step.num}</span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepDesc}>{step.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
