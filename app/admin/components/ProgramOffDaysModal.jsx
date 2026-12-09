"use client";

import { useState } from "react";
import styles from "./ProgramOffDaysModal.module.css";
import { PROGRAMS } from "@/lib/programs";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDateFull(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const dayName = DAY_NAMES[date.getDay()];
  return `${dayName}, ${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export default function ProgramOffDaysModal({
  open,
  programOffDays = [],
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}) {
  const [program, setProgram] = useState("wellness");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [timePeriod, setTimePeriod] = useState("all_day");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!open) return null;

  // Group off days by program
  const offDaysByProgram = {};
  PROGRAMS.forEach(p => { offDaysByProgram[p.key] = []; });
  for (const od of programOffDays) {
    if (offDaysByProgram[od.program]) {
      offDaysByProgram[od.program].push(od);
    }
  }

  const handleAdd = async () => {
    if (!date || !reason.trim()) {
      setError("Please fill in all fields");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onAdd({ program, date, reason: reason.trim(), timePeriod });
      setDate("");
      setReason("");
      setTimePeriod("all_day");
    } catch (err) {
      setError(err.message || "Failed to add");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTimePeriod = async (id, newTimePeriod) => {
    setLoading(true);
    try {
      await onUpdate(id, newTimePeriod);
    } catch (err) {
      setError(err.message || "Failed to update");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setLoading(true);
    try {
      await onDelete(id);
    } catch (err) {
      setError(err.message || "Failed to delete");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className={styles.overlay} onClick={onClose} />
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2>Program off days</h2>
          <button className={styles.closeBtn} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className={styles.body}>
          <p className={styles.intro}>
            Skip a program everywhere for a day, like a training or field trip. Classes adjust their session counts automatically.
          </p>

          {error && <div className={styles.error}>{error}</div>}

          {/* Add form */}
          <div className={styles.addForm}>
            <select
              className={styles.select}
              value={program}
              onChange={(e) => setProgram(e.target.value)}
              disabled={loading}
            >
              {PROGRAMS.map(p => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
            <input
              type="date"
              className={styles.input}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={loading}
            />
            <input
              type="text"
              className={styles.input}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason, e.g., Field trip"
              disabled={loading}
            />
            <select
              className={styles.selectSmall}
              value={timePeriod}
              onChange={(e) => setTimePeriod(e.target.value)}
              disabled={loading}
            >
              <option value="all_day">All day</option>
              <option value="am">AM only</option>
              <option value="pm">PM only</option>
            </select>
            <button
              className={styles.addBtn}
              onClick={handleAdd}
              disabled={loading || !date || !reason.trim()}
            >
              {loading ? "..." : "Add"}
            </button>
          </div>

          {/* Off days by program */}
          <div className={styles.offDaysList}>
            {PROGRAMS.map(p => (
              <div key={p.key} className={styles.programGroup}>
                <div className={styles.programPill} style={{ background: p.color }}>
                  {p.label}
                </div>
                {(offDaysByProgram[p.key] || []).length === 0 ? (
                  <p className={styles.empty}>No days off scheduled</p>
                ) : (
                  offDaysByProgram[p.key].map(od => (
                    <div key={od.id} className={styles.offDayRow}>
                      <span className={styles.offDayDate}>
                        {formatDateFull(od.date)}
                        {od.time_period && od.time_period !== "all_day" && (
                          <span className={styles.timeBadge}>
                            {od.time_period === "am" ? "AM" : "PM"}
                          </span>
                        )}
                      </span>
                      <span className={styles.offDayReason}>{od.reason}</span>
                      <select
                        className={styles.selectTiny}
                        value={od.time_period || "all_day"}
                        onChange={(e) => handleUpdateTimePeriod(od.id, e.target.value)}
                        disabled={loading}
                      >
                        <option value="all_day">All day</option>
                        <option value="am">AM</option>
                        <option value="pm">PM</option>
                      </select>
                      <button
                        className={styles.deleteBtn}
                        onClick={() => handleDelete(od.id)}
                        disabled={loading}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18"/>
                          <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                      </button>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
