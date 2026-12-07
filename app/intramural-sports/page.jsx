import Image from "next/image";
import Link from "next/link";
import Header from "../components/Header";
import Footer from "../components/Footer";
import styles from "./page.module.css";

export const metadata = {
  title: "Intramural Sports | Shape Your Destiny",
  description:
    "Soccer and softball intramurals run right on your school campus, plus basketball and flag football. Every kid gets on a team, coached by trained Shape instructors.",
  openGraph: {
    title: "Intramural Sports | Shape Your Destiny",
    description:
      "Soccer and softball intramurals run right on your school campus, plus basketball and flag football. Every kid gets on a team, coached by trained Shape instructors.",
    images: ["/Images/intramurals/soccer-group.webp"],
  },
};

// Sports data - set featured: true and add image to promote a sport
const SPORTS = [
  {
    id: "soccer",
    name: "Soccer",
    color: "orange",
    featured: true,
    image: "/Images/intramurals/soccer-feet.webp",
    description:
      "Dribbling, passing and moving as a team. Small-sided games keep every kid involved and touching the ball, whether it's their first time or they play every weekend.",
    skills: ["Footwork", "Passing", "Spacing", "Teamwork"],
  },
  {
    id: "softball",
    name: "Softball",
    color: "berry",
    featured: true,
    isNew: true,
    // No image yet - will show icon
    description:
      "Throwing, catching, hitting and running the bases. Every kid gets turns at bat and time in the field.",
    skills: ["Throwing", "Catching", "Batting", "Base running"],
  },
  {
    id: "basketball",
    name: "Basketball",
    color: "teal",
    featured: false,
    description:
      "Dribbling, passing and shooting fundamentals, with games where every player gets touches and learns to read the court.",
    skills: ["Ball handling", "Shooting form", "Defense", "Teamwork"],
  },
  {
    id: "flag-football",
    name: "Flag football",
    color: "navy",
    featured: false,
    description:
      "Running routes, throwing, catching and flag-pulling. A safe introduction to football fundamentals.",
    skills: ["Throwing", "Catching", "Routes", "Teamwork"],
  },
];

// Sport icons
function SoccerIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="currentColor">
      <path d="M50 5C25.1 5 5 25.1 5 50s20.1 45 45 45 45-20.1 45-45S74.9 5 50 5zm0 6c21.5 0 39 17.5 39 39S71.5 89 50 89 11 71.5 11 50s17.5-39 39-39zm0 8.3l-8.5 6.2 3.2 10h10.6l3.2-10L50 19.3zm-18.4 7.9l-10 3.2-2.5 9.8 8.3 6 8.3-6.3-4.1-12.7zm36.8 0l-4.1 12.7 8.3 6.3 8.3-6-2.5-9.8-10-3.2zM17.4 44.5l-2.5 9.8 6.3 8.3H32l3.5-10.9-8.3-6-9.8-1.2zm65.2 0l-9.8 1.2-8.3 6 3.5 10.9h10.8l6.3-8.3-2.5-9.8zM37 66.7l-6.4 8.3 5.5 8.5 10-3.2 1.2-9.8-10.3-3.8zm26 0l-10.3 3.8 1.2 9.8 10 3.2 5.5-8.5-6.4-8.3zM50 70c-2.3 0-4.3 1-5.7 2.5l5.7 8.5 5.7-8.5c-1.4-1.5-3.4-2.5-5.7-2.5z"/>
    </svg>
  );
}

function SoftballIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="currentColor">
      <path d="M50 5C25.1 5 5 25.1 5 50s20.1 45 45 45 45-20.1 45-45S74.9 5 50 5zm0 6c21.5 0 39 17.5 39 39S71.5 89 50 89 11 71.5 11 50s17.5-39 39-39zm-23.5 9.5c-2.8 3.5-5.1 7.5-6.8 11.8l3.8 1.5c1.5-3.8 3.6-7.4 6.1-10.5l-3.1-2.8zm47 0l-3.1 2.8c2.5 3.1 4.6 6.7 6.1 10.5l3.8-1.5c-1.7-4.3-4-8.3-6.8-11.8zM15.5 38.7c-.9 3.6-1.5 7.4-1.5 11.3s.6 7.7 1.5 11.3l3.9-1c-.8-3.3-1.4-6.7-1.4-10.3s.6-7 1.4-10.3l-3.9-1zm69 0l-3.9 1c.8 3.3 1.4 6.7 1.4 10.3s-.6 7-1.4 10.3l3.9 1c.9-3.6 1.5-7.4 1.5-11.3s-.6-7.7-1.5-11.3zM19.7 67.2c1.7 4.3 4 8.3 6.8 11.8l3.1-2.8c-2.5-3.1-4.6-6.7-6.1-10.5l-3.8 1.5zm60.6 0l-3.8-1.5c-1.5 3.8-3.6 7.4-6.1 10.5l3.1 2.8c2.8-3.5 5.1-7.5 6.8-11.8z"/>
    </svg>
  );
}

function BasketballIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
      <path d="M12 2v20M2 12h20" />
    </svg>
  );
}

function FootballIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="12" rx="9" ry="5" transform="rotate(45 12 12)" />
      <path d="M9 9l6 6M9 15l6-6" />
    </svg>
  );
}

function JerseyIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3l-5 3 2 5 2-1v11h10V10l2 1 2-5-5-3c-.5 1.7-2 3-4 3s-3.5-1.3-4-3z"/>
    </svg>
  );
}

function getSportIcon(sportId) {
  switch (sportId) {
    case "soccer":
      return SoccerIcon;
    case "softball":
      return SoftballIcon;
    case "basketball":
      return BasketballIcon;
    case "flag-football":
      return FootballIcon;
    default:
      return SoccerIcon;
  }
}

export default function IntramuralSportsPage() {
  const featuredSports = SPORTS.filter((s) => s.featured);
  const alsoAvailable = SPORTS.filter((s) => !s.featured);
  const sportsLine = [...featuredSports, ...alsoAvailable].map((s) => s.name).join(" · ");

  return (
    <>
      <Header />

      <main>
        {/* 1. Hero Section */}
        <section className={styles.hero}>
          <div className={styles.circleOverlay} aria-hidden="true" />

          <div className={`wrap ${styles.inner}`}>
            <div className={styles.content}>
              <nav className={styles.breadcrumb} aria-label="Breadcrumb">
                <Link href="/#programs">Programs</Link>
                <span> › </span>
                <span>Intramural Sports</span>
              </nav>

              <div className={styles.tags}>
                <span className={`${styles.tag} ${styles.tagOrange}`}>On Your Campus</span>
                <span className={`${styles.tag} ${styles.tagOutline}`}>Every skill level</span>
                <span className={`${styles.tag} ${styles.tagOutline}`}>Coached by Shape</span>
              </div>

              <h1 className={styles.headline}>
                <span className={styles.lineWhite}>Game day</span>
                <span className={styles.lineGold}>for every kid.</span>
              </h1>

              <p className={styles.description}>
                We run intramural sports right on your campus. Kids of every skill level get on a team, learn the game, and practice communication, cooperation and handling wins and losses with confidence.
              </p>

              <div className={styles.photos} aria-hidden="true">
                <div className={styles.dashedRing} />

                <div className={styles.photoLarge}>
                  <Image
                    src="/Images/intramurals/soccer-group.webp"
                    alt=""
                    width={370}
                    height={370}
                    sizes="(max-width: 860px) 220px, 370px"
                    priority
                  />
                </div>

                <div className={styles.photoMedium}>
                  <Image
                    src="/Images/intramurals/soccer-chase.webp"
                    alt=""
                    width={200}
                    height={200}
                    sizes="(max-width: 860px) 140px, 200px"
                  />
                </div>

                <div className={styles.photoSmall}>
                  <Image
                    src="/Images/intramurals/soccer-duel.webp"
                    alt=""
                    width={150}
                    height={150}
                    sizes="(max-width: 860px) 100px, 150px"
                  />
                </div>

                <div className={`${styles.sticker} ${styles.stickerWhite}`}>
                  <JerseyIcon className={styles.stickerIcon} />
                  Everybody gets a team
                </div>

                <div className={`${styles.sticker} ${styles.stickerGold}`}>
                  Now with softball
                </div>
              </div>

              <div className={styles.ctas}>
                <Link href="/contact?topic=intramurals" className={styles.btnPrimary}>
                  Bring intramurals to my school
                </Link>
                <a href="#sports" className={styles.btnGhost}>
                  See our sports
                </a>
              </div>
            </div>

            <div className={styles.photosDesktop} aria-hidden="true">
              <div className={styles.dashedRing} />

              <div className={styles.photoLarge}>
                <Image
                  src="/Images/intramurals/soccer-group.webp"
                  alt=""
                  width={370}
                  height={370}
                  sizes="370px"
                  priority
                />
              </div>

              <div className={styles.photoMedium}>
                <Image
                  src="/Images/intramurals/soccer-chase.webp"
                  alt=""
                  width={200}
                  height={200}
                  sizes="200px"
                />
              </div>

              <div className={styles.photoSmall}>
                <Image
                  src="/Images/intramurals/soccer-duel.webp"
                  alt=""
                  width={150}
                  height={150}
                  sizes="150px"
                />
              </div>

              <div className={`${styles.sticker} ${styles.stickerWhite}`}>
                <JerseyIcon className={styles.stickerIcon} />
                Everybody gets a team
              </div>

              <div className={`${styles.sticker} ${styles.stickerGold}`}>
                Now with softball
              </div>
            </div>
          </div>
        </section>

        {/* 2. Our Sports Section */}
        <section id="sports" className={styles.sportsSection}>
          <div className="wrap">
            <div className={styles.sportsHead}>
              <div className={styles.eyebrow}>Our Sports</div>
              <h2 className={styles.sportsHeading}>Pick your game</h2>
              <p className={styles.sportsSubtext}>
                Every sport is taught from the ground up, so first-timers and kids who play every weekend can share the same field.
              </p>
            </div>

            <div className={styles.sportsGrid}>
              {featuredSports.map((sport) => {
                const Icon = getSportIcon(sport.id);
                return (
                  <div key={sport.id} className={styles.sportCard}>
                    <div className={`${styles.sportTop} ${styles[`top${sport.color.charAt(0).toUpperCase() + sport.color.slice(1)}`]}`}>
                      {sport.image ? (
                        <Image
                          src={sport.image}
                          alt=""
                          fill
                          sizes="(max-width: 700px) 100vw, 50vw"
                          style={{ objectFit: "cover" }}
                        />
                      ) : (
                        <div className={styles.sportIconBig}>
                          <Icon className={styles.sportIconSvg} />
                        </div>
                      )}
                    </div>
                    <div className={styles.sportBody}>
                      <h3 className={styles.sportTitle}>
                        {sport.name}
                        {sport.isNew && <span className={styles.badge}>New</span>}
                      </h3>
                      <p className={styles.sportDesc}>{sport.description}</p>
                      <div className={styles.chips}>
                        {sport.skills.map((skill) => (
                          <span key={skill} className={styles.chip}>{skill}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={styles.alsoAvailable}>
              <span className={styles.alsoLabel}>Also Available</span>
              {alsoAvailable.map((sport) => {
                const Icon = getSportIcon(sport.id);
                return (
                  <span key={sport.id} className={styles.alsoPill}>
                    <Icon className={styles.alsoPillIcon} />
                    {sport.name}
                  </span>
                );
              })}
              <span className={styles.alsoMessage}>Ask us about adding them at your school.</span>
            </div>
          </div>
        </section>

        {/* 3. Photo Band */}
        <section className={styles.photoBand}>
          <Image
            src="/Images/intramurals/soccer-field.webp"
            alt=""
            fill
            sizes="100vw"
            style={{ objectFit: "cover" }}
            priority
          />
          <div className={styles.photoBandOverlay} />
          <div className={`wrap ${styles.photoBandContent}`}>
            <div className={styles.eyebrow}>On the Field</div>
            <h2 className={styles.photoBandHeading}>Every kid plays. Every kid has a team.</h2>
            <p className={styles.photoBandText}>
              Beginners and kids who play every weekend share the same field, and everybody gets the ball.
            </p>
          </div>
        </section>

        {/* 4. How Intramurals Work */}
        <section className={styles.howSection}>
          <div className="wrap">
            <div className={styles.eyebrow}>For Schools</div>
            <h2 className={styles.howHeading}>How intramurals work</h2>

            <div className={styles.steps}>
              <div className={styles.step}>
                <span className={`${styles.stepDot} ${styles.dotOrange}`}>1</span>
                <h3 className={styles.stepTitle}>We come to your campus</h3>
                <p className={styles.stepText}>
                  Games run right at your school, so there are no buses and no extra trips for families.
                </p>
              </div>

              <div className={styles.step}>
                <span className={`${styles.stepDot} ${styles.dotTeal}`}>2</span>
                <h3 className={styles.stepTitle}>Every kid gets on a team</h3>
                <p className={styles.stepText}>
                  Kids of every skill level play together, so everyone gets time with the ball and a team to belong to.
                </p>
              </div>

              <div className={styles.step}>
                <span className={`${styles.stepDot} ${styles.dotNavy}`}>3</span>
                <h3 className={styles.stepTitle}>Coached by Shape instructors</h3>
                <p className={styles.stepText}>
                  Our instructors are trained to create a safe, encouraging space, and they teach the game along with good sportsmanship.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 5. More Than a Game (Benefits) */}
        <section className={styles.benefitsSection}>
          <div className="wrap">
            <div className={styles.benefitsGrid}>
              <div className={styles.benefitsLeft}>
                <div className={styles.eyebrow}>The Benefits</div>
                <h2 className={styles.benefitsHeading}>More than a game</h2>
                <p className={styles.benefitsIntro}>
                  Kids come for the game. What they take home lasts a lot longer than the season.
                </p>

                <div className={styles.researchCard}>
                  <div className={styles.researchLabel}>Backed by Research</div>
                  <p className={styles.researchText}>
                    Kids in structured physical activity tend to have lower body fat and a lower risk of obesity, and research links that to higher self-confidence.
                  </p>
                  <Link href="/youth-program/foundations-of-fitness-sports" className={styles.researchLink}>
                    See the research
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 6l6 6-6 6"/>
                    </svg>
                  </Link>
                </div>
              </div>

              <div className={styles.benefitsRight}>
                <div className={styles.benefitCard}>
                  <div className={`${styles.benefitIcon} ${styles.iconOrange}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="17" cy="4" r="2" />
                      <path d="M15 21l-2-4-4-1 2-5 5-1 2 4" />
                      <path d="M7 12l-4 2" />
                      <path d="M17 17l4 2" />
                    </svg>
                  </div>
                  <h3>More time moving</h3>
                  <p>A lot of kids sit for most of the school day. Intramurals give them a real reason to run around, and they actually enjoy it.</p>
                </div>

                <div className={styles.benefitCard}>
                  <div className={`${styles.benefitIcon} ${styles.iconTeal}`}>
                    <JerseyIcon className={styles.benefitIconSvg} />
                  </div>
                  <h3>A team at their own school</h3>
                  <p>Not every kid can make a club team or get a ride to practice across town. Here they play with their classmates on their own campus.</p>
                </div>

                <div className={styles.benefitCard}>
                  <div className={`${styles.benefitIcon} ${styles.iconGold}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  </div>
                  <h3>Confidence they can see</h3>
                  <p>They learn a skill, try it in a game, miss, and try again. Watching themselves get better at something hard sticks with them.</p>
                </div>

                <div className={styles.benefitCard}>
                  <div className={`${styles.benefitIcon} ${styles.iconBerry}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </div>
                  <h3>Learning to get along</h3>
                  <p>Calling for the ball, cheering on a teammate, shaking hands after a loss. The same stuff helps in the classroom too.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. For Your School */}
        <section className={styles.schoolSection}>
          <div className="wrap">
            <div className={styles.schoolPanel}>
              <div className={styles.schoolPhoto}>
                <Image
                  src="/Images/intramurals/soccer-little-ones.webp"
                  alt="Younger students playing soccer at school"
                  fill
                  sizes="(max-width: 860px) 100vw, 45vw"
                  style={{ objectFit: "cover" }}
                />
              </div>
              <div className={styles.schoolContent}>
                <div className={styles.schoolCircle} aria-hidden="true" />
                <div className={`${styles.eyebrow} ${styles.eyebrowTeal}`}>For Your School</div>
                <h2 className={styles.schoolHeading}>We handle the whole thing</h2>

                <div className={styles.schoolRow}>
                  <span className={styles.schoolIcon}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="8.5" cy="14.5" r="5.5"/>
                      <path d="M12.5 10.5L21 7v4l-5.5 2M4 6l2 2M8 3v3"/>
                    </svg>
                  </span>
                  <div>
                    <h3>We bring the coaches</h3>
                    <p>Our instructors run every session, so your teachers don&apos;t have to give up their time.</p>
                  </div>
                </div>

                <div className={styles.schoolRow}>
                  <span className={styles.schoolIcon}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>
                    </svg>
                  </span>
                  <div>
                    <h3>Easy on families</h3>
                    <p>Games happen on campus, so parents don&apos;t have to drive anywhere extra.</p>
                  </div>
                </div>

                <div className={styles.schoolRow}>
                  <span className={styles.schoolIcon}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z"/>
                      <path d="M8.5 12l2.5 2.5 4.5-5"/>
                    </svg>
                  </span>
                  <div>
                    <h3>A safe, organized setting</h3>
                    <p>Kids are with trained adults who plan every session and know how to keep things positive.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Final CTA */}
        <section className={styles.finalSection}>
          <div className="wrap">
            <div className={styles.finalCard}>
              <div className={styles.finalCircle} aria-hidden="true" />
              <div className={styles.finalContent}>
                <div className={`${styles.eyebrow} ${styles.eyebrowDark}`}>For Principals and School Staff</div>
                <h2 className={styles.finalHeading}>Bring intramurals to your school</h2>
                <p className={styles.finalText}>
                  Tell us about your campus and which sports you&apos;re interested in, and we&apos;ll put together a plan that fits your schedule.
                </p>
              </div>
              <div className={styles.finalActions}>
                <Link href="/contact?topic=intramurals" className={styles.btnNavy}>
                  Contact us
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M13 6l6 6-6 6"/>
                  </svg>
                </Link>
                <span className={styles.finalSports}>{sportsLine}</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
