import Link from "next/link";
import styles from "./ResearchSection.module.css";

const RESEARCH_CARDS = [
  {
    slug: "yoga-breathwork",
    title: "Yoga and breathwork",
    summary: "A 12-week program was linked to better social skills and lower anxiety.",
    color: "#2F8C9E",
    bgColor: "#DDF0F3",
  },
  {
    slug: "mindfulness",
    title: "Mindfulness",
    summary: "Linked to greater emotional control and better peer relationships.",
    color: "#1F3F91",
    bgColor: "#E6E9F5",
  },
  {
    slug: "confidence-building-skills",
    title: "Confidence building",
    summary: "Structure and routines support self-discipline and focus.",
    color: "#F29A4A",
    bgColor: "#FDEBD9",
  },
  {
    slug: "foundations-of-fitness-sports",
    title: "Fitness and sports",
    summary: "Structured activity is linked to higher self-esteem.",
    color: "#4E9A5B",
    bgColor: "#E4F3E6",
  },
  {
    slug: "nutrition",
    title: "Nutrition",
    summary: "Childhood obesity rates have risen sharply since 1980.",
    color: "#2B4FA3",
    bgColor: "#E6E9F5",
  },
  {
    slug: "hydration",
    title: "Hydration",
    summary: "Many kids drink less water than recommended.",
    color: "#2F8C9E",
    bgColor: "#DDF0F3",
  },
];

function ResearchIcon({ title: _title }) {
  // Simple generic icon for all cards
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    </svg>
  );
}

export default function ResearchSection() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>Backed by Research</div>
          <h2 className={styles.heading}>Why this works</h2>
        </div>

        <div className={styles.grid}>
          {RESEARCH_CARDS.map((card) => (
            <div key={card.slug} className={styles.card}>
              <div className={styles.cardHeader}>
                <div
                  className={styles.iconWrap}
                  style={{ backgroundColor: card.bgColor, color: card.color }}
                >
                  <ResearchIcon title={card.title} />
                </div>
                <h3 className={styles.cardTitle}>{card.title}</h3>
              </div>
              <p className={styles.cardDesc}>{card.summary}</p>
              <Link href={`/youth-program/${card.slug}`} className={styles.readMore}>
                Read more
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
