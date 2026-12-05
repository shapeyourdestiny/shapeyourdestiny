"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import styles from "./InvitesView.module.css";
import { useToast } from "../components/Toast";
import { sendInviteEmailAction, cancelInviteAction } from "@/lib/instructors/actions";

export default function InvitesView({ invites, counts }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [actionLoading, setActionLoading] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(null);

  // Filter invites
  const filteredInvites = useMemo(() => {
    return invites.filter((invite) => {
      // Status filter
      if (filter !== "all" && invite.status !== filter) return false;

      // Search filter
      if (search) {
        const q = search.toLowerCase();
        const matchName = invite.profileName?.toLowerCase().includes(q);
        const matchEmail = invite.sentTo?.toLowerCase().includes(q);
        const matchCode = invite.code?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchCode) return false;
      }

      return true;
    });
  }, [invites, filter, search]);

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const formatRelative = (dateStr) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = date - now;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return formatDate(dateStr);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays < 7) return `In ${diffDays} days`;
    return formatDate(dateStr);
  };

  const handleCopyLink = async (registerUrl) => {
    try {
      await navigator.clipboard.writeText(registerUrl);
      showToast({ message: "Link copied", type: "info" });
    } catch {
      showToast({ message: "Failed to copy", type: "error" });
    }
  };

  const handleResend = async (invite) => {
    if (!invite.profileId || !invite.sentTo) {
      showToast({ message: "Cannot resend - no email on file", type: "error" });
      return;
    }

    setActionLoading(invite.id);
    try {
      const result = await sendInviteEmailAction(invite.profileId, invite.sentTo);
      if (result.error) {
        showToast({ message: result.error, type: "error" });
      } else {
        showToast({ message: "Invite resent", type: "success" });
        router.refresh();
      }
    } catch {
      showToast({ message: "Failed to resend", type: "error" });
    }
    setActionLoading(null);
  };

  const handleCancel = async (invite) => {
    if (!invite.profileId) {
      showToast({ message: "Cannot cancel - no linked profile", type: "error" });
      return;
    }

    setActionLoading(invite.id);
    try {
      const result = await cancelInviteAction(invite.profileId);
      if (result.error) {
        showToast({ message: result.error, type: "error" });
      } else {
        showToast({ message: "Invite canceled", type: "success" });
        setConfirmCancel(null);
        router.refresh();
      }
    } catch {
      showToast({ message: "Failed to cancel", type: "error" });
    }
    setActionLoading(null);
  };

  const handleRowClick = (invite) => {
    if (invite.profileId) {
      router.push(`/admin/instructors/${invite.profileId}`);
    }
  };

  return (
    <div className={styles.container}>
      {/* Summary Tiles */}
      <div className={styles.summaryTiles}>
        <div className={styles.tile}>
          <span className={`${styles.tileNumber} num`}>{counts.waiting}</span>
          <span className={styles.tileLabel}>Waiting</span>
        </div>
        <div className={styles.tile}>
          <span className={`${styles.tileNumber} ${styles.tileExpired} num`}>{counts.expired}</span>
          <span className={styles.tileLabel}>Expired</span>
        </div>
        <div className={styles.tile}>
          <span className={`${styles.tileNumber} ${styles.tileSignedUp} num`}>{counts.signedUp}</span>
          <span className={styles.tileLabel}>Signed up</span>
        </div>
        <div className={styles.tile}>
          <span className={`${styles.tileNumber} ${styles.tileCanceled} num`}>{counts.canceled}</span>
          <span className={styles.tileLabel}>Canceled</span>
        </div>
      </div>

      {/* Controls */}
      <div className={styles.controls}>
        <div className={styles.searchWrap}>
          <svg className={styles.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search name, email, or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className={styles.filterPills}>
          {[
            { key: "all", label: "All", count: invites.length },
            { key: "waiting", label: "Waiting", count: counts.waiting },
            { key: "expired", label: "Expired", count: counts.expired },
            { key: "signed_up", label: "Signed up", count: counts.signedUp },
            { key: "canceled", label: "Canceled", count: counts.canceled },
          ].map((f) => (
            <button
              key={f.key}
              className={`${styles.filterPill} ${filter === f.key ? styles.filterPillActive : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              <span className={`${styles.pillCount} num`}>{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Person</th>
              <th>Sent to / Code</th>
              <th>Role</th>
              <th>Sent</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredInvites.length === 0 ? (
              <tr>
                <td colSpan={6} className={styles.emptyRow}>
                  No invites found
                </td>
              </tr>
            ) : (
              filteredInvites.map((invite) => (
                <tr
                  key={invite.id}
                  className={`${styles.row} ${invite.profileId ? styles.rowClickable : ""}`}
                  onClick={() => handleRowClick(invite)}
                >
                  <td className={styles.personCell}>
                    {invite.headshotUrl ? (
                      <Image src={invite.headshotUrl} alt="" width={36} height={36} className={styles.avatar} />
                    ) : (
                      <div className={styles.avatarPlaceholder}>
                        {invite.profileName?.charAt(0) || invite.sentTo?.charAt(0) || "?"}
                      </div>
                    )}
                    <span className={styles.personName}>
                      {invite.profileName || "No profile"}
                    </span>
                  </td>
                  <td className={styles.codeCell}>
                    <span className={styles.email}>{invite.sentTo || "—"}</span>
                    <span className={styles.code}>{invite.code}</span>
                  </td>
                  <td>
                    <span className={`${styles.roleBadge} ${invite.profileRole === "admin" ? styles.roleAdmin : ""}`}>
                      {invite.profileRole}
                    </span>
                  </td>
                  <td className={styles.dateCell}>
                    {formatDate(invite.sentAt)}
                  </td>
                  <td className={styles.statusCell}>
                    <StatusBadge
                      status={invite.status}
                      detail={invite.statusDetail}
                      formatDate={formatDate}
                      formatRelative={formatRelative}
                    />
                  </td>
                  <td className={styles.actionsCell} onClick={(e) => e.stopPropagation()}>
                    {invite.status === "waiting" && (
                      <>
                        <button
                          className={styles.actionBtn}
                          onClick={() => handleCopyLink(invite.registerUrl)}
                          title="Copy sign-up link"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="9" y="9" width="13" height="13" rx="2" />
                            <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                          </svg>
                        </button>
                        <button
                          className={styles.actionBtn}
                          onClick={() => handleResend(invite)}
                          disabled={actionLoading === invite.id}
                          title="Resend invite"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                          </svg>
                        </button>
                        <button
                          className={`${styles.actionBtn} ${styles.actionDanger}`}
                          onClick={() => setConfirmCancel(invite)}
                          title="Cancel invite"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <path d="M15 9l-6 6M9 9l6 6" />
                          </svg>
                        </button>
                      </>
                    )}
                    {invite.status === "expired" && invite.profileId && (
                      <button
                        className={styles.actionBtn}
                        onClick={() => handleResend(invite)}
                        disabled={actionLoading === invite.id}
                        title="Resend invite"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                        </svg>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Cancel Confirmation */}
      {confirmCancel && (
        <>
          <div className={styles.scrim} onClick={() => setConfirmCancel(null)} />
          <div className={styles.confirmModal}>
            <h3>Cancel this invite?</h3>
            <p>
              This will prevent <strong>{confirmCancel.profileName || confirmCancel.sentTo}</strong> from using this invite code. You can send a new invite later.
            </p>
            <div className={styles.confirmActions}>
              <button
                className={styles.cancelModalBtn}
                onClick={() => setConfirmCancel(null)}
              >
                Keep invite
              </button>
              <button
                className={styles.confirmDangerBtn}
                onClick={() => handleCancel(confirmCancel)}
                disabled={actionLoading === confirmCancel.id}
              >
                {actionLoading === confirmCancel.id ? "Canceling..." : "Cancel invite"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge({ status, detail, formatDate, formatRelative }) {
  if (status === "signed_up") {
    return (
      <div className={styles.statusWrap}>
        <span className={`${styles.statusBadge} ${styles.statusSignedUp}`}>Signed up</span>
        {detail && <span className={styles.statusSub}>{formatDate(detail)}</span>}
      </div>
    );
  }

  if (status === "canceled") {
    return (
      <div className={styles.statusWrap}>
        <span className={`${styles.statusBadge} ${styles.statusCanceled}`}>Canceled</span>
        {detail && (
          <span className={styles.statusSub}>
            by {detail.by}, {formatDate(detail.at)}
          </span>
        )}
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div className={styles.statusWrap}>
        <span className={`${styles.statusBadge} ${styles.statusExpired}`}>Expired</span>
        {detail && <span className={styles.statusSub}>{formatDate(detail)}</span>}
      </div>
    );
  }

  // Waiting
  return (
    <div className={styles.statusWrap}>
      <span className={`${styles.statusBadge} ${styles.statusWaiting}`}>Waiting</span>
      {detail && <span className={styles.statusSub}>Expires {formatRelative(detail)}</span>}
    </div>
  );
}
