"use client";

import { useEffect } from "react";

export default function ScheduleError({ error, reset }) {
  useEffect(() => {
    console.error("Schedule page error:", error);
  }, [error]);

  return (
    <div style={{ padding: "40px", textAlign: "center" }}>
      <h2 style={{ color: "#1F3F91", marginBottom: "16px" }}>
        Something went wrong loading the schedule
      </h2>
      <p style={{ color: "#666", marginBottom: "24px" }}>
        {error?.message || "An unexpected error occurred."}
      </p>
      <button
        onClick={() => reset()}
        style={{
          background: "#1F3F91",
          color: "white",
          padding: "12px 24px",
          border: "none",
          borderRadius: "8px",
          cursor: "pointer",
          fontSize: "14px",
        }}
      >
        Try again
      </button>
    </div>
  );
}
