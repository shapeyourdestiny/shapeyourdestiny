import styles from "../QuickFacts.module.css";

const FACTS = [
  {
    icon: "calendar",
    title: "8 semanas",
    subtitle: "una clase por semana",
    color: "orange",
  },
  {
    icon: "clock",
    title: "1 hora",
    subtitle: "por clase",
    color: "teal",
  },
  {
    icon: "kids",
    title: "K a 5to",
    subtitle: "grupos por edad",
    color: "berry",
  },
  {
    icon: "school",
    title: "En la escuela",
    subtitle: "antes o despues de clases",
    color: "green",
  },
  {
    icon: "family",
    title: "Dia de Padres",
    subtitle: "las familias participan",
    color: "orange",
  },
];

function FactIcon({ type }) {
  switch (type) {
    case "calendar":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
      );
    case "clock":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
      );
    case "kids":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="7" r="4"/>
          <path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          <path d="M21 21v-2a4 4 0 0 0-3-3.87"/>
        </svg>
      );
    case "school":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
          <polyline points="9 22 9 12 15 12 15 22"/>
        </svg>
      );
    case "family":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="3"/>
          <path d="M12 8v4"/>
          <circle cx="6" cy="10" r="2"/>
          <circle cx="18" cy="10" r="2"/>
          <path d="M6 12v3a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3"/>
          <path d="M8 22v-5"/>
          <path d="M16 22v-5"/>
        </svg>
      );
    default:
      return null;
  }
}

export default function QuickFactsEs() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <div className={styles.grid}>
          {FACTS.map((fact) => (
            <div key={fact.title} className={styles.fact}>
              <div className={`${styles.iconWrap} ${styles[`icon${fact.color.charAt(0).toUpperCase() + fact.color.slice(1)}`]}`}>
                <FactIcon type={fact.icon} />
              </div>
              <div className={styles.text}>
                <h3>{fact.title}</h3>
                <p>{fact.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
