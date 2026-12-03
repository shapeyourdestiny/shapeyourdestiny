import Image from "next/image";
import styles from "./ParentsDay.module.css";

const BENEFITS = [
  {
    icon: "join",
    text: "Join your child in class",
  },
  {
    icon: "tools",
    text: "Learn the tools they can use at home",
  },
  {
    icon: "coach",
    text: "Meet your child\u2019s instructor",
  },
];

function BenefitIcon({ type }) {
  switch (type) {
    case "join":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="3"/>
          <path d="M12 8v4"/>
          <circle cx="6" cy="10" r="2"/>
          <circle cx="18" cy="10" r="2"/>
          <path d="M6 12v3a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3"/>
        </svg>
      );
    case "tools":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z"/>
          <path d="M2 17l10 5 10-5"/>
          <path d="M2 12l10 5 10-5"/>
        </svg>
      );
    case "coach":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="7" r="4"/>
          <path d="M5.5 21a8.38 8.38 0 0 1 13 0"/>
        </svg>
      );
    default:
      return null;
  }
}

export default function ParentsDay() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.photoWrap}>
            <div className={styles.photo}>
              <Image
                src="/Images/wellness/outdoor-class.webp"
                alt="Parents and children doing yoga together during Parents' Day"
                width={560}
                height={420}
              />
            </div>
            <div className={styles.sticker}>Families welcome</div>
          </div>

          <div className={styles.content}>
            <div className={styles.eyebrow}>Parents&apos; Day</div>
            <h2 className={styles.heading}>Come play with us</h2>
            <p className={styles.description}>
              Every program includes a Parents&apos; Day. Families come to class, roll out a mat next to their kids and see firsthand what they&apos;re learning.
            </p>

            <div className={styles.benefits}>
              {BENEFITS.map((benefit) => (
                <div key={benefit.text} className={styles.benefit}>
                  <div className={styles.benefitIcon}>
                    <BenefitIcon type={benefit.icon} />
                  </div>
                  <span className={styles.benefitText}>{benefit.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
