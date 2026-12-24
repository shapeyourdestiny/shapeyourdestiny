"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import styles from "./Sidebar.module.css";

// Icons as components for reuse
const HomeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </svg>
);

const InboxIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
    <path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z" />
  </svg>
);

const InstructorsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
  </svg>
);

const ApplicationsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
);

const PayrollIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="1" x2="12" y2="23" />
    <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
  </svg>
);

const ProgramsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21h18" />
    <path d="M5 21V8l7-5 7 5v13" />
    <path d="M9 21v-6h6v6" />
  </svg>
);

const ScheduleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const IncidentsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);

const UpdatesIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
  </svg>
);

const SurveysIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l3 3L22 4" />
    <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
  </svg>
);

const ResourcesIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z" />
    <path d="M20 4h-6a3 3 0 0 0-3 3M20 4v14h-6" />
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <path d="M21 21l-4.35-4.35" />
  </svg>
);

const ExternalLinkIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const LogoutIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

// Navigation structure with groups
const NAV_STRUCTURE = {
  top: [
    { href: "/admin/dashboard", label: "Home", icon: HomeIcon, showInTabs: true },
    { href: "/admin/inbox", label: "Inbox", icon: InboxIcon, badgeKey: "inboxCount", badgeColor: "orange", showInTabs: true },
  ],
  groups: [
    {
      label: "People",
      items: [
        { href: "/admin/instructors", label: "Instructors", icon: InstructorsIcon, showInTabs: true },
        { href: "/admin/applications", label: "Applications", icon: ApplicationsIcon, badgeKey: "applicationsCount", badgeColor: "orange" },
        { href: "/admin/payroll", label: "Payroll", icon: PayrollIcon, showInTabs: true },
      ],
    },
    {
      label: "Classes",
      items: [
        { href: "/admin/programs", label: "Programs", icon: ProgramsIcon },
        { href: "/admin/schedule", label: "Schedule", icon: ScheduleIcon, showInTabs: true },
        { href: "/admin/incident-reports", label: "Incidents", icon: IncidentsIcon, badgeKey: "incidentCount", badgeColor: "red" },
      ],
    },
    {
      label: "Share",
      items: [
        { href: "/admin/updates", label: "Updates", icon: UpdatesIcon },
        { href: "/admin/surveys", label: "Surveys", icon: SurveysIcon },
        { href: "/admin/resources", label: "Resources", icon: ResourcesIcon },
      ],
    },
  ],
};

// Flatten for easy lookup
const ALL_NAV_ITEMS = [
  ...NAV_STRUCTURE.top,
  ...NAV_STRUCTURE.groups.flatMap((g) => g.items),
];

// Get page title from pathname
function getPageTitle(pathname) {
  const item = ALL_NAV_ITEMS.find((i) => pathname.startsWith(i.href));
  return item?.label || "Admin";
}

export default function Sidebar({ profile, incidentCount = 0, inboxCount = 0, applicationsCount = 0 }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState({ people: [], classes: [], pages: [] });
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const avatarMenuRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/instructor-login");
  };

  const initial = profile?.full_name?.charAt(0)?.toUpperCase() || "A";

  const getBadgeCount = (item) => {
    if (item.badgeKey === "incidentCount") return incidentCount;
    if (item.badgeKey === "inboxCount") return inboxCount;
    if (item.badgeKey === "applicationsCount") return applicationsCount;
    return 0;
  };

  const isActive = (href) => {
    if (href === "/admin/dashboard" || href === "/admin/inbox") {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  // Close avatar menu on click outside
  useEffect(() => {
    if (!avatarMenuOpen) return;
    const handleClick = (e) => {
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(e.target)) {
        setAvatarMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [avatarMenuOpen]);

  // Close more menu on escape
  useEffect(() => {
    if (!moreOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [moreOpen]);

  // Lock body scroll when more menu is open
  useEffect(() => {
    if (moreOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [moreOpen]);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
        setSearchQuery("");
        setSearchResults({ people: [], classes: [], pages: [] });
        setFocusedIndex(-1);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen]);

  // Focus search input when modal opens
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Search function
  const performSearch = useCallback(async (query) => {
    if (!query.trim()) {
      setSearchResults({ people: [], classes: [], pages: [] });
      return;
    }

    const q = query.toLowerCase();

    // Search pages (nav items)
    const pages = ALL_NAV_ITEMS
      .filter((item) => item.label.toLowerCase().includes(q))
      .slice(0, 5)
      .map((item) => ({
        type: "page",
        title: item.label,
        href: item.href,
        icon: item.icon,
      }));

    // Search people and classes from database
    const supabase = createClient();

    const { data: people } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .or(`full_name.ilike.%${query}%,email.ilike.%${query}%,phone.ilike.%${query}%`)
      .eq("role", "instructor")
      .limit(5);

    const { data: classes } = await supabase
      .from("classes")
      .select("id, school_name, program")
      .or(`school_name.ilike.%${query}%,program.ilike.%${query}%`)
      .limit(5);

    setSearchResults({
      people: (people || []).map((p) => ({
        type: "person",
        title: p.full_name,
        sub: p.email,
        href: `/admin/instructors/${p.id}`,
      })),
      classes: (classes || []).map((c) => ({
        type: "class",
        title: c.school_name,
        sub: c.program,
        href: `/admin/programs?class=${c.id}`,
      })),
      pages,
    });
    setFocusedIndex(-1);
  }, []);

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(searchQuery);
    }, 200);
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery, performSearch]);

  // Handle search navigation
  const allResults = [
    ...searchResults.people,
    ...searchResults.classes,
    ...searchResults.pages,
  ];

  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((prev) => Math.min(prev + 1, allResults.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((prev) => Math.max(prev - 1, -1));
    } else if (e.key === "Enter" && focusedIndex >= 0 && allResults[focusedIndex]) {
      e.preventDefault();
      router.push(allResults[focusedIndex].href);
      setSearchOpen(false);
      setSearchQuery("");
      setSearchResults({ people: [], classes: [], pages: [] });
      setFocusedIndex(-1);
    }
  };

  const handleResultClick = (result) => {
    router.push(result.href);
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults({ people: [], classes: [], pages: [] });
    setFocusedIndex(-1);
    setMoreOpen(false);
  };

  // Items for bottom tabs
  const tabItems = ALL_NAV_ITEMS.filter((i) => i.showInTabs);

  // Check if current path matches a tab (or is in More menu)
  const isInMoreMenu = !tabItems.some((i) => pathname.startsWith(i.href));

  // Check for Mac vs Windows for key hint
  const isMac = typeof navigator !== "undefined" && navigator.platform?.toLowerCase().includes("mac");
  const keyHint = isMac ? "⌘K" : "Ctrl K";

  // Render nav item
  const renderNavItem = (item) => {
    const active = isActive(item.href);
    const badgeCount = getBadgeCount(item);
    const Icon = item.icon;
    return (
      <a
        key={item.href}
        href={item.href}
        className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
      >
        <span className={styles.iconTile}>
          <Icon />
        </span>
        {item.label}
        {badgeCount > 0 && (
          <span className={`${styles.badge} ${item.badgeColor === "red" ? styles.badgeRed : styles.badgeOrange}`}>
            {badgeCount}
          </span>
        )}
      </a>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <Image
            src="/Images/footer_logo_gold.webp"
            alt="Shape Your Destiny"
            width={120}
            height={46}
            className={styles.logo}
            priority
          />
          <span className={styles.adminPill}>Admin</span>
        </div>

        {/* Search box */}
        <button className={styles.searchBox} onClick={() => setSearchOpen(true)}>
          <span className={styles.searchIcon}>
            <SearchIcon />
          </span>
          <span className={styles.searchText}>Search</span>
          <span className={styles.searchHint}>{keyHint}</span>
        </button>

        <nav className={styles.nav}>
          {/* Top group (Home, Inbox) */}
          <div className={styles.topGroup}>
            {NAV_STRUCTURE.top.map(renderNavItem)}
          </div>

          {/* Grouped navigation */}
          {NAV_STRUCTURE.groups.map((group) => (
            <div key={group.label} className={styles.navGroup}>
              <span className={styles.navLabel}>{group.label}</span>
              {group.items.map(renderNavItem)}
            </div>
          ))}
        </nav>

        {/* Bottom section */}
        <div className={styles.bottomSection}>
          <a
            href="https://shapeyourdestiny.dance"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.publicLink}
          >
            <ExternalLinkIcon />
            Public website
          </a>
          <div className={styles.profileCard}>
            <div className={styles.avatar}>{initial}</div>
            <div className={styles.profileInfo}>
              <span className={styles.profileName}>{profile?.full_name || "Admin"}</span>
              <span className={styles.profileEmail}>{profile?.email || ""}</span>
            </div>
            <button onClick={handleLogout} className={styles.logoutBtn} title="Sign out">
              <LogoutIcon />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className={styles.mobileTopBar}>
        <Image
          src="/Images/footer_logo_gold.webp"
          alt="SYD"
          width={32}
          height={32}
          className={styles.mobileTopLogo}
          priority
        />
        <h1 className={styles.mobileTopTitle}>{getPageTitle(pathname)}</h1>
        <div className={styles.mobileAvatarWrapper} ref={avatarMenuRef}>
          <button
            className={styles.mobileAvatar}
            onClick={() => setAvatarMenuOpen(!avatarMenuOpen)}
            aria-label="Account menu"
          >
            {initial}
          </button>
          {avatarMenuOpen && (
            <div className={styles.avatarMenu}>
              <div className={styles.avatarMenuHeader}>
                <span className={styles.avatarMenuName}>{profile?.full_name || "Admin"}</span>
                <span className={styles.avatarMenuRole}>Admin</span>
              </div>
              <button onClick={handleLogout} className={styles.avatarMenuItem}>
                <LogoutIcon />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav className={styles.mobileTabBar}>
        {tabItems.map((item) => {
          const active = isActive(item.href);
          const badgeCount = getBadgeCount(item);
          const Icon = item.icon;
          return (
            <a
              key={item.href}
              href={item.href}
              className={`${styles.mobileTab} ${active ? styles.mobileTabActive : ""}`}
            >
              <span className={styles.mobileTabIcon}>
                <Icon />
              </span>
              <span className={styles.mobileTabLabel}>{item.label}</span>
              {badgeCount > 0 && (
                <span className={styles.mobileTabBadge}>{badgeCount}</span>
              )}
            </a>
          );
        })}
        <button
          className={`${styles.mobileTab} ${isInMoreMenu || moreOpen ? styles.mobileTabActive : ""}`}
          onClick={() => setMoreOpen(true)}
        >
          <span className={styles.mobileTabIcon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="1" />
              <circle cx="12" cy="5" r="1" />
              <circle cx="12" cy="19" r="1" />
            </svg>
          </span>
          <span className={styles.mobileTabLabel}>More</span>
        </button>
      </nav>

      {/* More Menu (Full Screen) */}
      {moreOpen && (
        <div className={styles.moreOverlay}>
          <div className={styles.moreMenu}>
            <div className={styles.moreHeader}>
              <h2 className={styles.moreTitle}>Menu</h2>
              <button
                className={styles.moreClose}
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Mobile search */}
            <div className={styles.mobileSearch}>
              <button
                className={styles.mobileSearchBtn}
                onClick={() => {
                  setMoreOpen(false);
                  setSearchOpen(true);
                }}
              >
                <SearchIcon />
                <span>Search...</span>
              </button>
            </div>

            <div className={styles.moreNav}>
              {/* Top items */}
              <div className={styles.moreGroup}>
                {NAV_STRUCTURE.top.map((item) => {
                  const active = isActive(item.href);
                  const badgeCount = getBadgeCount(item);
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      className={`${styles.moreItem} ${active ? styles.moreItemActive : ""}`}
                      onClick={() => setMoreOpen(false)}
                    >
                      <span className={styles.moreItemIcon}>
                        <Icon />
                      </span>
                      <span className={styles.moreItemLabel}>{item.label}</span>
                      {badgeCount > 0 && (
                        <span className={`${styles.moreItemBadge} ${item.badgeColor === "red" ? styles.red : styles.orange}`}>
                          {badgeCount}
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>

              {/* Grouped items */}
              {NAV_STRUCTURE.groups.map((group) => (
                <div key={group.label} className={styles.moreGroup}>
                  <div className={styles.moreGroupLabel}>{group.label}</div>
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    const badgeCount = getBadgeCount(item);
                    const Icon = item.icon;
                    return (
                      <a
                        key={item.href}
                        href={item.href}
                        className={`${styles.moreItem} ${active ? styles.moreItemActive : ""}`}
                        onClick={() => setMoreOpen(false)}
                      >
                        <span className={styles.moreItemIcon}>
                          <Icon />
                        </span>
                        <span className={styles.moreItemLabel}>{item.label}</span>
                        {badgeCount > 0 && (
                          <span className={`${styles.moreItemBadge} ${item.badgeColor === "red" ? styles.red : styles.orange}`}>
                            {badgeCount}
                          </span>
                        )}
                      </a>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className={styles.moreBottom}>
              <a
                href="https://shapeyourdestiny.dance"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.morePublicLink}
              >
                <ExternalLinkIcon />
                Public website
              </a>
              <button onClick={handleLogout} className={styles.moreLogout}>
                <LogoutIcon />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search Modal */}
      {searchOpen && (
        <div
          className={styles.searchOverlay}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSearchOpen(false);
              setSearchQuery("");
              setSearchResults({ people: [], classes: [], pages: [] });
              setFocusedIndex(-1);
            }
          }}
        >
          <div className={styles.searchModal}>
            <input
              ref={searchInputRef}
              type="text"
              className={styles.searchModalInput}
              placeholder="Search people, classes, pages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />

            <div className={styles.searchResults}>
              {searchResults.people.length === 0 &&
               searchResults.classes.length === 0 &&
               searchResults.pages.length === 0 &&
               searchQuery.trim() && (
                <div className={styles.searchEmpty}>No results found</div>
              )}

              {searchResults.people.length > 0 && (
                <div className={styles.searchGroup}>
                  <div className={styles.searchGroupLabel}>People</div>
                  {searchResults.people.map((result, idx) => (
                    <div
                      key={result.href}
                      className={`${styles.searchResult} ${focusedIndex === idx ? styles.focused : ""}`}
                      onClick={() => handleResultClick(result)}
                    >
                      <span className={styles.searchResultIcon}>
                        <InstructorsIcon />
                      </span>
                      <div className={styles.searchResultContent}>
                        <div className={styles.searchResultTitle}>{result.title}</div>
                        {result.sub && <div className={styles.searchResultSub}>{result.sub}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {searchResults.classes.length > 0 && (
                <div className={styles.searchGroup}>
                  <div className={styles.searchGroupLabel}>Classes</div>
                  {searchResults.classes.map((result, idx) => {
                    const globalIdx = searchResults.people.length + idx;
                    return (
                      <div
                        key={result.href}
                        className={`${styles.searchResult} ${focusedIndex === globalIdx ? styles.focused : ""}`}
                        onClick={() => handleResultClick(result)}
                      >
                        <span className={styles.searchResultIcon}>
                          <ProgramsIcon />
                        </span>
                        <div className={styles.searchResultContent}>
                          <div className={styles.searchResultTitle}>{result.title}</div>
                          {result.sub && <div className={styles.searchResultSub}>{result.sub}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {searchResults.pages.length > 0 && (
                <div className={styles.searchGroup}>
                  <div className={styles.searchGroupLabel}>Pages</div>
                  {searchResults.pages.map((result, idx) => {
                    const globalIdx = searchResults.people.length + searchResults.classes.length + idx;
                    const Icon = result.icon;
                    return (
                      <div
                        key={result.href}
                        className={`${styles.searchResult} ${focusedIndex === globalIdx ? styles.focused : ""}`}
                        onClick={() => handleResultClick(result)}
                      >
                        <span className={styles.searchResultIcon}>
                          <Icon />
                        </span>
                        <div className={styles.searchResultContent}>
                          <div className={styles.searchResultTitle}>{result.title}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className={styles.searchHintBottom}>
              <span><kbd>↑</kbd> <kbd>↓</kbd> to navigate</span>
              <span><kbd>Enter</kbd> to select</span>
              <span><kbd>Esc</kbd> to close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
