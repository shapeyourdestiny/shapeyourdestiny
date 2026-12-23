"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import styles from "./InstructorDetail.module.css";
import {
  archiveInstructorAction,
  deleteInstructorAction,
  sendPasswordResetAction,
  sendInviteEmailAction,
} from "@/lib/instructors/actions";
import { useToast } from "../../components/Toast";
import NotesHistory from "./NotesHistory";
import ScheduleTab from "./ScheduleTab";
import { formatPhone } from "@/lib/format";
import { isSportsProgram, PROGRAMS } from "@/lib/programs";
import EditProfilePopup from "./EditProfilePopup";

const AVATAR_COLORS = [
  "#3E8FA0",
  "#6FCB55",
  "#3FC0E8",
  "#2B4FA3",
  "#2C6E7D",
  "#1F3F91",
];

function getAvatarColor(name) {
  const hash = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

const CALENDAR_APPS = {
  apple: "Apple Calendar",
  google: "Google Calendar",
  outlook: "Outlook",
  other: "other app",
};

export default function InstructorDetail({ instructor, notesData, attendanceData, calendarSyncStatus, payRate: initialPayRate, programRates: initialProgramRates = [], classNotes = [], sessionReviews = [], availability = null, inviteDetails = null, scheduleData = null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const [showEditProfilePopup, setShowEditProfilePopup] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Invite state
  const [inviteEmail] = useState(inviteDetails?.sent_to || "");

  // Pay rate state
  const [payRate] = useState(initialPayRate);

  // Tab state from URL - "schedule" is default
  const rawTab = searchParams.get("tab");
  // Legacy tab redirects: details and availability go to schedule
  const currentTab = rawTab === "details" || rawTab === "availability" ? "schedule" : (rawTab || "schedule");

  const handleTabChange = (tab) => {
    const params = new URLSearchParams(searchParams);
    if (tab === "schedule") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const query = params.toString();
    router.push(`/admin/instructors/${instructor.id}${query ? `?${query}` : ""}`, { scroll: false });
  };

  const handleRefreshNotes = () => {
    router.refresh();
  };

  const canDelete = instructor.totalSessions === 0;
  const isArchived = instructor.status === "archived";
  const isInvited = instructor.status === "invited";

  const handleBack = () => {
    router.push("/admin/instructors");
  };

  const handleArchive = async () => {
    if (!confirm(`${isArchived ? "Restore" : "Archive"} ${instructor.full_name}?`)) {
      return;
    }

    const result = await archiveInstructorAction(instructor.id, !isArchived);
    if (result.error) {
      alert(result.error);
    } else {
      router.refresh();
    }
  };

  const handleDelete = async () => {
    if (!canDelete) return;

    if (
      !confirm(
        `Delete ${instructor.full_name}? This will permanently remove their account and cannot be undone.`
      )
    ) {
      return;
    }

    const result = await deleteInstructorAction(instructor.id);
    if (result.error) {
      alert(result.error);
    } else {
      router.push("/admin/instructors");
    }
  };

  const handleResetPassword = async () => {
    if (!confirm(`Send password reset email to ${instructor.full_name}?`)) {
      return;
    }

    const result = await sendPasswordResetAction(instructor.id);
    if (result.error) {
      alert(result.error);
    } else {
      alert(`Password reset email sent to ${result.email}`);
    }
  };

  const handleResendInvite = async () => {
    if (!inviteEmail.includes("@")) {
      showToast({ message: "Please enter a valid email", type: "error" });
      return;
    }
    const result = await sendInviteEmailAction(instructor.id, inviteEmail);
    if (result.error) {
      showToast({ message: result.error, type: "error" });
    } else {
      showToast({
        message: "Invite resent",
        type: "success",
        action: {
          label: "Copy link",
          onClick: () => {
            const baseUrl = window.location.origin;
            const registerUrl = `${baseUrl}/instructor-login/register?code=${encodeURIComponent(result.code)}`;
            navigator.clipboard.writeText(registerUrl);
            showToast({ message: "Link copied", type: "info" });
          },
        },
      });
      router.refresh();
    }
  };

  // Status badge text
  const statusText = instructor.status === "not_invited"
    ? "Not invited"
    : instructor.status.charAt(0).toUpperCase() + instructor.status.slice(1);

  return (
    <div className={styles.container}>
      <button type="button" className={styles.backLink} onClick={handleBack}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Instructors
      </button>

      {/* Hero Header Card (Phase 2) */}
      <div className={styles.phero}>
        <div className={styles.ptop}>
          {instructor.headshotUrl ? (
            <Image
              src={instructor.headshotUrl}
              alt=""
              width={84}
              height={84}
              className={styles.bigavImg}
            />
          ) : (
            <div
              className={styles.bigav}
              style={{ background: getAvatarColor(instructor.full_name) }}
            >
              {getInitials(instructor.full_name)}
            </div>
          )}
          <div className={styles.pid}>
            <div className={styles.hn}>
              <h1>{instructor.full_name}</h1>
              <span className={`${styles.actPill} ${instructor.status === "archived" ? styles.archived : instructor.status === "invited" || instructor.status === "not_invited" ? styles.invited : ""}`}>
                {statusText}
              </span>
            </div>
            <p className={styles.joinedP}>Joined {formatDate(instructor.created_at)}</p>
            <div className={styles.cts}>
              <span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M3 7l9 6 9-6" />
                </svg>
                {instructor.email || "No email"}
              </span>
              <span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
                </svg>
                {formatPhone(instructor.phone)}
              </span>
            </div>
          </div>
          <div className={styles.pact}>
            <button type="button" className={styles.editProfileBtn} onClick={() => setShowEditProfilePopup(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
              Edit profile
            </button>
            <div style={{ position: "relative" }}>
              <button type="button" className={styles.moreBtn} onClick={() => setShowMoreMenu(!showMoreMenu)}>
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="1.8" />
                  <circle cx="12" cy="12" r="1.8" />
                  <circle cx="19" cy="12" r="1.8" />
                </svg>
              </button>
              {showMoreMenu && (
                <>
                  <div className={styles.moreMenuBackdrop} onClick={() => setShowMoreMenu(false)} />
                  <div className={styles.moreMenu}>
                    {instructor.hasAccount && (
                      <button type="button" className={styles.moreMenuItem} onClick={() => { setShowMoreMenu(false); handleResetPassword(); }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0110 0v4" />
                        </svg>
                        Send password reset
                      </button>
                    )}
                    {isInvited && inviteDetails && (
                      <button type="button" className={styles.moreMenuItem} onClick={() => { setShowMoreMenu(false); handleResendInvite(); }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="M3 7l9 6 9-6" />
                        </svg>
                        Resend invite
                      </button>
                    )}
                    <button type="button" className={styles.moreMenuItem} onClick={() => { setShowMoreMenu(false); handleArchive(); }}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        {isArchived ? (
                          <><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="10" /></>
                        ) : (
                          <><path d="M21 8v13H3V8" /><path d="M1 3h22v5H1z" /><path d="M10 12h4" /></>
                        )}
                      </svg>
                      {isArchived ? "Restore instructor" : "Archive instructor"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.moreMenuItem} ${styles.danger} ${!canDelete ? styles.disabled : ""}`}
                      onClick={() => { if (canDelete) { setShowMoreMenu(false); handleDelete(); } }}
                      disabled={!canDelete}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 6h18" /><path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" /><path d="M19 6l-1 14H6L5 6" />
                      </svg>
                      <span>
                        Delete instructor
                        {!canDelete && (
                          <span className={styles.moreMenuHint}>Has {instructor.totalSessions} sessions. Archive instead to keep their records.</span>
                        )}
                      </span>
                    </button>
                    <div className={styles.moreMenuDivider} />
                    <div className={styles.moreMenuInfo}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                      Calendar sync: {calendarSyncStatus?.enabled
                        ? `on${calendarSyncStatus.calendar_app ? `, ${CALENDAR_APPS[calendarSyncStatus.calendar_app] || calendarSyncStatus.calendar_app}` : ""}`
                        : "off"}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        {/* Programs & Pay Row */}
        <div className={styles.pinfo2}>
          <span className={styles.lbl}>Programs &amp; pay</span>
          <div className={styles.pp2}>
            {/* Show pills for programs instructor can teach + any with sessions */}
            {PROGRAMS.filter(p =>
              instructor.programs?.includes(p.key) || instructor.sessionsByProgram?.[p.key] > 0
            ).map(p => {
              // Check for per-program rate first, fall back to legacy payRate
              const programRate = initialProgramRates.find(r => r.program === p.key);
              const rate = programRate?.rate ?? payRate;
              const unit = programRate?.unit || "class";
              return (
                <span key={p.key} className={styles.prg}>
                  <i className={`${styles.prgDot} ${styles[p.key]}`} />
                  {p.short}
                  {rate != null ? (
                    <><b>${Number(rate).toFixed(0)}</b><em>/ {unit}</em></>
                  ) : (
                    <b className={styles.miss}>Not set</b>
                  )}
                </span>
              );
            })}
            {/* Training pill - only show when real training rate exists */}
            {(() => {
              const trainingRate = initialProgramRates.find(r => r.program === "training");
              return trainingRate?.rate != null ? (
                <span className={`${styles.prg} ${styles.training}`}>
                  Training <b>${Number(trainingRate.rate).toFixed(0)}</b><em>/ {trainingRate.unit || "hr"}</em>
                </span>
              ) : null;
            })()}
          </div>
        </div>
      </div>

      {/* Tabs (Phase 2) */}
      <div className={styles.tabRowNew}>
        <button
          type="button"
          className={`${styles.tabNew} ${currentTab === "schedule" ? styles.on : ""}`}
          onClick={() => handleTabChange("schedule")}
        >
          Schedule
        </button>
        <button
          type="button"
          className={`${styles.tabNew} ${currentTab === "notes" ? styles.on : ""}`}
          onClick={() => handleTabChange("notes")}
        >
          Notes &amp; history
        </button>
        {sessionReviews.length > 0 && (
          <button
            type="button"
            className={`${styles.tabNew} ${currentTab === "reviews" ? styles.on : ""}`}
            onClick={() => handleTabChange("reviews")}
          >
            Reviews ({sessionReviews.length})
          </button>
        )}
        <div className={styles.tabLock}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          Admins only. {instructor.full_name.split(" ")[0]} never sees this page.
        </div>
      </div>

      {/* Schedule Tab */}
      {(currentTab === "schedule" || currentTab === "attendance") && (
        <ScheduleTab
          scheduleData={scheduleData}
          instructorName={instructor.full_name}
          availability={availability}
          attendanceData={attendanceData}
          profileId={instructor.id}
        />
      )}

      {/* Notes & History Tab */}
      {currentTab === "notes" && notesData && (
        <NotesHistory
          instructor={instructor}
          notesData={notesData}
          classNotes={classNotes}
          onRefresh={handleRefreshNotes}
        />
      )}

      {/* Session Reviews Tab */}
      {currentTab === "reviews" && sessionReviews.length > 0 && (
        <div className={styles.reviewsTab}>
          <h3>Session Reviews</h3>
          <p className={styles.reviewsSubtitle}>
            Feedback submitted at the end of teaching sessions.
          </p>

          <div className={styles.reviewsList}>
            {sessionReviews.map((review) => {
              const schoolName = review.classes?.schools?.name || "Unknown School";
              const programName = isSportsProgram(review.classes?.program) ? "Sports" : "Wellness";
              const isSubmitted = review.status === "submitted";

              return (
                <div key={review.id} className={styles.reviewCard}>
                  <div className={styles.reviewHeader}>
                    <div className={styles.reviewMeta}>
                      <span className={styles.reviewSchool}>{schoolName}</span>
                      <span className={styles.reviewProgram}>{programName}</span>
                    </div>
                    <span className={styles.reviewDate}>
                      {formatDate(review.session_end)}
                    </span>
                  </div>

                  {isSubmitted ? (
                    <>
                      <div className={styles.reviewStars}>
                        <div className={styles.reviewStarRow}>
                          <span className={styles.reviewStarLabel}>Overall</span>
                          <span className={styles.reviewStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.overall ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                        <div className={styles.reviewStarRow}>
                          <span className={styles.reviewStarLabel}>Kids growth</span>
                          <span className={styles.reviewStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.kids_growth ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                        <div className={styles.reviewStarRow}>
                          <span className={styles.reviewStarLabel}>SYD support</span>
                          <span className={styles.reviewStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.support ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                        {review.school_support && (
                          <div className={styles.reviewStarRow}>
                            <span className={styles.reviewStarLabel}>School support</span>
                            <span className={styles.reviewStarIcons}>
                              {[1, 2, 3, 4, 5].map((i) => (
                                <svg key={i} viewBox="0 0 24 24" className={i <= review.school_support ? styles.starFilled : styles.starEmpty}>
                                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                </svg>
                              ))}
                            </span>
                          </div>
                        )}
                        {review.self_assessment && (
                          <div className={styles.reviewStarRow}>
                            <span className={styles.reviewStarLabel}>Self-assessment</span>
                            <span className={styles.reviewStarIcons}>
                              {[1, 2, 3, 4, 5].map((i) => (
                                <svg key={i} viewBox="0 0 24 24" className={i <= review.self_assessment ? styles.starFilled : styles.starEmpty}>
                                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                </svg>
                              ))}
                            </span>
                          </div>
                        )}
                      </div>

                      {review.went_well && (
                        <div className={styles.reviewField}>
                          <span className={styles.reviewFieldLabel}>Went well</span>
                          <p>{review.went_well}</p>
                        </div>
                      )}

                      {review.change_next && (
                        <div className={styles.reviewField}>
                          <span className={styles.reviewFieldLabel}>Change next time</span>
                          <p>{review.change_next}</p>
                        </div>
                      )}

                      {review.needs && (
                        <div className={styles.reviewField}>
                          <span className={styles.reviewFieldLabel}>Needs</span>
                          <p>{review.needs}</p>
                        </div>
                      )}

                      {review.school_feedback && (
                        <div className={styles.reviewField}>
                          <span className={styles.reviewFieldLabel}>School feedback</span>
                          <p>{review.school_feedback}</p>
                        </div>
                      )}

                      {review.team_feedback && (
                        <div className={styles.reviewField}>
                          <span className={styles.reviewFieldLabel}>Team feedback</span>
                          <p>{review.team_feedback}</p>
                        </div>
                      )}

                      {review.coworkers?.filter(cw => cw.rating != null).length > 0 && (
                        <div className={styles.reviewCoworkers}>
                          <span className={styles.reviewFieldLabel}>Coworker ratings</span>
                          <div className={styles.coworkerList}>
                            {review.coworkers.filter(cw => cw.rating != null).map((cw) => (
                              <div key={cw.id} className={styles.coworkerItem}>
                                <span className={styles.coworkerName}>{cw.profiles?.full_name}</span>
                                <span className={styles.coworkerRatingStars}>
                                  {[1, 2, 3, 4, 5].map((i) => (
                                    <svg key={i} viewBox="0 0 24 24" className={i <= cw.rating ? styles.starFilled : styles.starEmpty}>
                                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                    </svg>
                                  ))}
                                </span>
                                {cw.comment && (
                                  <p className={styles.coworkerComment}>{cw.comment}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className={styles.reviewPending}>
                      <span className={styles.pendingBadge}>Pending</span>
                      <span className={styles.pendingDue}>
                        Due {formatDate(review.due_date)}
                      </span>
                    </div>
                  )}

                  <div className={styles.reviewFooter}>
                    <span>{review.classes_taught} classes taught</span>
                    <span>
                      {formatDate(review.session_start)} – {formatDate(review.session_end)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Profile Popup */}
      <EditProfilePopup
        open={showEditProfilePopup}
        onClose={() => setShowEditProfilePopup(false)}
        instructor={instructor}
        programRates={initialProgramRates}
        onSaved={() => {
          showToast({ message: "Profile saved", type: "success" });
          router.refresh();
        }}
      />
    </div>
  );
}
