/**
 * Tests for availability matching logic
 *
 * To run these tests, install vitest:
 *   npm install -D vitest
 *
 * Add to package.json scripts:
 *   "test": "vitest"
 *
 * Run:
 *   npm test
 */

import { describe, it, expect } from "vitest";
import { fitsClass, getFitReason, hasAnyOverlap, getBlockLabel } from "./match";

describe("fitsClass", () => {
  it("returns 'unknown' when no availability is set", () => {
    const availability = null;
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("unknown");
    expect(result.fitDays).toEqual([]);
    expect(result.missDays).toEqual([]);
    expect(result.message).toBe("No availability set");
  });

  it("returns 'unknown' when availability blocks are empty", () => {
    const availability = { blocks: {} };
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("unknown");
  });

  it("returns 'fits' when class is fully within a single block", () => {
    const availability = {
      blocks: {
        Tue: ["midday"],
        Thu: ["midday"],
      },
    };
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("fits");
    expect(result.fitDays).toEqual(["Tue", "Thu"]);
    expect(result.missDays).toEqual([]);
  });

  it("returns 'fits' when class spans adjacent blocks (morning+midday)", () => {
    // A class from 11:00am to 1:00pm spans morning and midday blocks
    const availability = {
      blocks: {
        Wed: ["morning", "midday"],
      },
    };
    const classRow = {
      days: ["Wed"],
      time: "11:00am",
      end_time: "1:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("fits");
    expect(result.fitDays).toEqual(["Wed"]);
    expect(result.missDays).toEqual([]);
  });

  it("returns 'partial' when only some days are available", () => {
    const availability = {
      blocks: {
        Tue: ["midday"],
        // Thu is not available
      },
    };
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("partial");
    expect(result.fitDays).toEqual(["Tue"]);
    expect(result.missDays).toEqual(["Thu"]);
    expect(result.message).toBe("Tue only");
  });

  it("returns 'none' when no days are available", () => {
    const availability = {
      blocks: {
        Mon: ["morning"],
        Fri: ["after_school"],
      },
    };
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("none");
    expect(result.fitDays).toEqual([]);
    expect(result.missDays).toEqual(["Tue", "Thu"]);
  });

  it("handles per-day time overrides in day_times", () => {
    // Class has different times on different days
    // Tue 12:00pm (midday), Thu 3:00pm (after_school)
    const availability = {
      blocks: {
        Tue: ["midday"],
        Thu: ["midday"], // Available midday, not after_school
      },
    };
    const classRow = {
      days: ["Tue", "Thu"],
      time: "12:00pm",
      end_time: "2:00pm",
      day_times: {
        Tue: { time: "12:00pm", end_time: "2:00pm" },
        Thu: { time: "3:00pm", end_time: "5:00pm" }, // Different time!
      },
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("partial");
    expect(result.fitDays).toEqual(["Tue"]);
    expect(result.missDays).toEqual(["Thu"]);
  });

  it("returns 'fits' for single-day class", () => {
    const availability = {
      blocks: {
        Fri: ["after_school"],
      },
    };
    const classRow = {
      days: ["Fri"],
      time: "3:00pm",
      end_time: "5:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("fits");
    expect(result.fitDays).toEqual(["Fri"]);
    expect(result.message).toBe("Fits Fri");
  });

  it("returns 'none' when time block doesn't match", () => {
    // Available morning, but class is after school
    const availability = {
      blocks: {
        Tue: ["morning"],
      },
    };
    const classRow = {
      days: ["Tue"],
      time: "3:30pm",
      end_time: "5:00pm",
    };

    const result = fitsClass(availability, classRow);

    expect(result.status).toBe("none");
    expect(result.missDays).toEqual(["Tue"]);
  });
});

describe("getFitReason", () => {
  it("returns 'No availability yet' for unknown status", () => {
    const result = getFitReason(null, { days: ["Tue"], time: "12:00pm" });
    expect(result).toBe("No availability yet");
  });

  it("returns specific day for single-day fit", () => {
    const availability = { blocks: { Fri: ["after_school"] } };
    const classRow = { days: ["Fri"], time: "3:00pm", end_time: "5:00pm" };

    const result = getFitReason(availability, classRow);
    expect(result).toBe("Fits Fri");
  });

  it("returns 'Fits all days' for multi-day fit", () => {
    const availability = { blocks: { Tue: ["midday"], Thu: ["midday"] } };
    const classRow = { days: ["Tue", "Thu"], time: "12:00pm", end_time: "2:00pm" };

    const result = getFitReason(availability, classRow);
    expect(result).toBe("Fits all days");
  });
});

describe("hasAnyOverlap", () => {
  it("returns true for fits status", () => {
    const availability = { blocks: { Tue: ["midday"] } };
    const classRow = { days: ["Tue"], time: "12:00pm", end_time: "2:00pm" };

    expect(hasAnyOverlap(availability, classRow)).toBe(true);
  });

  it("returns true for partial status", () => {
    const availability = { blocks: { Tue: ["midday"] } };
    const classRow = { days: ["Tue", "Thu"], time: "12:00pm", end_time: "2:00pm" };

    expect(hasAnyOverlap(availability, classRow)).toBe(true);
  });

  it("returns false for none status", () => {
    const availability = { blocks: { Mon: ["morning"] } };
    const classRow = { days: ["Tue", "Thu"], time: "12:00pm", end_time: "2:00pm" };

    expect(hasAnyOverlap(availability, classRow)).toBe(false);
  });

  it("returns false for unknown status", () => {
    expect(hasAnyOverlap(null, { days: ["Tue"], time: "12:00pm" })).toBe(false);
  });
});

describe("getBlockLabel", () => {
  it("returns 'Morning' for morning times", () => {
    expect(getBlockLabel("9:00am")).toBe("Morning");
    expect(getBlockLabel("10:30am")).toBe("Morning");
  });

  it("returns 'Midday' for midday times", () => {
    expect(getBlockLabel("12:00pm")).toBe("Midday");
    expect(getBlockLabel("1:30pm")).toBe("Midday");
  });

  it("returns 'After School' for afternoon times", () => {
    expect(getBlockLabel("3:00pm")).toBe("After School");
    expect(getBlockLabel("4:30pm")).toBe("After School");
  });

  it("returns null for times outside blocks", () => {
    expect(getBlockLabel("7:00am")).toBe(null);
    expect(getBlockLabel("7:00pm")).toBe(null);
  });

  it("returns null for invalid input", () => {
    expect(getBlockLabel(null)).toBe(null);
    expect(getBlockLabel("")).toBe(null);
  });
});
