import Image from "next/image";
import Link from "next/link";
import styles from "./ProgramsGrid.module.css";

export default function ProgramsGrid() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.top}>
          <div>
            <p className={styles.eyebrow}>OUR PROGRAMS</p>
            <h2 className={styles.heading}>Everything we do, in one place</h2>
            <p className={styles.sub}>Every program is led by our trained coaches and built on the same idea: healthy bodies and healthy minds grow together.</p>
          </div>
          <Link href="/contact?interest=school" className={styles.btnOutline}>Talk to us about your school</Link>
        </div>

        <div className={styles.grid}>
          {/* Big card - Youth Wellness */}
          <div className={`${styles.card} ${styles.big}`}>
            <div className={styles.im}>
              <Image src="/Images/home/yoga_room.webp" alt="Kids on yoga mats in class" fill className={styles.img} />
              <span className={styles.badge}>8-WEEK PROGRAM</span>
            </div>
            <div className={styles.bd}>
              <h3 className={styles.cardTitle}>Youth Wellness and Yoga</h3>
              <p className={styles.cardDesc}>Hands-on lessons in breathwork, yoga, fitness, nutrition and confidence. Kids learn how moving, eating well and their emotions all connect.</p>
              <div className={styles.facts}>
                <span className={styles.fact}>Grades K to 5</span>
                <span className={styles.fact}>Before or after school</span>
                <span className={styles.fact}>Parents&apos; Day included</span>
              </div>
              <Link href="/youth-wellness" className={styles.go}>Learn about the wellness program ›</Link>
            </div>
          </div>

          {/* Side cards */}
          <div className={styles.side}>
            {/* Intramurals */}
            <div className={styles.card}>
              <div className={styles.imSmall}>
                <Image src="/Images/home/soccer2.webp" alt="Intramural soccer game" fill className={styles.img} />
                <span className={styles.badge}>SPORTS</span>
              </div>
              <div className={styles.bd}>
                <h3 className={styles.cardTitleSmall}>Intramural Sports</h3>
                <p className={styles.cardDesc}>Game day for every kid. Soccer and softball at school, no tryouts.</p>
                <Link href="/intramural-sports" className={styles.go}>See intramurals ›</Link>
              </div>
            </div>

            {/* Camp Shape */}
            <div className={styles.card}>
              <div className={styles.imSmall}>
                <Image src="/Images/home/yoga_out.webp" alt="Kids playing outside" fill className={styles.img} style={{ objectPosition: "50% 30%" }} />
                <span className={styles.badge}>SUMMER</span>
              </div>
              <div className={styles.bd}>
                <h3 className={styles.cardTitleSmall}>Camp Shape</h3>
                <p className={styles.cardDesc}>Summer camp full of movement, games and friendships.</p>
                <a href="http://campshape.org" target="_blank" rel="noopener noreferrer" className={styles.go}>Visit campshape.org ↗</a>
              </div>
            </div>
          </div>

          {/* Staff Wellness - navy card */}
          <div className={`${styles.card} ${styles.navyCard}`}>
            <div className={styles.art}>
              <svg width="70" height="70" viewBox="0 0 1200 1200" fill="#E8C36A">
                <path d="m547.36 293.91c0-54.094 44.016-98.109 98.109-98.109s98.109 44.016 98.109 98.109-44.016 98.109-98.109 98.109-98.109-44.016-98.109-98.109z"/>
                <path d="m946.5 610.46c-65.719-42-83.531-63.984-125.44-132.71-22.922-37.406-54.281-76.125-113.11-79.875-14.859-0.9375-30.797-0.79688-46.266-0.65625-4.8281 0.046875-9.5625 0.09375-14.156 0.09375-17.906 0.046875-35.812 0.14062-53.766 0.23438-37.266 0.23438-54.797 6.375-81.891 28.875-22.594 19.312-35.625 40.594-49.5 63.094-4.2188 6.8906-8.625 14.016-13.312 21.094-32.156 48.656-54.375 67.594-104.72 99.797-34.406 21.938-38.203 56.531-24.188 79.359 12.891 20.906 41.812 32.672 72.094 14.625 41.672-24.797 86.812-53.297 117.61-87.656 0.14062 2.0625 0.23438 4.125 0.375 6.1875 1.6875 28.406 3.1875 52.969-3.9375 71.531-2.6719 6.9844 0.79688 14.859 7.7812 17.531s14.859-0.79688 17.531-7.7812c9.2344-24.047 7.5938-51.328 5.7188-82.875-0.84375-14.25-1.7344-28.922-1.7344-44.766 0-6.2344-4.2656-11.672-10.312-13.172s-12.328 1.3125-15.281 6.7969c-23.25 43.875-80.156 80.25-131.68 110.91-17.109 10.172-29.625 3.375-35.156-5.5312-7.0781-11.531-5.0156-29.062 15.656-42.234 50.766-32.438 77.672-54.562 112.78-107.67 4.9219-7.4531 9.4219-14.766 13.781-21.844 13.219-21.516 24.656-40.125 43.875-56.578 23.297-19.359 35.344-22.312 64.594-22.5 17.906-0.09375 35.766-0.1875 53.672-0.23438 4.6875 0 9.5156-0.046875 14.344-0.09375 14.953-0.14062 30.375-0.28125 44.25 0.60938 43.734 2.7656 68.297 28.781 91.688 66.938 42.188 69.141 61.875 95.344 133.97 141.42 20.672 13.172 22.734 30.703 15.656 42.234-5.4844 8.9062-18 15.703-35.156 5.5312-51.516-30.656-108.42-66.984-131.68-110.91-2.9062-5.4844-9.2344-8.3438-15.281-6.7969-6.0469 1.5-10.312 6.9375-10.312 13.172 0 15.797-0.89062 30.516-1.7344 44.766-3.6562 60.797-6.8438 113.3 78.234 142.4 33.281 11.391 57.234 29.766 65.766 50.484 5.9062 14.297 4.6875 30-3.5625 46.641-7.7812 15.75-20.391 26.109-37.406 30.797-31.828 8.7188-71.203-3.6562-96.094-19.781-20.531-13.312-41.25-27.234-61.266-40.688l-15.609-10.5c-6.2344-4.1719-14.672-2.5312-18.844 3.7031-4.1719 6.2344-2.5312 14.672 3.7031 18.844l15.609 10.5c20.109 13.5 40.922 27.469 61.641 40.922 21.375 13.875 54.516 27.047 88.078 27.047 10.031 0 20.156-1.1719 29.953-3.8906 24.469-6.7031 43.359-22.266 54.562-44.906 11.719-23.672 13.219-47.531 4.3125-69.047-11.672-28.312-40.828-51.703-82.078-65.812-65.484-22.406-63.516-55.312-59.906-115.08 0.14062-2.0625 0.23437-4.125 0.375-6.1875 30.844 34.359 75.938 62.859 117.61 87.656 30.328 18.047 59.25 6.2812 72.094-14.625 14.062-22.828 10.266-57.375-24.141-79.359z"/>
              </svg>
            </div>
            <div className={styles.bd}>
              <h3 className={styles.cardTitleNavy}>Staff Wellness</h3>
              <p className={styles.cardDescNavy}>Yoga, breathwork, fitness and SEL workshops for educators and school staff.</p>
              <div className={styles.factsNavy}>
                <span className={styles.factNavy}>On site</span>
                <span className={styles.factNavy}>App-based plans</span>
              </div>
              <Link href="/corporate-training" className={styles.goNavy}>Corporate training ›</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
