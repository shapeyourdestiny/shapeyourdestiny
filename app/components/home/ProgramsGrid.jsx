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
              <svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="#E8C36A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="5" r="2"/>
                <path d="M4 21l4-7 4 2 4-2 4 7M12 7v9"/>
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
