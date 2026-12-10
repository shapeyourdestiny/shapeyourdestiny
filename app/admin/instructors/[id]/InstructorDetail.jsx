"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import styles from "./InstructorDetail.module.css";
import {
  archiveInstructorAction,
  deleteInstructorAction,
  sendPasswordResetAction,
  updateInstructorAction,
  updateInstructorDistrictsAction,
  sendInviteEmailAction,
  cancelInviteAction,
  updatePayRateAction,
} from "@/lib/instructors/actions";
import { useToast } from "../../components/Toast";
import NotesHistory from "./NotesHistory";
import AttendanceTab from "./AttendanceTab";
import { formatPhone } from "@/lib/format";
import {
  TIME_BLOCKS,
  WEEKDAYS,
  toDayFull,
  formatRange,
  DAY_START_TIME,
  DAY_END_TIME,
  QUICK_PICKS,
} from "@/lib/availability/blocks";
import {
  adminUpdateAvailabilityAction,
  sendAvailabilityReminderAction,
} from "@/lib/availability/actions";
import { isSportsProgram, programColor, programShort, PROGRAMS } from "@/lib/programs";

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

function formatSessionDate(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

function isStale(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const days = (now - d) / (1000 * 60 * 60 * 24);
  return days > 90;
}

const CALENDAR_APPS = {
  apple: "Apple Calendar",
  google: "Google Calendar",
  outlook: "Outlook",
  other: "other app",
};

export default function InstructorDetail({ instructor, districts = [], notesData, attendanceData, calendarSyncStatus, payRate: initialPayRate, classNotes = [], sessionReviews = [], availability = null, availabilityHistory = [], currentClasses = [], inviteDetails = null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);

  // Edit form state
  const [fullName, setFullName] = useState(instructor.full_name || "");
  const [phone, setPhone] = useState(instructor.phone || "");
  const [selectedDistrictIds, setSelectedDistrictIds] = useState(
    instructor.districts?.map((d) => d.id) || []
  );

  // Invite state
  const [inviteEmail, setInviteEmail] = useState(inviteDetails?.sent_to || "");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  // Pay rate state
  const [payRate, setPayRate] = useState(initialPayRate);
  const [editingPay, setEditingPay] = useState(false);
  const [payRateInput, setPayRateInput] = useState(initialPayRate?.toString() || "");
  const [savingPay, setSavingPay] = useState(false);

  // Availability state - use new hours format
  const getInitialHours = () => {
    if (availability?.hours && Object.keys(availability.hours).length > 0) {
      return availability.hours;
    }
    return {};
  };
  const [editingAvailability, setEditingAvailability] = useState(false);
  const [availHours, setAvailHours] = useState(getInitialHours());
  const [availMaxClasses, setAvailMaxClasses] = useState(availability?.max_classes_per_week ?? "");
  const [availNote, setAvailNote] = useState(availability?.note || "");
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Helper to check if availability has data
  const hasAvailabilityData = (avail) => {
    if (!avail) return false;
    if (avail.hours && Object.keys(avail.hours).length > 0) return true;
    return false;
  };

  // Tab state from URL
  const currentTab = searchParams.get("tab") || "details";

  const handleTabChange = (tab) => {
    const params = new URLSearchParams(searchParams);
    if (tab === "details") {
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
  const isNotInvited = instructor.status === "not_invited";
  const isInvited = instructor.status === "invited";
  const needsAccount = !instructor.hasAccount;

  const handleBack = () => {
    router.push("/admin/instructors");
  };

  const handleArchive = async () => {
    if (!confirm(`${isArchived ? "Restore" : "Archive"} ${instructor.full_name}?`)) {
      return;
    }

    setLoading(true);
    const result = await archiveInstructorAction(instructor.id, !isArchived);
    setLoading(false);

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

    setLoading(true);
    const result = await deleteInstructorAction(instructor.id);
    setLoading(false);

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

    setLoading(true);
    const result = await sendPasswordResetAction(instructor.id);
    setLoading(false);

    if (result.error) {
      alert(result.error);
    } else {
      alert(`Password reset email sent to ${result.email}`);
    }
  };

  const handleStartEdit = () => {
    setFullName(instructor.full_name || "");
    setPhone(instructor.phone || "");
    setSelectedDistrictIds(instructor.districts?.map((d) => d.id) || []);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setEditing(false);
  };

  const handleToggleDistrict = (districtId) => {
    setSelectedDistrictIds((prev) =>
      prev.includes(districtId)
        ? prev.filter((id) => id !== districtId)
        : [...prev, districtId]
    );
  };

  const handleSaveEdit = async () => {
    setLoading(true);

    // Update profile info
    const profileResult = await updateInstructorAction(instructor.id, {
      full_name: fullName.trim(),
      phone: phone.trim(),
    });

    if (profileResult.error) {
      alert(profileResult.error);
      setLoading(false);
      return;
    }

    // Update districts
    const districtsResult = await updateInstructorDistrictsAction(
      instructor.id,
      selectedDistrictIds
    );

    setLoading(false);

    if (districtsResult.error) {
      alert(districtsResult.error);
    } else {
      setEditing(false);
      router.refresh();
    }
  };

  const handleSendInvite = async () => {
    setSendingInvite(true);
    const result = await sendInviteEmailAction(instructor.id, inviteEmail);
    setSendingInvite(false);
    if (result.error) {
      showToast({ message: result.error, type: "error" });
    } else {
      showToast({
        message: "Invite sent",
        type: "success",
        action: {
          label: "Copy sign-up link",
          onClick: () => {
            const baseUrl = window.location.origin;
            const registerUrl = `${baseUrl}/instructor-login/register?code=${encodeURIComponent(result.code)}`;
            navigator.clipboard.writeText(registerUrl);
            showToast({ message: "Link copied", type: "info" });
          },
        },
      });
      setEditingEmail(false);
      router.refresh();
    }
  };

  const handleResendInvite = async () => {
    if (!inviteEmail.includes("@")) {
      showToast({ message: "Please enter a valid email", type: "error" });
      return;
    }
    setSendingInvite(true);
    const result = await sendInviteEmailAction(instructor.id, inviteEmail);
    setSendingInvite(false);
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
      setEditingEmail(false);
      router.refresh();
    }
  };

  const handleCopyInviteLink = () => {
    if (inviteDetails?.registerUrl) {
      navigator.clipboard.writeText(inviteDetails.registerUrl);
      showToast({ message: "Link copied", type: "info" });
    }
  };

  const handleCancelInvite = async () => {
    setLoading(true);
    const result = await cancelInviteAction(instructor.id);
    setLoading(false);
    setConfirmingCancel(false);
    if (result.error) {
      showToast({ message: result.error, type: "error" });
    } else {
      showToast({ message: "Invite canceled", type: "success" });
      router.refresh();
    }
  };

  const isInviteExpired = inviteDetails?.expires_at && new Date(inviteDetails.expires_at) < new Date();

  const handleStartEditPay = () => {
    setPayRateInput(payRate?.toString() || "");
    setEditingPay(true);
  };

  const handleCancelEditPay = () => {
    setEditingPay(false);
  };

  const handleSavePay = async () => {
    setSavingPay(true);
    const result = await updatePayRateAction(instructor.id, payRateInput);
    setSavingPay(false);
    if (result.error) {
      alert(result.error);
    } else {
      setPayRate(parseFloat(payRateInput));
      setEditingPay(false);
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

      {/* Header Card */}
      <div className={styles.headerCard}>
        <div className={styles.headerMain}>
          {instructor.headshotUrl ? (
            <Image
              src={instructor.headshotUrl}
              alt=""
              width={80}
              height={80}
              className={styles.avatar}
            />
          ) : (
            <div
              className={styles.avatarPlaceholder}
              style={{ background: getAvatarColor(instructor.full_name) }}
            >
              {getInitials(instructor.full_name)}
            </div>
          )}
          <div className={styles.headerInfo}>
            <div className={styles.nameRow}>
              <h1 className={styles.name}>{instructor.full_name}</h1>
              <span className={`${styles.statusBadge} ${styles[instructor.status === "not_invited" ? "invited" : instructor.status]}`}>
                {statusText}
              </span>
              {instructor.role === "admin" && (
                <span className={styles.adminBadge}>Admin</span>
              )}
            </div>
            <div className={styles.joinedText}>
              Joined {formatDate(instructor.created_at)}
            </div>
          </div>
        </div>

        {/* Contact Tiles */}
        <div className={styles.contactTiles}>
          <a
            href={instructor.email ? `mailto:${instructor.email}` : undefined}
            className={`${styles.contactTile} ${!instructor.email ? styles.contactTileEmpty : ""}`}
            onClick={(e) => !instructor.email && e.preventDefault()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M3 7l9 6 9-6" />
            </svg>
            <span>{instructor.email || "No email"}</span>
          </a>
          <a
            href={instructor.phone ? `tel:${instructor.phone}` : undefined}
            className={`${styles.contactTile} ${!instructor.phone ? styles.contactTileEmpty : ""}`}
            onClick={(e) => !instructor.phone && e.preventDefault()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.79 19.79 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
            </svg>
            <span>{formatPhone(instructor.phone)}</span>
          </a>
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabRow}>
        <button
          type="button"
          className={`${styles.tab} ${currentTab === "details" ? styles.tabActive : ""}`}
          onClick={() => handleTabChange("details")}
        >
          Details
        </button>
        <button
          type="button"
          className={`${styles.tab} ${currentTab === "schedule" ? styles.tabActive : ""}`}
          onClick={() => handleTabChange("schedule")}
        >
          Schedule
        </button>
        <button
          type="button"
          className={`${styles.tab} ${currentTab === "attendance" ? styles.tabActive : ""}`}
          onClick={() => handleTabChange("attendance")}
        >
          Attendance &amp; time off
        </button>
        <button
          type="button"
          className={`${styles.tab} ${currentTab === "notes" ? styles.tabActive : ""}`}
          onClick={() => handleTabChange("notes")}
        >
          Notes &amp; history
        </button>
        {sessionReviews.length > 0 && (
          <button
            type="button"
            className={`${styles.tab} ${currentTab === "reviews" ? styles.tabActive : ""}`}
            onClick={() => handleTabChange("reviews")}
          >
            Reviews ({sessionReviews.length})
          </button>
        )}
        <a
          href="#availability"
          className={styles.availabilityJumpLink}
        >
          Availability
        </a>
        <div className={styles.lockPill}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          Admins only. {instructor.full_name.split(" ")[0]} never sees this tab.
        </div>
      </div>

      {/* Details Tab */}
      {currentTab === "details" && (
        <div className={styles.detailsTab}>
          <div className={styles.detailsGrid}>
            {/* Contact Section */}
            <div className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <h3>Contact</h3>
                {!editing && (
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={handleStartEdit}
                  >
                    Edit
                  </button>
                )}
              </div>
              <div className={styles.detailRow}>
                <span>Name</span>
                {editing ? (
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={styles.inlineInput}
                    placeholder="Full name"
                  />
                ) : (
                  <span>{instructor.full_name}</span>
                )}
              </div>
              <div className={styles.detailRow}>
                <span>Email</span>
                <span>{instructor.email || "—"}</span>
              </div>
              <div className={styles.detailRow}>
                <span>Phone</span>
                {editing ? (
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={styles.inlineInput}
                    placeholder="(555) 123-4567"
                  />
                ) : (
                  <span>{formatPhone(instructor.phone)}</span>
                )}
              </div>
            </div>

            {/* Programs Section */}
            <div className={styles.sectionCard}>
              <h3>Programs</h3>
              {instructor.sessionsByProgram && PROGRAMS.some(p => instructor.sessionsByProgram[p.key] > 0) ? (
                <div className={styles.chipList}>
                  {/* Show Wellness for wellness category */}
                  {!isSportsProgram("wellness") && instructor.sessionsByProgram.wellness > 0 && (
                    <span className={styles.chip}>Wellness</span>
                  )}
                  {/* Show Sports if any sports program has sessions */}
                  {PROGRAMS.filter(p => isSportsProgram(p.key)).some(p => instructor.sessionsByProgram[p.key] > 0) && (
                    <span className={styles.chip}>Sports</span>
                  )}
                </div>
              ) : (
                <p className={styles.emptyNote}>No programs assigned</p>
              )}
            </div>

            {/* Districts Section */}
            <div className={styles.sectionCard}>
              <h3>Districts</h3>
              {editing ? (
                <div className={styles.districtGrid}>
                  {districts.map((d) => (
                    <label key={d.id} className={styles.districtCheckbox}>
                      <input
                        type="checkbox"
                        checked={selectedDistrictIds.includes(d.id)}
                        onChange={() => handleToggleDistrict(d.id)}
                      />
                      <span
                        className={styles.districtDot}
                        style={{ background: d.color }}
                      />
                      <span>{d.name}</span>
                    </label>
                  ))}
                  {districts.length === 0 && (
                    <p className={styles.emptyNote}>No districts available</p>
                  )}
                </div>
              ) : instructor.districts?.length > 0 ? (
                <div className={styles.chipList}>
                  {instructor.districts.map((d) => (
                    <span key={d.id} className={styles.chip}>{d.name}</span>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyNote}>No districts assigned</p>
              )}
            </div>

            {/* Pay Section */}
            <div className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <h3>Pay</h3>
                {!editingPay && (
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={handleStartEditPay}
                  >
                    Edit
                  </button>
                )}
              </div>
              <div className={styles.detailRow}>
                <span>Rate per class</span>
                {editingPay ? (
                  <div className={styles.payInputRow}>
                    <span className={styles.payDollar}>$</span>
                    <input
                      type="number"
                      value={payRateInput}
                      onChange={(e) => setPayRateInput(e.target.value)}
                      className={styles.payInput}
                      placeholder="0.00"
                      min="0"
                      step="0.01"
                    />
                  </div>
                ) : (
                  <span>{payRate != null ? `$${Number(payRate).toFixed(2)}` : "—"}</span>
                )}
              </div>
              {editingPay && (
                <div className={styles.payActions}>
                  <button
                    type="button"
                    className={styles.payCancelBtn}
                    onClick={handleCancelEditPay}
                    disabled={savingPay}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.paySaveBtn}
                    onClick={handleSavePay}
                    disabled={savingPay}
                  >
                    {savingPay ? "Saving..." : "Save"}
                  </button>
                </div>
              )}
            </div>

            {/* Availability Section */}
            <div id="availability" className={styles.sectionCard}>
              <div className={styles.sectionHeader}>
                <h3>Availability</h3>
                {hasAvailabilityData(availability) && !editingAvailability && (
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={() => setEditingAvailability(true)}
                  >
                    Edit
                  </button>
                )}
              </div>

              {/* Legend */}
              <div className={styles.availLegend}>
                <div className={styles.availLegendItem}>
                  <div className={`${styles.availLegendDot} ${styles.availLegendDotAvailable}`} />
                  <span>Can teach</span>
                </div>
                <div className={styles.availLegendItem}>
                  <div className={`${styles.availLegendDot} ${styles.availLegendDotUnavailable}`} />
                  <span>Not available</span>
                </div>
              </div>

              {editingAvailability ? (
                <>
                  {/* Edit Mode - Hours you CAN teach format */}
                  <div className={styles.unavailabilityGrid}>
                    {WEEKDAYS.map((day) => {
                      const dayHours = availHours[day];
                      const isOn = dayHours && dayHours.length > 0;

                      return (
                        <div key={day} className={styles.unavailDayCard}>
                          <div className={styles.unavailDayHeader}>
                            <span className={styles.unavailDayName}>{toDayFull(day)}</span>
                            <span className={`${styles.unavailStatusPill} ${isOn ? styles.statusAvailable : styles.statusUnavailable}`}>
                              {isOn ? "On" : "Off"}
                            </span>
                          </div>

                          {/* Show existing available hours */}
                          {isOn && dayHours.map((range, i) => (
                            <div key={i} className={styles.unavailBlock}>
                              <span>
                                {formatRange(range)}
                              </span>
                              <button
                                type="button"
                                className={styles.unavailRemoveBtn}
                                onClick={() => setAvailHours((prev) => {
                                  const existing = prev[day];
                                  if (Array.isArray(existing)) {
                                    const newRanges = existing.filter((_, idx) => idx !== i);
                                    if (newRanges.length === 0) {
                                      const { [day]: _, ...rest } = prev;
                                      return rest;
                                    }
                                    return { ...prev, [day]: newRanges };
                                  }
                                  return prev;
                                })}
                              >
                                &times;
                              </button>
                            </div>
                          ))}

                          {/* Quick add buttons */}
                          <div className={styles.unavailQuickButtons}>
                            {!isOn && (
                              <button
                                type="button"
                                className={styles.unavailQuickBtn}
                                onClick={() => setAvailHours((prev) => ({
                                  ...prev,
                                  [day]: [{ start: DAY_START_TIME, end: DAY_END_TIME }]
                                }))}
                              >
                                All day
                              </button>
                            )}
                            <button
                              type="button"
                              className={styles.unavailQuickBtn}
                              onClick={() => setAvailHours((prev) => {
                                const existing = prev[day];
                                const newRange = { start: QUICK_PICKS.mornings.start, end: QUICK_PICKS.mornings.end };
                                const existingRanges = Array.isArray(existing) ? existing : [];
                                return { ...prev, [day]: [...existingRanges, newRange] };
                              })}
                            >
                              + Mornings
                            </button>
                            <button
                              type="button"
                              className={styles.unavailQuickBtn}
                              onClick={() => setAvailHours((prev) => {
                                const existing = prev[day];
                                const newRange = { start: QUICK_PICKS.after_school.start, end: QUICK_PICKS.after_school.end };
                                const existingRanges = Array.isArray(existing) ? existing : [];
                                return { ...prev, [day]: [...existingRanges, newRange] };
                              })}
                            >
                              + After school
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className={styles.availEditFields}>
                    <label className={styles.availEditLabel}>
                      Max classes per week
                      <input
                        type="number"
                        className={styles.availEditInput}
                        min="0"
                        max="20"
                        value={availMaxClasses}
                        onChange={(e) => setAvailMaxClasses(e.target.value)}
                      />
                    </label>
                    <label className={styles.availEditLabel}>
                      Note
                      <textarea
                        className={styles.availEditTextarea}
                        maxLength={300}
                        rows={2}
                        value={availNote}
                        onChange={(e) => setAvailNote(e.target.value)}
                        placeholder="Any scheduling notes..."
                      />
                    </label>
                  </div>
                  <div className={styles.availEditActions}>
                    <button
                      type="button"
                      className={styles.payCancelBtn}
                      onClick={() => {
                        setEditingAvailability(false);
                        setAvailHours(getInitialHours());
                        setAvailMaxClasses(availability?.max_classes_per_week ?? "");
                        setAvailNote(availability?.note || "");
                      }}
                      disabled={savingAvailability}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={styles.paySaveBtn}
                      onClick={async () => {
                        setSavingAvailability(true);
                        const result = await adminUpdateAvailabilityAction(
                          instructor.id,
                          availHours,
                          availMaxClasses === "" ? null : Number(availMaxClasses),
                          availNote || null
                        );
                        setSavingAvailability(false);
                        if (result.error) {
                          alert(result.error);
                        } else {
                          setEditingAvailability(false);
                          router.refresh();
                        }
                      }}
                      disabled={savingAvailability}
                    >
                      {savingAvailability ? "Saving..." : "Save"}
                    </button>
                  </div>
                </>
              ) : hasAvailabilityData(availability) ? (
                <>
                  {/* Display Mode - Hours you CAN teach format */}
                  <div className={styles.unavailabilityGrid}>
                    {WEEKDAYS.map((day) => {
                      // Use hours format if available, otherwise use legacy formats
                      const dayHours = availability.hours?.[day];
                      const dayBlocks = availability.blocks?.[day] || [];
                      const hasHoursFormat = availability.hours && Object.keys(availability.hours).length > 0;

                      const isOn = hasHoursFormat
                        ? dayHours && dayHours.length > 0
                        : dayBlocks.length > 0;

                      return (
                        <div key={day} className={styles.unavailDayCard}>
                          <div className={styles.unavailDayHeader}>
                            <span className={styles.unavailDayName}>{toDayFull(day)}</span>
                            <span className={`${styles.unavailStatusPill} ${isOn ? styles.statusAvailable : styles.statusUnavailable}`}>
                              {isOn ? "On" : "Off"}
                            </span>
                          </div>

                          {hasHoursFormat ? (
                            <>
                              {dayHours && dayHours.length > 0 ? (
                                dayHours.map((range, i) => (
                                  <div key={i} className={styles.unavailAvailableLabel}>
                                    {formatRange(range)}
                                  </div>
                                ))
                              ) : (
                                <div className={styles.unavailBlockDisplay}>Not available</div>
                              )}
                            </>
                          ) : (
                            <>
                              {dayBlocks.length > 0 ? (
                                <div className={styles.unavailAvailableLabel}>
                                  Available: {dayBlocks.map((b) => TIME_BLOCKS[b]?.label || b).join(", ")}
                                </div>
                              ) : (
                                <div className={styles.unavailBlockDisplay}>Not available</div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Load */}
                  <div className={styles.availLoadRow}>
                    <span>Classes per week:</span>
                    <span className={styles.availLoadValue}>
                      {currentClasses.length}
                      {availability.max_classes_per_week != null && ` of ${availability.max_classes_per_week}`}
                    </span>
                  </div>

                  {/* Note */}
                  {availability.note && (
                    <div className={styles.availNoteDisplay}>
                      <span className={styles.availNoteLabel}>Note:</span>
                      <span>{availability.note}</span>
                    </div>
                  )}

                  {/* Current Classes */}
                  {currentClasses.length > 0 && (
                    <div className={styles.availCurrentClasses}>
                      <h4>Current classes</h4>
                      {currentClasses.map((cls, idx) => {
                        // Format time based on assigned days
                        let timeDisplay;
                        if (cls.weekday && cls.dayTimes?.[cls.weekday]) {
                          // Single assigned day with per-day time
                          const dt = cls.dayTimes[cls.weekday];
                          timeDisplay = dt.end_time ? `${dt.time}-${dt.end_time}` : dt.time;
                        } else if (cls.dayTimes && cls.days?.length > 1) {
                          // Multiple days with varying times - show only assigned days
                          timeDisplay = cls.days
                            .filter(d => cls.dayTimes[d])
                            .map(d => {
                              const dt = cls.dayTimes[d];
                              return dt.end_time ? `${d}: ${dt.time}-${dt.end_time}` : `${d}: ${dt.time}`;
                            })
                            .join(", ");
                        } else {
                          // Single time for all days
                          timeDisplay = cls.endTime ? `${cls.time}-${cls.endTime}` : cls.time;
                        }
                        return (
                          <div key={idx} className={styles.availClassRow}>
                            <span className={styles.availClassSchool}>{cls.schoolName}</span>
                            <span className={styles.availClassDays}>{cls.days?.join(", ")}</span>
                            <span className={styles.availClassTime}>{timeDisplay}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* History */}
                  {availabilityHistory.length > 0 && (
                    <div className={styles.availHistory}>
                      <h4>Recent changes</h4>
                      {(showAllHistory ? availabilityHistory : availabilityHistory.slice(0, 5)).map((entry) => {
                        const date = new Date(entry.changed_at);
                        const dateStr = `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getMonth()]} ${date.getDate()}`;
                        const changes = [];

                        // Check all formats for history
                        const beforeHours = entry.before?.hours || {};
                        const afterHours = entry.after?.hours || {};
                        const beforeBlocks = entry.before?.blocks || {};
                        const afterBlocks = entry.after?.blocks || {};

                        for (const day of WEEKDAYS) {
                          // Hours format changes
                          if (JSON.stringify(beforeHours[day]) !== JSON.stringify(afterHours[day])) {
                            const before = beforeHours[day];
                            const after = afterHours[day];
                            if ((!before || before.length === 0) && after && after.length > 0) {
                              changes.push(`${day} turned on`);
                            } else if (before && before.length > 0 && (!after || after.length === 0)) {
                              changes.push(`${day} turned off`);
                            } else if (after && after.length > 0) {
                              changes.push(`${day} hours changed`);
                            }
                          }

                          // Legacy format changes
                          const beforeDay = beforeBlocks[day] || [];
                          const afterDay = afterBlocks[day] || [];
                          const added = afterDay.filter((b) => !beforeDay.includes(b));
                          const removed = beforeDay.filter((b) => !afterDay.includes(b));
                          if (added.length > 0) {
                            changes.push(`${day} ${added.map((b) => TIME_BLOCKS[b]?.label || b).join(", ")} added`);
                          }
                          if (removed.length > 0) {
                            changes.push(`${day} ${removed.map((b) => TIME_BLOCKS[b]?.label || b).join(", ")} removed`);
                          }
                        }

                        // Compare max classes
                        if (entry.before?.max_classes_per_week !== entry.after?.max_classes_per_week) {
                          if (entry.before?.max_classes_per_week != null && entry.after?.max_classes_per_week != null) {
                            changes.push(`max ${entry.before.max_classes_per_week} -> ${entry.after.max_classes_per_week}`);
                          } else if (entry.after?.max_classes_per_week != null) {
                            changes.push(`max set to ${entry.after.max_classes_per_week}`);
                          }
                        }

                        const changeText = changes.length > 0 ? changes.join(", ") : "Updated";
                        const byAdmin = entry.changed_by ? ` by ${entry.changedByProfile?.full_name || "admin"}` : "";

                        return (
                          <div key={entry.id} className={styles.availHistoryRow}>
                            <span className={styles.availHistoryDate}>{dateStr}</span>
                            <span className={styles.availHistoryText}>{changeText}{byAdmin}</span>
                          </div>
                        );
                      })}
                      {availabilityHistory.length > 5 && !showAllHistory && (
                        <button
                          type="button"
                          className={styles.availShowAllBtn}
                          onClick={() => setShowAllHistory(true)}
                        >
                          Show all
                        </button>
                      )}
                    </div>
                  )}

                  {/* Updated timestamp */}
                  <p className={`${styles.availabilityUpdated} ${isStale(availability.updated_at) ? styles.stale : ""}`}>
                    Last updated: {availability.updated_at
                      ? formatDate(availability.updated_at)
                      : "-"}
                    {isStale(availability.updated_at) && " (stale)"}
                  </p>

                  {/* Remind button when stale */}
                  {isStale(availability.updated_at) && (
                    <button
                      type="button"
                      className={styles.remindBtn}
                      onClick={async () => {
                        setSendingReminder(true);
                        const result = await sendAvailabilityReminderAction(instructor.id);
                        setSendingReminder(false);
                        if (result.error) {
                          alert(result.error);
                        } else {
                          alert("Reminder sent!");
                        }
                      }}
                      disabled={sendingReminder}
                    >
                      {sendingReminder ? "Sending..." : "Send reminder"}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className={styles.emptyNote}>No availability set yet.</p>
                  <div className={styles.availEmptyActions}>
                    <button
                      type="button"
                      className={styles.remindBtn}
                      onClick={async () => {
                        setSendingReminder(true);
                        const result = await sendAvailabilityReminderAction(instructor.id);
                        setSendingReminder(false);
                        if (result.error) {
                          alert(result.error);
                        } else {
                          alert("Reminder sent!");
                        }
                      }}
                      disabled={sendingReminder}
                    >
                      {sendingReminder ? "Sending..." : "Remind"}
                    </button>
                    <button
                      type="button"
                      className={styles.addForThemBtn}
                      onClick={() => setEditingAvailability(true)}
                    >
                      Add for them
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Save/Cancel Actions */}
          {editing && (
            <div className={styles.editActions}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={handleCancelEdit}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.saveBtn}
                onClick={handleSaveEdit}
                disabled={loading}
              >
                {loading ? "Saving..." : "Save Changes"}
              </button>
            </div>
          )}

          {/* Invite Section */}
          {needsAccount && (
            <div className={styles.sectionCard} id="invite">
              <h3>Invite</h3>
              {isNotInvited && !isInviteExpired ? (
                <div className={styles.inviteBox}>
                  <p className={styles.inviteText}>
                    Send an invite email so they can create an account.
                  </p>
                  <div className={styles.inviteForm}>
                    <input
                      type="email"
                      className={styles.inviteInput}
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="instructor@email.com"
                    />
                    <button
                      type="button"
                      className={styles.inviteBtn}
                      disabled={sendingInvite || !inviteEmail.includes("@")}
                      onClick={handleSendInvite}
                    >
                      {sendingInvite ? "Sending..." : "Send invite"}
                    </button>
                  </div>
                </div>
              ) : isInvited && inviteDetails && !isInviteExpired ? (
                <div className={styles.inviteBox}>
                  <div className={styles.inviteInfo}>
                    <div className={styles.inviteRow}>
                      <span className={styles.inviteLabel}>Sent to</span>
                      {editingEmail ? (
                        <input
                          type="email"
                          className={styles.inviteEmailEdit}
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          autoFocus
                        />
                      ) : (
                        <span className={styles.inviteValue}>{inviteDetails.sent_to}</span>
                      )}
                    </div>
                    <div className={styles.inviteRow}>
                      <span className={styles.inviteLabel}>Sent</span>
                      <span className={styles.inviteValue}>{formatDate(inviteDetails.sent_at)}</span>
                    </div>
                    <div className={styles.inviteRow}>
                      <span className={styles.inviteLabel}>Expires</span>
                      <span className={styles.inviteValue}>{formatDate(inviteDetails.expires_at)}</span>
                    </div>
                    <div className={styles.inviteRow}>
                      <span className={styles.inviteLabel}>Code</span>
                      <span className={styles.inviteCode}>{inviteDetails.code}</span>
                    </div>
                  </div>
                  <div className={styles.inviteActions}>
                    {editingEmail ? (
                      <>
                        <button
                          type="button"
                          className={styles.cancelEditBtn}
                          onClick={() => {
                            setEditingEmail(false);
                            setInviteEmail(inviteDetails.sent_to || "");
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className={styles.inviteBtn}
                          onClick={handleResendInvite}
                          disabled={sendingInvite || !inviteEmail.includes("@")}
                        >
                          {sendingInvite ? "Sending..." : "Send to new email"}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.resendBtn}
                          disabled={sendingInvite}
                          onClick={handleResendInvite}
                        >
                          Resend
                        </button>
                        <button
                          type="button"
                          className={styles.copyLinkBtn}
                          onClick={handleCopyInviteLink}
                        >
                          Copy sign-up link
                        </button>
                        <button
                          type="button"
                          className={styles.changeEmailBtn}
                          onClick={() => setEditingEmail(true)}
                        >
                          Change email
                        </button>
                        <button
                          type="button"
                          className={styles.cancelInviteBtn}
                          onClick={() => setConfirmingCancel(true)}
                        >
                          Cancel invite
                        </button>
                      </>
                    )}
                  </div>
                  {confirmingCancel && (
                    <div className={styles.confirmCancel}>
                      <p>Cancel this invite? They won&apos;t be able to sign up with this code.</p>
                      <div className={styles.confirmActions}>
                        <button
                          type="button"
                          className={styles.keepBtn}
                          onClick={() => setConfirmingCancel(false)}
                        >
                          Keep invite
                        </button>
                        <button
                          type="button"
                          className={styles.confirmCancelBtn}
                          onClick={handleCancelInvite}
                          disabled={loading}
                        >
                          {loading ? "Canceling..." : "Cancel invite"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : isInviteExpired ? (
                <div className={styles.inviteBox}>
                  <div className={styles.inviteExpired}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 6v6l4 2" />
                    </svg>
                    <span>Invite expired on {formatDate(inviteDetails?.expires_at)}</span>
                  </div>
                  <div className={styles.inviteForm}>
                    <input
                      type="email"
                      className={styles.inviteInput}
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder={inviteDetails?.sent_to || "instructor@email.com"}
                    />
                    <button
                      type="button"
                      className={styles.inviteBtn}
                      disabled={sendingInvite || !inviteEmail.includes("@")}
                      onClick={handleSendInvite}
                    >
                      {sendingInvite ? "Sending..." : "Send a new invite"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Account Actions */}
          <div className={styles.sectionCard}>
            <h3>Account Actions</h3>
            <div className={styles.actionRow}>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.reset}`}
                onClick={handleResetPassword}
                disabled={loading || !instructor.hasAccount}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
                Send Password Reset
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.archive}`}
                onClick={handleArchive}
                disabled={loading}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="3" y="4" width="18" height="4" rx="1" />
                  <path d="M4 8v10a2 2 0 002 2h12a2 2 0 002-2V8M10 12h4" />
                </svg>
                {isArchived ? "Restore Instructor" : "Archive Instructor"}
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.delete}`}
                onClick={handleDelete}
                disabled={loading || !canDelete}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z" />
                </svg>
                Delete Instructor
              </button>
            </div>
            {!canDelete && (
              <p className={styles.deleteNote}>
                Delete is disabled because this instructor has {instructor.totalSessions}{" "}
                session(s) of history. Use Archive instead to preserve their records.
              </p>
            )}
          </div>

          {/* Calendar sync status (muted line) */}
          <p className={styles.calendarSyncNote}>
            Calendar sync: {calendarSyncStatus?.enabled
              ? `on${calendarSyncStatus.calendar_app ? ` (${CALENDAR_APPS[calendarSyncStatus.calendar_app] || calendarSyncStatus.calendar_app})` : ""}`
              : "off"}
          </p>
        </div>
      )}

      {/* Schedule Tab */}
      {currentTab === "schedule" && (
        <div className={styles.sectionCard}>
          <h3>Upcoming Sessions</h3>
          {instructor.upcomingSessions?.length > 0 ? (
            instructor.upcomingSessions.map((session, idx) => (
              <div key={idx} className={styles.sessionRow}>
                <span
                  className={styles.sessionDot}
                  style={{ background: programColor(session.program) }}
                />
                <span className={styles.sessionText}>
                  {session.schoolName}
                  <div className={styles.sessionSub}>
                    {formatSessionDate(session.date)} &middot; {session.time}
                  </div>
                </span>
              </div>
            ))
          ) : (
            <div className={styles.emptyNote}>No upcoming sessions scheduled</div>
          )}
        </div>
      )}

      {/* Attendance & Time Off Tab */}
      {currentTab === "attendance" && attendanceData && (
        <AttendanceTab
          instructor={instructor}
          attendanceData={attendanceData}
          onRefresh={handleRefreshNotes}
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
    </div>
  );
}
