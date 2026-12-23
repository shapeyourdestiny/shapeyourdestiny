"use client";

import { useState, useEffect } from "react";
import Modal from "../../components/Modal";
import { PROGRAMS } from "@/lib/programs";
import {
  updateInstructorAction,
  saveProgramRatesAction,
} from "@/lib/instructors/actions";
import styles from "./EditProfilePopup.module.css";

/**
 * Edit profile popup for Phase 4a.
 * Sections: Contact, Pay per program table, Training rate.
 */
export default function EditProfilePopup({
  open,
  onClose,
  instructor,
  programRates: initialRates = [],
  onSaved,
}) {
  // Contact fields
  const [fullName, setFullName] = useState(instructor.full_name || "");
  const [phone, setPhone] = useState(instructor.phone || "");

  // Program rates - keyed by program
  const [rates, setRates] = useState(() => {
    const rateMap = {};
    for (const p of PROGRAMS) {
      const existing = initialRates.find((r) => r.program === p.key);
      rateMap[p.key] = {
        rate: existing?.rate ?? "",
        unit: existing?.unit || "class",
        effective_date: existing?.effective_date || new Date().toISOString().split("T")[0],
      };
    }
    // Training rate
    const trainingRate = initialRates.find((r) => r.program === "training");
    rateMap.training = {
      rate: trainingRate?.rate ?? "",
      unit: "hour",
      effective_date: trainingRate?.effective_date || new Date().toISOString().split("T")[0],
    };
    return rateMap;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Reset form when popup opens - setState is intentional to sync props with state
  useEffect(() => {
    if (open) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setFullName(instructor.full_name || "");
      setPhone(instructor.phone || "");
      const rateMap = {};
      for (const p of PROGRAMS) {
        const existing = initialRates.find((r) => r.program === p.key);
        rateMap[p.key] = {
          rate: existing?.rate ?? "",
          unit: existing?.unit || "class",
          effective_date: existing?.effective_date || new Date().toISOString().split("T")[0],
        };
      }
      const trainingRate = initialRates.find((r) => r.program === "training");
      rateMap.training = {
        rate: trainingRate?.rate ?? "",
        unit: "hour",
        effective_date: trainingRate?.effective_date || new Date().toISOString().split("T")[0],
      };
      setRates(rateMap);
      setError(null);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [open, instructor, initialRates]);

  // Check if form has changes
  const hasChanges = () => {
    if (fullName.trim() !== (instructor.full_name || "")) return true;
    if (phone.trim() !== (instructor.phone || "")) return true;

    for (const p of PROGRAMS) {
      const existing = initialRates.find((r) => r.program === p.key);
      const current = rates[p.key];
      if (String(current.rate) !== String(existing?.rate ?? "")) return true;
      if (current.unit !== (existing?.unit || "class")) return true;
    }
    const trainingExisting = initialRates.find((r) => r.program === "training");
    if (String(rates.training.rate) !== String(trainingExisting?.rate ?? "")) return true;

    return false;
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);

    // Validate
    if (!fullName.trim()) {
      setError("Name is required");
      setSaving(false);
      return;
    }

    // Update profile info
    const profileResult = await updateInstructorAction(instructor.id, {
      full_name: fullName.trim(),
      phone: phone.trim(),
    });

    if (profileResult.error) {
      setError(profileResult.error);
      setSaving(false);
      return;
    }

    // Save program rates
    const ratesToSave = [];
    for (const p of PROGRAMS) {
      const r = rates[p.key];
      if (r.rate !== "" && r.rate != null) {
        ratesToSave.push({
          program: p.key,
          rate: r.rate,
          unit: r.unit,
          effective_date: r.effective_date,
        });
      }
    }
    // Training
    if (rates.training.rate !== "" && rates.training.rate != null) {
      ratesToSave.push({
        program: "training",
        rate: rates.training.rate,
        unit: "hour",
        effective_date: rates.training.effective_date,
      });
    }

    const ratesResult = await saveProgramRatesAction(instructor.id, ratesToSave);
    if (ratesResult.error) {
      setError(ratesResult.error);
      setSaving(false);
      return;
    }

    setSaving(false);
    onSaved?.();
    onClose();
  };

  const updateRate = (program, field, value) => {
    setRates((prev) => ({
      ...prev,
      [program]: {
        ...prev[program],
        [field]: value,
      },
    }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit profile"
      hasUnsavedChanges={hasChanges()}
      onSave={handleSave}
      saving={saving}
      width="580px"
    >
      <div className={styles.sections}>
        {error && <div className={styles.error}>{error}</div>}

        {/* Contact Section */}
        <section className={styles.section}>
          <h4>Contact</h4>
          <div className={styles.field}>
            <label htmlFor="edit-name">Full name</label>
            <input
              id="edit-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="edit-phone">Phone</label>
            <input
              id="edit-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(555) 123-4567"
            />
          </div>
          <div className={styles.field}>
            <label>Email</label>
            <span className={styles.readOnly}>{instructor.email || "No email"}</span>
            <small className={styles.hint}>Email changes require a password reset</small>
          </div>
        </section>

        {/* Pay per Program Section */}
        <section className={styles.section}>
          <h4>Pay per program</h4>
          <table className={styles.ratesTable}>
            <thead>
              <tr>
                <th>Program</th>
                <th>Rate</th>
                <th>Per</th>
                <th>Effective</th>
              </tr>
            </thead>
            <tbody>
              {PROGRAMS.map((p) => (
                <tr key={p.key}>
                  <td>
                    <span className={styles.programLabel}>
                      <i className={`${styles.prgDot} ${styles[p.key]}`} />
                      {p.short}
                    </span>
                  </td>
                  <td>
                    <div className={styles.rateInput}>
                      <span className={styles.dollar}>$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rates[p.key]?.rate ?? ""}
                        onChange={(e) => updateRate(p.key, "rate", e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                  </td>
                  <td>
                    <select
                      value={rates[p.key]?.unit || "class"}
                      onChange={(e) => updateRate(p.key, "unit", e.target.value)}
                    >
                      <option value="class">class</option>
                      <option value="hour">hour</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="date"
                      value={rates[p.key]?.effective_date || ""}
                      onChange={(e) => updateRate(p.key, "effective_date", e.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Training Rate Section */}
        <section className={styles.section}>
          <h4>Training rate</h4>
          <div className={styles.trainingRow}>
            <div className={styles.rateInput}>
              <span className={styles.dollar}>$</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={rates.training?.rate ?? ""}
                onChange={(e) => updateRate("training", "rate", e.target.value)}
                placeholder="0.00"
              />
            </div>
            <span className={styles.perHour}>/ hour</span>
            <input
              type="date"
              value={rates.training?.effective_date || ""}
              onChange={(e) => updateRate("training", "effective_date", e.target.value)}
              className={styles.dateInput}
            />
          </div>
          <small className={styles.hint}>Applies to onboarding, meetings, and professional development</small>
        </section>
      </div>
    </Modal>
  );
}
