import Link from "next/link";
import styles from "./HomeCTA.module.css";

const OPTIONS = [
  {
    icon: "school",
    label: "I'm with a school or district",
    href: "/contact?interest=school",
  },
  {
    icon: "parent",
    label: "I'm a parent",
    href: "/contact?interest=parent",
  },
  {
    icon: "coach",
    label: "I want to coach",
    href: "/join",
  },
];

function OptionIcon({ type }) {
  switch (type) {
    case "school":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 10l10-7 10 7" />
          <path d="M4 10v10h16V10" />
          <path d="M10 20v-6h4v6" />
        </svg>
      );
    case "parent":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "coach":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z" />
          <path d="M12 6v6l4 2" />
        </svg>
      );
    default:
      return null;
  }
}

export default function HomeCTA() {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <div className={styles.card}>
          <div className={styles.circle} aria-hidden="true" />
          <h2 className={styles.heading}>
            Let&apos;s shape something great together
          </h2>
          <div className={styles.options}>
            {OPTIONS.map((option) => (
              <Link key={option.label} href={option.href} className={styles.option}>
                <span className={styles.optionIcon}>
                  <OptionIcon type={option.icon} />
                </span>
                <span className={styles.optionLabel}>{option.label}</span>
                <svg className={styles.optionArrow} width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 10h10M11 6l4 4-4 4" />
                </svg>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
