/**
 * Shared module for instructor slot management.
 * Centralizes slot constants and helpers for 1-4 instructor classes.
 */

/**
 * All possible instructor slots (in order).
 */
export const INSTRUCTOR_SLOTS = [
  "instructor_1",
  "instructor_2",
  "instructor_3",
  "instructor_4",
];

/**
 * Get the instructor slots needed for a class based on its instructors_needed setting.
 *
 * @param {Object} cls - Class object with optional instructors_needed property
 * @returns {string[]} Array of slot names (e.g., ["instructor_1", "instructor_2"])
 */
export function slotsForClass(cls) {
  const needed = cls?.instructors_needed ?? 1;
  return INSTRUCTOR_SLOTS.slice(0, Math.min(Math.max(needed, 1), 4));
}

/**
 * Get a human-readable label for a slot.
 *
 * @param {string} slot - Slot name (e.g., "instructor_1")
 * @returns {string} Human-readable label
 */
export function slotLabel(slot) {
  const labels = {
    instructor_1: "Instructor 1",
    instructor_2: "Instructor 2",
    instructor_3: "Instructor 3",
    instructor_4: "Instructor 4",
  };
  return labels[slot] || slot;
}

/**
 * Get the open (unfilled) slots for a class.
 *
 * @param {Object} cls - Class object with assignments array and instructors_needed
 * @returns {string[]} Array of slot names that are not filled
 */
export function openSlots(cls) {
  const needed = slotsForClass(cls);
  const filled = new Set(
    (cls.assignments || [])
      .filter((a) => a.profile?.id || a.profile_id)
      .map((a) => a.slotType || a.slot_type)
  );
  return needed.filter((slot) => !filled.has(slot));
}

/**
 * Check if a slot type is an instructor slot.
 *
 * @param {string} slot - Slot name to check
 * @returns {boolean} True if this is an instructor slot
 */
export function isInstructorSlot(slot) {
  return INSTRUCTOR_SLOTS.includes(slot);
}
