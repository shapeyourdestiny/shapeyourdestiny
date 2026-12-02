"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import styles from "./Header.module.css";

const DONATE_URL = "https://www.paypal.com/donate/?hosted_button_id=263FBTTYYBNLY";

const PROGRAM_ITEMS = [
  {
    href: "/youth-wellness",
    label: "Youth Wellness and Yoga",
    desc: "8-week program, grades K to 5",
    color: "orange",
    external: false,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="5" r="2"/>
        <path d="M4 21l4-7 4 2 4-2 4 7M12 7v9"/>
      </svg>
    ),
  },
  {
    href: "/intramural-sports",
    label: "Intramural Sports",
    desc: "Soccer and softball, no tryouts",
    color: "teal",
    external: false,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 7.5l3.5 2.5-1.3 4h-4.4l-1.3-4z"/>
      </svg>
    ),
  },
  {
    href: "https://campshape.org",
    label: "Camp Shape",
    desc: "Summer camp",
    color: "gold",
    external: true,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 20l9-15 9 15zM9.5 20l2.5-4 2.5 4"/>
      </svg>
    ),
  },
  {
    href: "/corporate-training",
    label: "Staff Wellness",
    desc: "For educators and school staff",
    color: "navy",
    external: false,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="7" r="4"/>
        <path d="M5 21v-2a7 7 0 0 1 14 0v2"/>
      </svg>
    ),
  },
];

const NAV_LINKS = [
  { href: "/#for-schools", label: "For Schools" },
  { href: "/our-team", label: "Our Team" },
  { href: "/contact", label: "Contact" },
];

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hoverIntent, setHoverIntent] = useState(false);
  const pathname = usePathname();
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const hoverTimeoutRef = useRef(null);
  const menuItemsRef = useRef([]);
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const isHomePage = pathname === "/";

  // Track scroll position for sticky header state
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 100);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
        setFocusedIndex(-1);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Handle escape key globally
  useEffect(() => {
    function handleEscape(e) {
      if (e.key === "Escape") {
        if (dropdownOpen) {
          setDropdownOpen(false);
          setFocusedIndex(-1);
          triggerRef.current?.focus();
        }
        if (mobileOpen) {
          setMobileOpen(false);
        }
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [dropdownOpen, mobileOpen]);

  // Hover intent for dropdown (prevents flicker)
  const handleMouseEnter = useCallback(() => {
    clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setDropdownOpen(true);
      setHoverIntent(true);
    }, 150);
  }, []);

  const handleMouseLeave = useCallback(() => {
    clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      if (hoverIntent) {
        setDropdownOpen(false);
        setHoverIntent(false);
        setFocusedIndex(-1);
      }
    }, 100);
  }, [hoverIntent]);

  // Keyboard navigation for dropdown
  const handleTriggerKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setDropdownOpen((prev) => !prev);
      if (!dropdownOpen) {
        setFocusedIndex(0);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setDropdownOpen(true);
      setFocusedIndex(0);
    }
  };

  const handleMenuKeyDown = (e) => {
    const itemCount = PROGRAM_ITEMS.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % itemCount);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + itemCount) % itemCount);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      // Move to right column (index 0->1, 2->3)
      if (focusedIndex % 2 === 0 && focusedIndex + 1 < itemCount) {
        setFocusedIndex(focusedIndex + 1);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      // Move to left column (index 1->0, 3->2)
      if (focusedIndex % 2 === 1) {
        setFocusedIndex(focusedIndex - 1);
      }
    }
  };

  // Focus management for dropdown items
  useEffect(() => {
    if (dropdownOpen && focusedIndex >= 0 && menuItemsRef.current[focusedIndex]) {
      menuItemsRef.current[focusedIndex].focus();
    }
  }, [focusedIndex, dropdownOpen]);

  const isProgramActive = PROGRAM_ITEMS.some(
    (item) => !item.external && pathname === item.href
  );

  const closeMobileMenu = () => setMobileOpen(false);

  const headerClass = `${styles.header} ${isHomePage && !scrolled ? styles.headerTransparent : styles.headerSolid} ${scrolled ? styles.headerScrolled : ""}`;

  return (
    <>
      {/* Utility Bar - not sticky, scrolls away */}
      <div className={styles.utilityBar}>
        <div className={styles.utilityWrap}>
          <div className={styles.utilityLeft}>
            <a href="tel:+19096843095" className={styles.utilityLink}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E8C36A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
              </svg>
              (909) 684-3095
            </a>
            <span className={styles.utilityDivider} />
            <span className={styles.utilityText}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E8C36A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
              Serving schools across the Inland Empire
            </span>
          </div>
          <div className={styles.utilityRight}>
            <a href={DONATE_URL} target="_blank" rel="noopener noreferrer" className={styles.utilityLink}>
              Donate
            </a>
            <a href="/instructor-login" className={styles.utilityLink}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="7" r="4"/>
                <path d="M5 21v-2a7 7 0 0 1 14 0v2"/>
              </svg>
              Instructor sign in
            </a>
          </div>
        </div>
      </div>

      {/* Main Header - sticky */}
      <header className={headerClass}>
        <nav className={styles.nav}>
          <Link href="/" className={styles.logo}>
            <Image
              src="/Images/footer_logo_gold.webp"
              alt="Shape Your Destiny"
              width={150}
              height={50}
              priority
            />
          </Link>

          <div className={styles.navRight}>
            {/* Programs Dropdown */}
            <div
              className={styles.dropdown}
              ref={dropdownRef}
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              <button
                ref={triggerRef}
                className={`${styles.navLink} ${dropdownOpen || isProgramActive ? styles.navLinkActive : ""}`}
                onClick={() => setDropdownOpen((prev) => !prev)}
                onKeyDown={handleTriggerKeyDown}
                aria-expanded={dropdownOpen}
                aria-haspopup="true"
                aria-controls="programs-menu"
              >
                Programs
                <svg
                  className={`${styles.chevron} ${dropdownOpen ? styles.chevronOpen : ""}`}
                  width="10"
                  height="10"
                  viewBox="0 0 10 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M2 3.5L5 6.5L8 3.5" />
                </svg>
              </button>
              {dropdownOpen && (
                <div
                  id="programs-menu"
                  className={styles.dropdownMenu}
                  role="menu"
                  onKeyDown={handleMenuKeyDown}
                >
                  {PROGRAM_ITEMS.map((item, index) =>
                    item.external ? (
                      <a
                        key={item.label}
                        ref={(el) => (menuItemsRef.current[index] = el)}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.dropdownItem}
                        role="menuitem"
                        tabIndex={focusedIndex === index ? 0 : -1}
                      >
                        <span className={`${styles.dropdownIcon} ${styles[`icon${item.color}`]}`}>
                          {item.icon}
                        </span>
                        <span className={styles.dropdownText}>
                          <span className={styles.dropdownLabel}>
                            {item.label}
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M7.5 2.5L2.5 7.5M7.5 2.5H4M7.5 2.5V6"/>
                            </svg>
                          </span>
                          <span className={styles.dropdownDesc}>{item.desc}</span>
                        </span>
                      </a>
                    ) : (
                      <Link
                        key={item.label}
                        ref={(el) => (menuItemsRef.current[index] = el)}
                        href={item.href}
                        className={`${styles.dropdownItem} ${pathname === item.href ? styles.dropdownItemActive : ""}`}
                        role="menuitem"
                        tabIndex={focusedIndex === index ? 0 : -1}
                        onClick={() => {
                          setDropdownOpen(false);
                          setFocusedIndex(-1);
                        }}
                      >
                        <span className={`${styles.dropdownIcon} ${styles[`icon${item.color}`]}`}>
                          {item.icon}
                        </span>
                        <span className={styles.dropdownText}>
                          <span className={styles.dropdownLabel}>{item.label}</span>
                          <span className={styles.dropdownDesc}>{item.desc}</span>
                        </span>
                      </Link>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Nav Links */}
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className={`${styles.navLink} ${pathname === link.href ? styles.navLinkActive : ""}`}
              >
                {link.label}
              </Link>
            ))}

            {/* CTA Button */}
            <Link href="/contact?interest=school" className={styles.ctaBtn}>
              Bring us to your school
            </Link>
          </div>

          {/* Mobile: CTA + Burger */}
          <div className={styles.mobileRight}>
            <Link href="/contact?interest=school" className={styles.mobileCta}>
              Get started
            </Link>
            <button
              className={styles.burger}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((o) => !o)}
            >
              {mobileOpen ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M3 6h18M3 12h18M3 18h18"/>
                </svg>
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Menu - full screen overlay */}
      {mobileOpen && (
        <div className={styles.mobileOverlay}>
          <div className={styles.mobileMenu}>
            <div className={styles.mobileSection}>
              <span className={styles.mobileSectionLabel}>Programs</span>
              {PROGRAM_ITEMS.map((item) =>
                item.external ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.mobileItem}
                    onClick={closeMobileMenu}
                  >
                    <span className={`${styles.mobileIcon} ${styles[`icon${item.color}`]}`}>
                      {item.icon}
                    </span>
                    <span className={styles.mobileItemText}>
                      <span className={styles.mobileItemLabel}>
                        {item.label}
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M7.5 2.5L2.5 7.5M7.5 2.5H4M7.5 2.5V6"/>
                        </svg>
                      </span>
                      <span className={styles.mobileItemDesc}>{item.desc}</span>
                    </span>
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`${styles.mobileItem} ${pathname === item.href ? styles.mobileItemActive : ""}`}
                    onClick={closeMobileMenu}
                  >
                    <span className={`${styles.mobileIcon} ${styles[`icon${item.color}`]}`}>
                      {item.icon}
                    </span>
                    <span className={styles.mobileItemText}>
                      <span className={styles.mobileItemLabel}>{item.label}</span>
                      <span className={styles.mobileItemDesc}>{item.desc}</span>
                    </span>
                  </Link>
                )
              )}
            </div>

            <div className={styles.mobileSection}>
              <Link href="/#for-schools" className={styles.mobileLink} onClick={closeMobileMenu}>
                For Schools
              </Link>
              <Link href="/our-team" className={styles.mobileLink} onClick={closeMobileMenu}>
                Our Team
              </Link>
              <Link href="/join" className={styles.mobileLink} onClick={closeMobileMenu}>
                Join Our Team
              </Link>
              <Link href="/contact" className={styles.mobileLink} onClick={closeMobileMenu}>
                Contact
              </Link>
            </div>

            <div className={styles.mobileFooter}>
              <a href={DONATE_URL} target="_blank" rel="noopener noreferrer" className={styles.mobileFooterLink}>
                Donate
              </a>
              <Link href="/instructor-login" className={styles.mobileFooterLink} onClick={closeMobileMenu}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="7" r="4"/>
                  <path d="M5 21v-2a7 7 0 0 1 14 0v2"/>
                </svg>
                Instructor sign in
              </Link>
              <a href="tel:+19096843095" className={styles.mobileFooterLink}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
                (909) 684-3095
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
