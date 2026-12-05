"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import styles from "./AddPersonPanel.module.css";
import BottomSheet from "../components/BottomSheet";
import { useToast } from "../components/Toast";
import { createUnlinkedInstructorAction } from "@/lib/instructors/actions";

export default function AddPersonPanel({ open, onClose }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [role, setRole] = useState("instructor");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [title, setTitle] = useState("");
  const [bio, setBio] = useState("");
  const [showOnStaffPage, setShowOnStaffPage] = useState(false);
  const [inviteOption, setInviteOption] = useState("now"); // "now" or "later"
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 900);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Track last open state to reset when panel opens
  const [lastOpen, setLastOpen] = useState(false);
  if (open && !lastOpen) {
    setRole("instructor");
    setFullName("");
    setEmail("");
    setDisplayName("");
    setTitle("");
    setBio("");
    setShowOnStaffPage(false);
    setInviteOption("now");
    setError(null);
    setLastOpen(true);
  } else if (!open && lastOpen) {
    setLastOpen(false);
  }

  // Handle email change to auto-select invite option
  const handleEmailChange = (e) => {
    const newEmail = e.target.value;
    setEmail(newEmail);
    if (newEmail.includes("@") && inviteOption === "later") {
      setInviteOption("now");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const shouldSendInvite = inviteOption === "now" && email.includes("@");

      const result = await createUnlinkedInstructorAction({
        fullName,
        displayName: displayName || null,
        title: title || null,
        bio: bio || null,
        staffSection: role === "admin" ? "leadership" : "instructor",
        showOnStaffPage,
        role,
        email: email || null,
        sendInvite: shouldSendInvite,
      });

      if (result.error) {
        setError(result.error);
        setSaving(false);
        return;
      }

      // Show toast with copy link action if invite was sent
      if (result.registerUrl) {
        showToast({
          message: `${fullName} added and invite sent`,
          type: "success",
          action: {
            label: "Copy sign-up link",
            onClick: () => {
              navigator.clipboard.writeText(result.registerUrl);
              showToast({ message: "Link copied", type: "info" });
            },
          },
        });
      } else {
        showToast({
          message: `${fullName} added`,
          type: "success",
        });
      }

      onClose();
      router.refresh();

      // Navigate to the new profile
      if (result.profileId) {
        router.push(`/admin/instructors/${result.profileId}`);
      }
    } catch {
      setError("Something went wrong");
      setSaving(false);
    }
  };

  const hasEmail = email.includes("@");
  const submitLabel = inviteOption === "now" && hasEmail ? "Add and send invite" : "Add person";

  const content = (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && <div className={styles.error}>{error}</div>}

      {/* Role Toggle */}
      <div className={styles.field}>
        <label className={styles.label}>Role</label>
        <div className={styles.segmentedToggle}>
          <button
            type="button"
            className={`${styles.segment} ${role === "instructor" ? styles.segmentActive : ""}`}
            onClick={() => setRole("instructor")}
          >
            Instructor
          </button>
          <button
            type="button"
            className={`${styles.segment} ${role === "admin" ? styles.segmentActive : ""}`}
            onClick={() => setRole("admin")}
          >
            Admin
          </button>
        </div>
      </div>

      {/* Full Name */}
      <div className={styles.field}>
        <label className={styles.label}>
          Full name <span className={styles.required}>*</span>
        </label>
        <input
          type="text"
          className={styles.input}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="John Smith"
          required
          autoFocus={!isMobile}
        />
      </div>

      {/* Email */}
      <div className={styles.field}>
        <label className={styles.label}>Email</label>
        <input
          type="email"
          className={styles.input}
          value={email}
          onChange={handleEmailChange}
          placeholder="instructor@email.com"
        />
        <p className={styles.hint}>Needed to send an invite</p>
      </div>

      {/* Title */}
      <div className={styles.field}>
        <label className={styles.label}>Title</label>
        <input
          type="text"
          className={styles.input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Lead Instructor"
        />
      </div>

      {/* Display Name */}
      <div className={styles.field}>
        <label className={styles.label}>Display name</label>
        <input
          type="text"
          className={styles.input}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Coach John (optional)"
        />
        <p className={styles.hint}>Shown on staff page instead of full name</p>
      </div>

      {/* Bio */}
      <div className={styles.field}>
        <label className={styles.label}>Short bio</label>
        <textarea
          className={styles.textarea}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="A few words about them..."
          rows={3}
          maxLength={280}
        />
        <div className={styles.hintRow}>
          <span className={styles.hint}>They can edit this after they sign up.</span>
          <span className={styles.charCount}>{bio.length}/280</span>
        </div>
      </div>

      {/* Show on Staff Page */}
      <div className={styles.field}>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showOnStaffPage}
            onChange={(e) => setShowOnStaffPage(e.target.checked)}
          />
          <span className={styles.toggleSwitch} />
          <span>Show on staff page</span>
        </label>
        <p className={styles.hint}>Get their OK before posting them publicly.</p>
      </div>

      {/* Invite Options */}
      <div className={styles.field}>
        <label className={styles.label}>Invite</label>
        <div className={styles.radioGroup}>
          <label className={styles.radio}>
            <input
              type="radio"
              name="invite"
              value="now"
              checked={inviteOption === "now"}
              onChange={() => setInviteOption("now")}
              disabled={!hasEmail}
            />
            <span className={!hasEmail ? styles.radioDisabled : ""}>
              Send invite now
            </span>
          </label>
          <label className={styles.radio}>
            <input
              type="radio"
              name="invite"
              value="later"
              checked={inviteOption === "later"}
              onChange={() => setInviteOption("later")}
            />
            <span>Invite later</span>
          </label>
        </div>
      </div>

      {/* Footer Actions */}
      <div className={styles.footer}>
        <button
          type="button"
          className={styles.cancelBtn}
          onClick={onClose}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className={styles.submitBtn}
          disabled={saving || !fullName.trim()}
        >
          {saving ? "Adding..." : submitLabel}
        </button>
      </div>
    </form>
  );

  // Mobile: render as BottomSheet
  if (isMobile) {
    return (
      <BottomSheet open={open} onClose={onClose} title="Add person">
        {content}
      </BottomSheet>
    );
  }

  // Desktop: render as right-side panel
  if (!open) return null;

  return (
    <>
      <div className={styles.scrim} onClick={onClose} />
      <div className={styles.panel}>
        <div className={styles.header}>
          <h2 className={styles.title}>Add person</h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {content}
      </div>
    </>
  );
}
