import Image from "next/image";
import Link from "next/link";
import styles from "./Footer.module.css";

const DONATE_URL = "https://www.paypal.com/donate/?hosted_button_id=263FBTTYYBNLY";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <div className={styles.grid}>
          <div className={styles.brand}>
            <Image
              src="/Images/footer_logo_gold.webp"
              alt="Shape Your Destiny"
              className={styles.logo}
              width={180}
              height={100}
              style={{ width: 'auto', height: 'auto', maxHeight: '100px' }}
            />
            <p className={styles.tagline}>Youth wellness, sports and staff wellness programs across the Inland Empire.</p>
          </div>

          <div className={styles.col}>
            <h4>PROGRAMS</h4>
            <ul>
              <li><Link href="/youth-wellness">Youth Wellness and Yoga</Link></li>
              <li><Link href="/intramural-sports">Intramural Sports</Link></li>
              <li><a href="http://campshape.org" target="_blank" rel="noopener noreferrer">Camp Shape</a></li>
              <li><Link href="/corporate-training">Staff Wellness</Link></li>
            </ul>
          </div>

          <div className={styles.col}>
            <h4>COMPANY</h4>
            <ul>
              <li><Link href="/our-team">Our Team</Link></li>
              <li><Link href="/join">Join Our Team</Link></li>
              <li><Link href="/contact">Contact</Link></li>
              <li><a href={DONATE_URL} target="_blank" rel="noopener noreferrer">Donate</a></li>
            </ul>
          </div>

          <div className={styles.col}>
            <h4>CONTACT</h4>
            <ul>
              <li><a href="tel:+19096843095">(909) 684-3095</a></li>
              <li><a href="https://shapeyourdestiny.co">shapeyourdestiny.co</a></li>
              <li><Link href="/instructor-login">Instructor Sign In</Link></li>
            </ul>
          </div>
        </div>

        <div className={styles.copy}>
          <span>&copy; {new Date().getFullYear()} Shape Your Destiny, LLC</span>
          <span>Inland Empire, California</span>
        </div>
      </div>
    </footer>
  );
}
