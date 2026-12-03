import Image from "next/image";
import styles from "./ClassFlow.module.css";

const STOPS = [
  {
    num: 1,
    label: "Calm",
    color: "teal",
    title: "Yoga and breathwork",
    description: "Kids learn tools to calm their bodies and handle their emotions.",
    image: "/Images/wellness/indoor-class.webp",
  },
  {
    num: 2,
    label: "Energy",
    color: "orange",
    title: "Group fitness and games",
    description: "Strength, coordination and teamwork, plus a healthy outlet for stress.",
    image: "/Images/wellness/gym-stretch.webp",
  },
  {
    num: 3,
    label: "Fuel",
    color: "green",
    title: "Nutrition and hydration",
    description: "Quick, hands-on lessons on fueling up with good food and drinking enough water.",
    image: "/Images/wellness/core-circle.webp",
  },
];

export default function ClassFlow() {
  return (
    <section id="flow" className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>How a Class Flows</div>
          <h2 className={styles.heading}>Three stops, every class</h2>
          <p className={styles.subtitle}>Each session moves from calm, to energy, to fuel.</p>
        </div>

        <div className={styles.stops}>
          {STOPS.map((stop) => (
            <div key={stop.num} className={styles.stop}>
              <div className={styles.photoWrap}>
                <div className={styles.photo}>
                  <Image
                    src={stop.image}
                    alt=""
                    width={220}
                    height={220}
                  />
                </div>
                <span className={`${styles.pill} ${styles[`pill${stop.color.charAt(0).toUpperCase() + stop.color.slice(1)}`]}`}>
                  Stop {stop.num} - {stop.label}
                </span>
              </div>
              <h3 className={styles.stopTitle}>{stop.title}</h3>
              <p className={styles.stopDesc}>{stop.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
