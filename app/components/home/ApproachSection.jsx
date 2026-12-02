import Image from "next/image";
import styles from "./ApproachSection.module.css";

const PILLARS = [
  {
    icon: "move",
    color: "teal",
    title: "Move",
    description:
      "Physical activity that builds strength, coordination, and confidence through yoga, stretching, and active games.",
  },
  {
    icon: "breathe",
    color: "navy",
    title: "Breathe",
    description:
      "Breathing techniques and mindfulness practices that help kids manage stress and regulate emotions.",
  },
  {
    icon: "fuel",
    color: "orange",
    title: "Fuel",
    description:
      "Nutrition education that teaches kids about healthy eating and staying hydrated.",
  },
  {
    icon: "grow",
    color: "green",
    title: "Grow",
    description:
      "Social-emotional learning that builds confidence, teamwork, and resilience.",
  },
];

function PillarIcon({ type }) {
  switch (type) {
    case "move":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8c0-2.2-1.8-4-4-4S10 5.8 10 8c0 1.5.8 2.8 2 3.4V17h4v-5.6c1.2-.6 2-1.9 2-3.4z" />
          <path d="M12 17v4" />
          <path d="M8 21h8" />
        </svg>
      );
    case "breathe":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22c4-4 8-7 8-12a8 8 0 1 0-16 0c0 5 4 8 8 12z" />
          <path d="M12 10v4" />
          <path d="M10 12h4" />
        </svg>
      );
    case "fuel":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a7 7 0 0 1 7 7c0 2.4-1.2 4.5-3 5.7V17a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-2.3c-1.8-1.2-3-3.3-3-5.7a7 7 0 0 1 7-7z" />
          <path d="M10 22h4" />
          <path d="M9 17v5" />
          <path d="M15 17v5" />
        </svg>
      );
    case "grow":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22V8" />
          <path d="M5 12H2a10 10 0 0 0 10 10" />
          <path d="M22 12h-3a10 10 0 0 1-7 9.5" />
          <path d="M8 5.5a4 4 0 0 1 8 0 4 4 0 0 1-4 4 4 4 0 0 1-4-4z" />
        </svg>
      );
    default:
      return null;
  }
}

export default function ApproachSection() {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <div className={styles.content}>
          <span className={styles.eyebrow}>OUR APPROACH</span>
          <h2 className={styles.heading}>
            The whole child, not just the workout
          </h2>
          <p className={styles.intro}>
            At Shape Your Destiny, we know kids need more than fitness or
            nutrition alone. True growth happens when children connect the
            dots—seeing that moving their bodies and eating well also shapes how
            they feel emotionally.
          </p>

          <div className={styles.pillars}>
            {PILLARS.map((pillar) => (
              <div key={pillar.title} className={styles.pillar}>
                <div
                  className={`${styles.pillarIcon} ${styles[`pillarIcon${pillar.color.charAt(0).toUpperCase() + pillar.color.slice(1)}`]}`}
                >
                  <PillarIcon type={pillar.icon} />
                </div>
                <div className={styles.pillarContent}>
                  <h3 className={styles.pillarTitle}>{pillar.title}</h3>
                  <p className={styles.pillarDesc}>{pillar.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.photos}>
          <div className={styles.photoMain}>
            <Image
              src="/Images/wellness/core-circle.webp"
              alt="Kids doing core exercises in a circle"
              width={380}
              height={480}
              className={styles.photoImg}
            />
          </div>
          <div className={styles.photoOverlay}>
            <Image
              src="/Images/wellness/gym-stretch.webp"
              alt="Kids stretching in the gym"
              width={200}
              height={260}
              className={styles.photoImg}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
