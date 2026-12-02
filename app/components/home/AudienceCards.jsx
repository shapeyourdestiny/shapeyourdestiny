import Link from "next/link";
import styles from "./AudienceCards.module.css";

const CARDS = [
  {
    icon: "school",
    title: "Schools and districts",
    bullets: [
      "Before and after school wellness",
      "Intramural sports leagues",
      "Curriculum-aligned programs",
    ],
    link: "/contact?interest=school",
    linkText: "Bring us to your school",
  },
  {
    icon: "parent",
    title: "Parents and families",
    bullets: [
      "Find programs for your child",
      "Learn about our approach",
      "Understand our curriculum",
    ],
    link: "/contact?interest=parent",
    linkText: "Find a program",
  },
  {
    icon: "staff",
    title: "Educators and staff",
    bullets: [
      "Staff wellness workshops",
      "Stress management training",
      "Team building programs",
    ],
    link: "/corporate-training",
    linkText: "Learn more",
  },
];

function CardIcon({ type }) {
  switch (type) {
    case "school":
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 10l10-7 10 7" />
          <path d="M4 10v10h16V10" />
          <path d="M10 20v-6h4v6" />
        </svg>
      );
    case "parent":
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "staff":
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
          <path d="M12 12v.01" />
        </svg>
      );
    default:
      return null;
  }
}

export default function AudienceCards({ id }) {
  return (
    <section className={styles.section} id={id}>
      <div className={styles.container}>
        <span className={styles.eyebrow}>WHO WE SERVE</span>
        <h2 className={styles.heading}>Start where you are</h2>
        <div className={styles.grid}>
          {CARDS.map((card) => (
            <div key={card.title} className={styles.card}>
              <div className={styles.iconWrap}>
                <CardIcon type={card.icon} />
              </div>
              <h3 className={styles.cardTitle}>{card.title}</h3>
              <ul className={styles.bullets}>
                {card.bullets.map((bullet, i) => (
                  <li key={i}>{bullet}</li>
                ))}
              </ul>
              <Link href={card.link} className={styles.cardLink}>
                {card.linkText}
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
