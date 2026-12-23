/**
 * Formatting utilities
 */

/**
 * Format a phone number as (XXX) XXX-XXXX
 * Returns "—" if no phone provided
 * @param {string|null} phone - Raw phone number
 * @returns {string} Formatted phone number
 */
export function formatPhone(phone) {
  if (!phone) return "—";

  // Remove all non-digits
  const digits = phone.replace(/\D/g, "");

  // Handle 10-digit US numbers
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  // Handle 11-digit numbers starting with 1 (US country code)
  if (digits.length === 11 && digits[0] === "1") {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }

  // Return original if can't format
  return phone;
}

/**
 * Format a date as "Mon DD, YYYY"
 * @param {string} dateStr - ISO date string
 * @returns {string} Formatted date
 */
export function formatDate(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Format a date as "Mon DD" (no year)
 * @param {string} dateStr - ISO date string
 * @returns {string} Formatted date
 */
export function formatDateShort(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Format a session date as "Day, Mon DD"
 * @param {string} dateStr - YYYY-MM-DD date string
 * @returns {string} Formatted date
 */
export function formatSessionDate(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr + "T00:00:00");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Parse a time string to { hour, minute, meridiem }
 * Handles formats like "3:00pm", "12:00 PM", "14:00"
 * @param {string} time - Time string
 * @returns {{ hour: number, minute: string, meridiem: string } | null}
 */
function parseTime(time) {
  if (!time) return null;
  const match = time.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!match) return null;
  let hour = parseInt(match[1], 10);
  const minute = match[2];
  const givenMeridiem = (match[3] || "").toUpperCase();

  // Convert to 24-hour for calculations
  if (givenMeridiem === "PM" && hour < 12) hour += 12;
  if (givenMeridiem === "AM" && hour === 12) hour = 0;

  // Calculate display values
  const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  const displayMeridiem = hour >= 12 ? "PM" : "AM";

  return { hour: displayHour, minute, meridiem: displayMeridiem };
}

/**
 * Format a time range in 12-hour format
 * Examples: "3:00 to 5:00 PM" or "11:30 AM to 1:00 PM"
 * @param {string} startTime - Start time string
 * @param {string} endTime - End time string (optional)
 * @returns {string} Formatted time range
 */
export function formatTimeRange(startTime, endTime) {
  if (!startTime) return "";

  const start = parseTime(startTime);
  if (!start) return startTime;

  if (!endTime) {
    return `${start.hour}:${start.minute} ${start.meridiem}`;
  }

  const end = parseTime(endTime);
  if (!end) return `${start.hour}:${start.minute} ${start.meridiem}`;

  // If same meridiem, omit it from the start time
  if (start.meridiem === end.meridiem) {
    return `${start.hour}:${start.minute} to ${end.hour}:${end.minute} ${end.meridiem}`;
  }

  return `${start.hour}:${start.minute} ${start.meridiem} to ${end.hour}:${end.minute} ${end.meridiem}`;
}

/**
 * Format a single time in 12-hour format
 * Example: "3:00 PM"
 * @param {string} time - Time string
 * @returns {string} Formatted time
 */
export function formatTime(time) {
  const parsed = parseTime(time);
  if (!parsed) return time || "";
  return `${parsed.hour}:${parsed.minute} ${parsed.meridiem}`;
}
