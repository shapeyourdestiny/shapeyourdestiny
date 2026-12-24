"use client";

import { useState, useMemo } from "react";
import styles from "./NotesHistory.module.css";
import { archiveNote, restoreNote, deleteNote, completeFollowUp, getFileUrl } from "@/lib/instructor-notes/actions";
import AddNotePopup from "./AddNotePopup";
import { programShort } from "@/lib/programs";

const RATING_LABELS = {
  attitude: "Attitude",
  reliability: "Reliability",
  skills: "Teaching Skills",
  communication: "Communication",
};

function formatDateParts(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return {
    month: months[date.getMonth()],
    day: date.getDate(),
    year: date.getFullYear(),
  };
}

function formatFullDate(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function formatRelativeDate(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

function formatMonthYear(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

export default function NotesHistory({ instructor, notesData, classNotes = [], onRefresh }) {
  const [typeFilter, setTypeFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [popupOpen, setPopupOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [loading, setLoading] = useState(false);

  const { notes, attendance } = notesData;
  const firstName = instructor.full_name?.split(" ")[0] || "this instructor";

  // Get open follow-ups
  const openFollowUps = useMemo(() => {
    return (notes || [])
      .filter((n) => n.follow_up_date && !n.follow_up_done_at && !n.archived_at)
      .sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
  }, [notes]);

  // Combine and filter entries
  const allEntries = useMemo(() => {
    let entries = [];

    // Add notes
    (notes || []).forEach((note) => {
      if (!showArchived && note.archived_at) return;
      entries.push({
        ...note,
        entryType: "note",
        sortDate: note.note_date,
      });
    });

    // Add attendance entries
    (attendance || []).forEach((a) => {
      entries.push({
        id: a.id,
        entryType: "out",
        type: "out",
        sortDate: a.session_date,
        title: `Out - ${a.reason || "Absent"}`,
        school: a.classes?.schools?.name,
        program: a.classes?.program,
        time: a.classes?.time,
        subName: a.subProfile?.full_name,
      });
    });

    // Add class notes (instructor feedback)
    (classNotes || []).forEach((cn) => {
      entries.push({
        id: cn.id,
        entryType: "class_note",
        type: "class_note",
        sortDate: cn.session_date,
        title: `Class feedback`,
        school: cn.classes?.schools?.name,
        program: cn.classes?.program,
        time: cn.classes?.time,
        overall: cn.overall,
        attention: cn.attention,
        behavior: cn.behavior,
        needs_supplies: cn.needs_supplies,
        body: cn.body,
        created_at: cn.created_at,
      });
    });

    // Sort by date descending
    entries.sort((a, b) => b.sortDate.localeCompare(a.sortDate));

    // Apply type filter
    if (typeFilter !== "all") {
      if (typeFilter === "notes") {
        entries = entries.filter((e) => ["communication", "observations", "recognition", "disciplinary", "training"].includes(e.type));
      } else if (typeFilter === "attendance") {
        entries = entries.filter((e) => e.type === "out" || e.type === "attendance");
      } else if (typeFilter === "classes") {
        entries = entries.filter((e) => e.type === "class_note");
      } else if (typeFilter === "activity") {
        entries = entries.filter((e) => e.type === "activity" || e.type === "admin_todo" || e.type === "admin_todo_done");
      } else {
        entries = entries.filter((e) => e.type === typeFilter);
      }
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      entries = entries.filter((e) => {
        const text = `${e.title || ""} ${e.body || ""} ${e.school || ""}`.toLowerCase();
        return text.includes(q);
      });
    }

    return entries;
  }, [notes, attendance, classNotes, showArchived, typeFilter, searchQuery]);

  // Group entries by month
  const entriesByMonth = useMemo(() => {
    const groups = new Map();
    for (const entry of allEntries) {
      const monthKey = formatMonthYear(entry.sortDate);
      if (!groups.has(monthKey)) {
        groups.set(monthKey, []);
      }
      groups.get(monthKey).push(entry);
    }
    return groups;
  }, [allEntries]);

  const handleAddNote = () => {
    setEditingNote(null);
    setPopupOpen(true);
  };

  const handleEditNote = (note) => {
    setEditingNote(note);
    setPopupOpen(true);
  };

  const handleClosePopup = () => {
    setPopupOpen(false);
    setEditingNote(null);
  };

  const handleNoteSaved = () => {
    setPopupOpen(false);
    setEditingNote(null);
    if (onRefresh) onRefresh();
  };

  const handleArchive = async (noteId) => {
    if (!confirm("Archive this note?")) return;
    setLoading(true);
    const result = await archiveNote(noteId);
    setLoading(false);
    if (result.error) {
      alert(result.error);
    } else if (onRefresh) {
      onRefresh();
    }
  };

  const handleRestore = async (noteId) => {
    setLoading(true);
    const result = await restoreNote(noteId);
    setLoading(false);
    if (result.error) {
      alert(result.error);
    } else if (onRefresh) {
      onRefresh();
    }
  };

  const handleDelete = async (noteId) => {
    if (!confirm("Permanently delete this note? This cannot be undone.")) return;
    setLoading(true);
    const result = await deleteNote(noteId);
    setLoading(false);
    if (result.error) {
      alert(result.error);
    } else if (onRefresh) {
      onRefresh();
    }
  };

  const handleMarkDone = async (noteId) => {
    const noteText = prompt("Optional: Add a note about the follow-up completion");
    setLoading(true);
    const result = await completeFollowUp(noteId, noteText);
    setLoading(false);
    if (result.error) {
      alert(result.error);
    } else if (onRefresh) {
      onRefresh();
    }
  };

  const handleFileClick = async (fileId) => {
    const result = await getFileUrl(fileId);
    if (result.error) {
      alert(result.error);
    } else if (result.url) {
      window.open(result.url, "_blank");
    }
  };

  const getTypeLabel = (type) => {
    const labels = {
      note: "Note",
      pay: "Pay",
      availability: "Availability",
      out: "Out",
      attendance: "Out",
      account: "Account",
      review: "Review",
      training: "Training",
      communication: "Note",
      observations: "Note",
      disciplinary: "Disciplinary",
      recognition: "Recognition",
      class_note: "Class Note",
      activity: "Did",
      admin_todo: "To-do",
      admin_todo_done: "Done",
    };
    return labels[type] || type;
  };

  // Check if this is an admin profile (for Activity filter)
  const isAdminProfile = instructor.role === "admin";

  const getTypeClass = (type) => {
    if (["communication", "observations", "recognition"].includes(type)) return "note";
    if (type === "attendance") return "out";
    if (type === "availability") return "availability";
    if (["activity", "admin_todo", "admin_todo_done"].includes(type)) return "activity";
    return type;
  };

  return (
    <div className={styles.container}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.chips}>
          {(isAdminProfile
            ? ["all", "activity", "notes", "pay", "availability", "attendance", "classes"]
            : ["all", "notes", "pay", "availability", "attendance", "classes"]
          ).map((filter) => (
            <button
              key={filter}
              type="button"
              className={`${styles.chip} ${typeFilter === filter ? styles.on : ""}`}
              onClick={() => setTypeFilter(filter)}
            >
              {filter === "all" ? "All" : filter.charAt(0).toUpperCase() + filter.slice(1)}
            </button>
          ))}
        </div>
        <input
          type="text"
          className={styles.search}
          placeholder="Search notes"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <label className={styles.archived}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          <span className={styles.checkbox} />
          Show archived
        </label>
        <button type="button" className={styles.addBtn} onClick={handleAddNote}>
          + Add note
        </button>
      </div>

      {/* Open follow-ups */}
      {openFollowUps.length > 0 && (
        <div className={styles.followUps}>
          <div className={styles.followUpsHeader}>
            <b>Open follow-ups</b>
            <span className={styles.followUpsBadge}>{openFollowUps.length}</span>
          </div>
          {openFollowUps.map((fu) => (
            <div key={fu.id} className={styles.followUpRow}>
              <span className={styles.followUpCheckbox} />
              <div className={styles.followUpContent}>
                <b>{fu.title}</b>
                <span>Due {formatRelativeDate(fu.follow_up_date)} · added by {fu.author?.full_name || "Admin"} on {formatFullDate(fu.note_date).replace(`, ${new Date().getFullYear()}`, "")}</span>
              </div>
              <button
                type="button"
                className={styles.followUpAction}
                onClick={() => handleMarkDone(fu.id)}
                disabled={loading}
              >
                Mark done
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Timeline by month */}
      {allEntries.length === 0 ? (
        <div className={styles.empty}>
          <p>No notes or history yet.</p>
          <button type="button" className={styles.addBtn} onClick={handleAddNote}>
            + Add the first note
          </button>
        </div>
      ) : (
        Array.from(entriesByMonth.entries()).map(([month, entries]) => (
          <div key={month} className={styles.monthGroup}>
            <div className={styles.monthLabel}>{month}</div>
            <div className={styles.entryList}>
              {entries.map((entry) => {
                const dateParts = formatDateParts(entry.sortDate);
                const isArchived = !!entry.archived_at;
                const typeClass = getTypeClass(entry.type);

                // Out/attendance entry
                if (entry.type === "out" || entry.type === "attendance") {
                  return (
                    <div key={`out-${entry.id}`} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.out}`}>Out</span>
                          <b>{entry.title}</b>
                        </div>
                        <div className={styles.entryDesc}>
                          {entry.school} · {programShort(entry.program)} · {entry.time}
                          {entry.subName && ` · covered by ${entry.subName}`}
                        </div>
                      </div>
                      <div className={styles.entryMeta}>
                        <span>Schedule Board</span>
                      </div>
                    </div>
                  );
                }

                // Class note entry
                if (entry.type === "class_note") {
                  return (
                    <div key={`cn-${entry.id}`} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.note}`}>Class Note</span>
                          <b>{entry.school} · {programShort(entry.program)}</b>
                        </div>
                        <div className={styles.entryDesc}>
                          {entry.body || `Overall: ${entry.overall}/5`}
                        </div>
                      </div>
                      <div className={styles.entryMeta}>
                        <span>{firstName}</span>
                        <span className={styles.metaSub}>Feedback</span>
                      </div>
                    </div>
                  );
                }

                // Pay note
                if (entry.type === "pay") {
                  return (
                    <div key={entry.id} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.pay}`}>Pay</span>
                          <b>{entry.title}</b>
                        </div>
                        {/* Legacy pay notes with rate_to */}
                        {entry.details?.rate_to !== undefined && (
                          <div className={styles.payChange}>
                            {entry.details.rate_from && (
                              <span className={styles.payOld}>${Number(entry.details.rate_from).toFixed(0)}</span>
                            )}
                            <b>${Number(entry.details.rate_to).toFixed(0)} / class</b>
                            {entry.details.pay_period && (
                              <em>from {entry.details.pay_period}</em>
                            )}
                          </div>
                        )}
                        {/* Body text shows the changes for new pay notes */}
                        {entry.body && <div className={styles.entryDesc}>{entry.body}</div>}
                      </div>
                      <div className={styles.entryMeta}>
                        <span>{entry.author?.full_name || "Admin"}</span>
                        <span className={styles.metaSub}>Auto</span>
                      </div>
                    </div>
                  );
                }

                // Availability change entry
                if (entry.type === "availability") {
                  return (
                    <div key={entry.id} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.availability}`}>Availability</span>
                          <b>{entry.title || "Availability change"}</b>
                        </div>
                        {entry.body && <div className={styles.entryDesc}>{entry.body}</div>}
                      </div>
                      <div className={styles.entryMeta}>
                        <span>{entry.author?.full_name || (entry.details?.auto_generated ? "System" : "Admin")}</span>
                        <span className={styles.metaSub}>Auto</span>
                      </div>
                    </div>
                  );
                }

                // Review entry
                if (entry.type === "review") {
                  return (
                    <div key={entry.id} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.review}`}>Review</span>
                          <b>{entry.title}</b>
                          {!isArchived && (
                            <button type="button" className={styles.editBtn} onClick={() => handleEditNote(entry)}>
                              Edit
                            </button>
                          )}
                        </div>
                        {entry.details?.ratings && (
                          <div className={styles.ratingGrid}>
                            {Object.entries(RATING_LABELS).map(([key, label]) => (
                              <div key={key} className={styles.ratingRow}>
                                <span>{label}</span>
                                <div className={styles.ratingBar}>
                                  {[1, 2, 3, 4, 5].map((i) => (
                                    <span
                                      key={i}
                                      className={`${styles.ratingDot} ${i <= (entry.details.ratings[key] || 0) ? styles.filled : ""}`}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {entry.body && <div className={styles.entryDesc}>{entry.body}</div>}
                      </div>
                      <div className={styles.entryMeta}>
                        <span>{entry.author?.full_name || "Admin"}</span>
                        <span className={styles.metaSub}>Review</span>
                      </div>
                    </div>
                  );
                }

                // Disciplinary entry
                if (entry.type === "disciplinary") {
                  return (
                    <div key={entry.id} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                      <div className={styles.dateCol}>
                        <span>{dateParts.month}</span>
                        <b>{dateParts.day}</b>
                      </div>
                      <div className={styles.entryBody}>
                        <div className={styles.entryHeader}>
                          <span className={`${styles.tag} ${styles.disciplinary}`}>Disciplinary</span>
                          <b>{entry.title}</b>
                          {!isArchived && (
                            <button type="button" className={styles.editBtn} onClick={() => handleEditNote(entry)}>
                              Edit
                            </button>
                          )}
                        </div>
                        {entry.details?.step && (
                          <div className={styles.disciplinaryStep}>
                            Step: {entry.details.step}
                          </div>
                        )}
                        {entry.body && <div className={styles.entryDesc}>{entry.body}</div>}
                      </div>
                      <div className={styles.entryMeta}>
                        <span>{entry.author?.full_name || "Admin"}</span>
                        <span className={styles.metaSub}>Note</span>
                      </div>
                    </div>
                  );
                }

                // Generic note entry (communication, observations, recognition, training, etc.)
                return (
                  <div key={entry.id} className={`${styles.entry} ${isArchived ? styles.archived : ""}`}>
                    <div className={styles.dateCol}>
                      <span>{dateParts.month}</span>
                      <b>{dateParts.day}</b>
                    </div>
                    <div className={styles.entryBody}>
                      <div className={styles.entryHeader}>
                        <span className={`${styles.tag} ${styles[typeClass] || styles.note}`}>{getTypeLabel(entry.type)}</span>
                        <b>{entry.title}</b>
                        {!isArchived && (
                          <button type="button" className={styles.editBtn} onClick={() => handleEditNote(entry)}>
                            Edit
                          </button>
                        )}
                      </div>
                      {entry.body && <div className={styles.entryDesc}>{entry.body}</div>}

                      {/* Training expiry */}
                      {entry.type === "training" && entry.details?.expires_date && (
                        <div className={styles.expiryPill}>
                          Expires: {formatFullDate(entry.details.expires_date)}
                        </div>
                      )}

                      {/* Follow-up */}
                      {entry.follow_up_date && !entry.follow_up_done_at && (
                        <div className={styles.followUpInline}>
                          Follow up by {formatFullDate(entry.follow_up_date)}
                        </div>
                      )}
                      {entry.follow_up_done_at && (
                        <div className={styles.followUpDone}>
                          Follow-up completed {formatFullDate(entry.follow_up_done_at.split("T")[0])}
                        </div>
                      )}

                      {/* Files */}
                      {entry.files && entry.files.length > 0 && (
                        <div className={styles.files}>
                          {entry.files.map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              className={styles.fileLink}
                              onClick={() => handleFileClick(file.id)}
                            >
                              {file.file_name}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Archived info */}
                      {isArchived && (
                        <div className={styles.archivedInfo}>
                          Archived {formatFullDate(entry.archived_at.split("T")[0])}
                          <button type="button" className={styles.restoreBtn} onClick={() => handleRestore(entry.id)} disabled={loading}>
                            Restore
                          </button>
                          <button type="button" className={styles.deleteBtn} onClick={() => handleDelete(entry.id)} disabled={loading}>
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                    <div className={styles.entryMeta}>
                      <span>{entry.author?.full_name || "Admin"}</span>
                      <span className={styles.metaSub}>Note</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Add/Edit Note Popup */}
      {popupOpen && (
        <AddNotePopup
          instructor={instructor}
          note={editingNote}
          onClose={handleClosePopup}
          onSave={handleNoteSaved}
          onArchive={editingNote ? () => handleArchive(editingNote.id) : null}
        />
      )}
    </div>
  );
}
