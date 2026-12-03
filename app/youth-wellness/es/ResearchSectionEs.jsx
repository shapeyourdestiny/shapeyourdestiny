import Link from "next/link";
import styles from "../ResearchSection.module.css";

const RESEARCH_CARDS = [
  {
    slug: "yoga-breathwork",
    title: "Yoga y respiracion",
    summary: "Un programa de 12 semanas se relaciono con mejores habilidades sociales y menos ansiedad.",
    color: "#2F8C9E",
    bgColor: "#DDF0F3",
  },
  {
    slug: "mindfulness",
    title: "Atencion plena",
    summary: "Se relaciona con mejor control de emociones y mejores relaciones con otros ninos.",
    color: "#1F3F91",
    bgColor: "#E6E9F5",
  },
  {
    slug: "confidence-building-skills",
    title: "Construir confianza",
    summary: "La estructura y las rutinas ayudan con la disciplina y la concentracion.",
    color: "#F29A4A",
    bgColor: "#FDEBD9",
  },
  {
    slug: "foundations-of-fitness-sports",
    title: "Ejercicio y deportes",
    summary: "La actividad organizada se relaciona con mayor autoestima.",
    color: "#4E9A5B",
    bgColor: "#E4F3E6",
  },
  {
    slug: "nutrition",
    title: "Nutricion",
    summary: "Las tasas de obesidad infantil han subido mucho desde 1980.",
    color: "#2B4FA3",
    bgColor: "#E6E9F5",
  },
  {
    slug: "hydration",
    title: "Hidratacion",
    summary: "Muchos ninos toman menos agua de lo recomendado.",
    color: "#2F8C9E",
    bgColor: "#DDF0F3",
  },
];

function ResearchIcon({ title: _title }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    </svg>
  );
}

export default function ResearchSectionEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>Basado en Investigacion</div>
          <h2 className={styles.heading}>Por que funciona</h2>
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
                Leer mas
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
