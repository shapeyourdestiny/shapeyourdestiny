"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import styles from "./Header.module.css";

const PROGRAM_LINKS = [
  { href: "/youth-wellness", label: "Youth Wellness and Yoga", external: false },
  { href: "/intramural-sports", label: "Intramural Sports", external: false },
  { href: "http://campshape.org", label: "Camp Shape", external: true },
  { href: "/corporate-training", label: "Staff Wellness", external: false },
];

const NAV_LINKS = [
  { href: "/our-team", label: "Our Team", external: false },
  { href: "/contact", label: "Contact", external: false },
];

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const pathname = usePathname();
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Handle keyboard navigation for dropdown
  const handleDropdownKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setDropdownOpen((prev) => !prev);
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
    }
  };

  const isProgramActive = PROGRAM_LINKS.some(
    (l) => !l.external && pathname === l.href
  );

  return (
    <header className={styles.header}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.logo}>
          <Image
            src="/Images/footer_logo_gold.webp"
            alt="Shape Your Destiny"
            width={140}
            height={47}
          />
        </Link>

        <div className={styles.navLinks}>
          {/* Programs Dropdown */}
          <div className={styles.dropdown} ref={dropdownRef}>
            <button
              className={`${styles.dropdownTrigger} ${isProgramActive ? styles.activeLink : ""}`}
              onClick={() => setDropdownOpen((prev) => !prev)}
              onKeyDown={handleDropdownKeyDown}
              aria-expanded={dropdownOpen}
              aria-haspopup="true"
            >
              Programs
              <svg
                className={`${styles.chevron} ${dropdownOpen ? styles.chevronOpen : ""}`}
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
            {dropdownOpen && (
              <div className={styles.dropdownMenu}>
                {PROGRAM_LINKS.map((l) =>
                  l.external ? (
                    <a
                      key={l.label}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.dropdownItem}
                    >
                      {l.label}
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M9 3L3 9M9 3H5M9 3V7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </a>
                  ) : (
                    <Link
                      key={l.label}
                      href={l.href}
                      className={`${styles.dropdownItem} ${pathname === l.href ? styles.dropdownItemActive : ""}`}
                      onClick={() => setDropdownOpen(false)}
                    >
                      {l.label}
                    </Link>
                  )
                )}
              </div>
            )}
          </div>

          {/* Regular Nav Links */}
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className={pathname === l.href ? styles.activeLink : ""}
            >
              {l.label}
            </Link>
          ))}
        </div>

        <Link href="/instructor-login" className={styles.signIn}>
          Instructor Sign In
        </Link>

        <Link
          className={`btn btnPrimary ${styles.navCta}`}
          href="/contact?interest=school"
        >
          Bring us to your school
        </Link>

        <button
          className={styles.burger}
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
        </button>
      </nav>

      {mobileOpen && (
        <div className={styles.mobileMenu}>
          <div className={styles.mobileSection}>
            <span className={styles.mobileSectionLabel}>Programs</span>
            {PROGRAM_LINKS.map((l) =>
              l.external ? (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.mobileSubLink}
                >
                  {l.label}
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M9 3L3 9M9 3H5M9 3V7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              ) : (
                <Link
                  key={l.label}
                  href={l.href}
                  className={`${styles.mobileSubLink} ${pathname === l.href ? styles.activeLinkMobile : ""}`}
                  onClick={() => setMobileOpen(false)}
                >
                  {l.label}
                </Link>
              )
            )}
          </div>
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className={pathname === l.href ? styles.activeLinkMobile : ""}
              onClick={() => setMobileOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/contact?interest=school"
            className={styles.mobileCta}
            onClick={() => setMobileOpen(false)}
          >
            Bring us to your school
          </Link>
        </div>
      )}
    </header>
  );
}
