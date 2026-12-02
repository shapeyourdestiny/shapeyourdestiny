"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { exportSurveyToCSV } from "@/lib/surveys/queries";
import styles from "./district.module.css";
import sharedStyles from "../../page.module.css";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatRelativeDate(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatDate(dateStr);
}

function formatFullDateTime(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function DistrictPageClient({ survey, send, responses, stats }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [showMore, setShowMore] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);

  // Tab state from URL
  const tab = searchParams.get("tab") || "summary";

  // Sync selectedResponseId with URL param
  const responseIdFromUrl = searchParams.get("r");
  const selectedResponseId = responseIdFromUrl || null;

  // Update tab in URL
  const setTab = useCallback((newTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newTab === "summary") {
      params.delete("tab");
    } else {
      params.set("tab", newTab);
    }
    params.delete("r"); // Clear response selection when changing tabs
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // Open response detail
  const openResponse = useCallback((responseId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("r", responseId);
    params.set("tab", "responses");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // Close response detail
  const closeResponse = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("r");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // Filter responses
  const filteredResponses = useMemo(() => {
    let filtered = responses;

    if (schoolFilter) {
      filtered = filtered.filter((r) => r.school === schoolFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((r) => {
        const answers = r.answers || {};
        // Search in all text answers
        for (const [_key, value] of Object.entries(answers)) {
          if (typeof value === "string" && value.toLowerCase().includes(query)) {
            return true;
          }
        }
        return false;
      });
    }

    return filtered;
  }, [responses, schoolFilter, searchQuery]);

  const visibleResponses = filteredResponses.slice(0, visibleCount);
  const hasMore = filteredResponses.length > visibleCount;

  // Find current response index for navigation
  const currentResponseIndex = useMemo(() => {
    if (!selectedResponseId) return -1;
    return filteredResponses.findIndex(r => r.id === selectedResponseId);
  }, [selectedResponseId, filteredResponses]);

  const selectedResponse = useMemo(() => {
    if (!selectedResponseId) return null;
    return responses.find(r => r.id === selectedResponseId);
  }, [selectedResponseId, responses]);

  // Navigate to previous/next response
  const goToPrevResponse = useCallback(() => {
    if (currentResponseIndex > 0) {
      openResponse(filteredResponses[currentResponseIndex - 1].id);
    }
  }, [currentResponseIndex, filteredResponses, openResponse]);

  const goToNextResponse = useCallback(() => {
    if (currentResponseIndex < filteredResponses.length - 1) {
      openResponse(filteredResponses[currentResponseIndex + 1].id);
    }
  }, [currentResponseIndex, filteredResponses, openResponse]);

  // Arrow key navigation for response detail
  useEffect(() => {
    if (!selectedResponseId) return;

    const handleKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPrevResponse();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToNextResponse();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeResponse();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedResponseId, goToPrevResponse, goToNextResponse, closeResponse]);

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/survey/${survey.slug}/${send.linkSlug}`;
    await navigator.clipboard.writeText(url);
    // Brief feedback would go here
  };

  const handleExportCSV = () => {
    const csv = exportSurveyToCSV(responses, survey);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // Include period in filename if present (sanitize for filename)
    const periodPart = survey.period ? `-${survey.period.replace(/[^a-zA-Z0-9]/g, "-")}` : "";
    a.download = `${survey.slug}${periodPart}-${send.linkSlug}-responses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Format school list for display
  const schoolListText = send.schools.length <= 3
    ? send.schools.join(", ")
    : `${send.schools.slice(0, 3).join(", ")} and ${send.schools.length - 3} more`;

  // Print handler
  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className={sharedStyles.crumb}>
        <Link href="/admin/surveys">Surveys</Link> &rsaquo;{" "}
        <Link href={`/admin/surveys/${survey.slug}`}>
          {survey.title}{survey.period ? ` (${survey.period})` : ""}
        </Link> &rsaquo;
      </div>

      <div className={sharedStyles.header}>
        <div>
          <h1>{send.districtName}</h1>
          <div className={sharedStyles.sub}>
            {schoolListText} · sent {formatDate(send.createdAt)}
          </div>
        </div>

        <div className={sharedStyles.headerButtonsWrap}>
          <div className={sharedStyles.headerButtons}>
            <button
              type="button"
              className={`${sharedStyles.btnGhost} ${sharedStyles.btnSm}`}
              onClick={() => setShowEditModal(true)}
            >
              Edit schools
            </button>
            <button
              type="button"
              className={`${sharedStyles.btnGhost} ${sharedStyles.btnSm}`}
              onClick={handleExportCSV}
            >
              Export CSV
            </button>
            <button
              type="button"
              className={sharedStyles.btnPrimary}
              onClick={handleCopyLink}
            >
              Copy link
            </button>

            {/* Mobile more button */}
            <button
              type="button"
              className={`${sharedStyles.btnGhost} ${sharedStyles.moreBtn}`}
              onClick={() => setShowMore(!showMore)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="20" height="20">
                <circle cx="12" cy="12" r="1" />
                <circle cx="12" cy="5" r="1" />
                <circle cx="12" cy="19" r="1" />
              </svg>
            </button>
          </div>

          {showMore && (
            <div className={sharedStyles.moreDropdown}>
              <button onClick={() => { setShowEditModal(true); setShowMore(false); }}>
                Edit schools
              </button>
              <button onClick={() => { handleExportCSV(); setShowMore(false); }}>
                Export CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        <button
          type="button"
          className={`${styles.tab} ${tab === "summary" ? styles.tabActive : ""}`}
          onClick={() => setTab("summary")}
        >
          Summary
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "responses" ? styles.tabActive : ""}`}
          onClick={() => setTab("responses")}
        >
          Responses <span className={styles.tabCount}>{responses.length}</span>
        </button>
        {tab === "summary" && (
          <button
            type="button"
            className={`${sharedStyles.btnGhost} ${sharedStyles.btnSm} ${styles.printBtn}`}
            onClick={handlePrint}
          >
            Print
          </button>
        )}
      </div>

      {/* Summary Tab */}
      {tab === "summary" && (
        <SummaryTab
          survey={survey}
          responses={responses}
          stats={stats}
          send={send}
          onOpenResponse={openResponse}
        />
      )}

      {/* Responses Tab */}
      {tab === "responses" && (
        <ResponsesTab
          send={send}
          visibleResponses={visibleResponses}
          hasMore={hasMore}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          schoolFilter={schoolFilter}
          setSchoolFilter={setSchoolFilter}
          setVisibleCount={setVisibleCount}
          onOpenResponse={openResponse}
        />
      )}

      {/* Response Detail Panel */}
      {selectedResponse && (
        <ResponseDetailPanel
          response={selectedResponse}
          survey={survey}
          currentIndex={currentResponseIndex}
          totalCount={filteredResponses.length}
          onPrev={goToPrevResponse}
          onNext={goToNextResponse}
          onClose={closeResponse}
          hasPrev={currentResponseIndex > 0}
          hasNext={currentResponseIndex < filteredResponses.length - 1}
        />
      )}

      {showEditModal && (
        <EditSchoolsModal
          survey={survey}
          send={send}
          onClose={() => setShowEditModal(false)}
        />
      )}
    </>
  );
}

// Summary Tab Component
function SummaryTab({ survey, responses, stats, send, onOpenResponse }) {
  // Build stats per question
  const questionStats = useMemo(() => {
    const qStats = {};

    // Initialize stats for each question
    for (const section of survey.sections || []) {
      for (const q of section.questions) {
        qStats[q.id] = {
          question: q,
          sectionTitle: section.title,
          totalAnswered: 0,
        };

        if (q.type === "choice" || q.type === "dropdown") {
          qStats[q.id].optionCounts = {};
          for (const opt of q.options) {
            qStats[q.id].optionCounts[opt] = 0;
          }
        } else if (q.type === "checkboxes") {
          qStats[q.id].optionCounts = {};
          for (const opt of q.options) {
            qStats[q.id].optionCounts[opt] = 0;
          }
        } else if (q.type === "stars") {
          qStats[q.id].sum = 0;
          qStats[q.id].distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        } else if (q.type === "grid") {
          qStats[q.id].rows = {};
          for (const row of q.rows) {
            qStats[q.id].rows[row] = { sum: 0, count: 0 };
          }
        } else if (q.type === "scale") {
          qStats[q.id].sum = 0;
          qStats[q.id].distribution = {};
          for (let i = q.min; i <= q.max; i++) {
            qStats[q.id].distribution[i] = 0;
          }
        } else if (q.type === "long" || q.type === "short") {
          qStats[q.id].answers = [];
        }
      }
    }

    // Process responses
    for (const response of responses) {
      const answers = response.answers || {};

      for (const qId of Object.keys(qStats)) {
        const q = qStats[qId].question;
        const value = answers[qId];

        if (value === undefined || value === null || value === "") continue;

        qStats[qId].totalAnswered++;

        if (q.type === "choice" || q.type === "dropdown") {
          if (qStats[qId].optionCounts[value] !== undefined) {
            qStats[qId].optionCounts[value]++;
          }
        } else if (q.type === "checkboxes" && Array.isArray(value)) {
          for (const v of value) {
            if (qStats[qId].optionCounts[v] !== undefined) {
              qStats[qId].optionCounts[v]++;
            }
          }
        } else if (q.type === "stars" && typeof value === "number") {
          qStats[qId].sum += value;
          if (qStats[qId].distribution[value] !== undefined) {
            qStats[qId].distribution[value]++;
          }
        } else if (q.type === "grid" && typeof value === "object") {
          for (const [row, rowVal] of Object.entries(value)) {
            if (qStats[qId].rows[row] && typeof rowVal === "number") {
              qStats[qId].rows[row].sum += rowVal;
              qStats[qId].rows[row].count++;
            }
          }
        } else if (q.type === "scale" && typeof value === "number") {
          qStats[qId].sum += value;
          if (qStats[qId].distribution[value] !== undefined) {
            qStats[qId].distribution[value]++;
          }
        } else if (q.type === "long" || q.type === "short") {
          qStats[qId].answers.push({
            id: response.id,
            text: value,
            school: response.school,
            role: answers.role,
            submittedAt: response.submitted_at,
          });
        }
      }
    }

    return qStats;
  }, [survey.sections, responses]);

  return (
    <div className={styles.summaryTab}>
      {/* Averages Card */}
      <div className={styles.avgCard}>
        <div className={styles.avgTop}>
          <div className={styles.avgItem}>
            <small>Responses</small>
            <b>{stats.totalResponses}</b>
          </div>
          {stats.avgOverall !== null && (
            <div className={styles.avgItem}>
              <small>Overall</small>
              <b>{stats.avgOverall} <span className={styles.star}>&#9733;</span></b>
            </div>
          )}
          {stats.avgRecommend !== null && (
            <div className={styles.avgItem}>
              <small>Would recommend</small>
              <b>{stats.avgRecommend}<span className={styles.muted}> / 10</span></b>
            </div>
          )}
          <div className={styles.avgItem}>
            <small>Schools answered</small>
            <b>{stats.schoolsAnsweredCount}<span className={styles.muted}> of {send.schools.length}</span></b>
          </div>
        </div>

        {stats.gridAverages.length > 0 && (
          <div className={styles.ratingRows}>
            {stats.gridAverages.map((item) => (
              <div key={item.label} className={styles.ratingRow}>
                <span>{item.label}</span>
                <div className={styles.ratingTrack}>
                  <div
                    className={styles.ratingBar}
                    style={{ width: `${(item.avg / 5) * 100}%` }}
                  />
                </div>
                <b>{item.avg}</b>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Question Cards by Section */}
      {(survey.sections || []).map((section) => (
        <div key={section.title} className={styles.summarySection}>
          <h3 className={styles.sectionTitle}>{section.title}</h3>
          {section.questions.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              stats={questionStats[q.id]}
              onOpenResponse={onOpenResponse}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// Question Card Component
function QuestionCard({ question: q, stats, onOpenResponse }) {
  const [showAll, setShowAll] = useState(false);
  const [searchText, setSearchText] = useState("");

  if (!stats || stats.totalAnswered === 0) {
    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>0 answered</span>
        </div>
        <div className={styles.noAnswers}>No answers yet</div>
      </div>
    );
  }

  // Choice / Dropdown question
  if (q.type === "choice" || q.type === "dropdown") {
    const sortedOptions = [...q.options];
    // Move "I'm not sure" to end
    const notSureIndex = sortedOptions.indexOf("I'm not sure");
    if (notSureIndex > -1) {
      sortedOptions.splice(notSureIndex, 1);
      sortedOptions.push("I'm not sure");
    }

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={styles.optionBars}>
          {sortedOptions.map((opt) => {
            const count = stats.optionCounts[opt] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;
            const isNotSure = opt === "I'm not sure";

            return (
              <div key={opt} className={`${styles.optionRow} ${isNotSure ? styles.optionRowMuted : ""}`}>
                <div className={styles.optionLabel}>{opt}</div>
                <div className={styles.optionBarTrack}>
                  <div
                    className={`${styles.optionBar} ${isNotSure ? styles.optionBarMuted : ""}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className={styles.optionStats}>
                  <span className={styles.optionCount}>{count}</span>
                  <span className={styles.optionPercent}>{percent}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Checkboxes question
  if (q.type === "checkboxes") {
    const sortedOptions = Object.entries(stats.optionCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([opt]) => opt);

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <p className={styles.checkboxNote}>People could pick more than one.</p>
        <div className={styles.optionBars}>
          {sortedOptions.map((opt) => {
            const count = stats.optionCounts[opt] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;

            return (
              <div key={opt} className={styles.optionRow}>
                <div className={styles.optionLabel}>{opt}</div>
                <div className={styles.optionBarTrack}>
                  <div className={styles.optionBar} style={{ width: `${percent}%` }} />
                </div>
                <div className={styles.optionStats}>
                  <span className={styles.optionCount}>{count}</span>
                  <span className={styles.optionPercent}>{percent}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Stars question
  if (q.type === "stars") {
    const avg = stats.totalAnswered > 0 ? (stats.sum / stats.totalAnswered).toFixed(1) : 0;

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={styles.starsAvg}>
          <span className={styles.starsAvgNum}>{avg}</span>
          <span className={styles.starsAvgLabel}>out of 5</span>
        </div>
        <div className={styles.starsDistribution}>
          {[5, 4, 3, 2, 1].map((star) => {
            const count = stats.distribution[star] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;

            return (
              <div key={star} className={styles.starRow}>
                <span className={styles.starLabel}>{star} ★</span>
                <div className={styles.starBarTrack}>
                  <div className={styles.starBar} style={{ width: `${percent}%` }} />
                </div>
                <span className={styles.starCount}>{count}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Grid question
  if (q.type === "grid") {
    const rowAverages = Object.entries(stats.rows)
      .map(([row, data]) => ({
        row,
        avg: data.count > 0 ? parseFloat((data.sum / data.count).toFixed(1)) : 0,
        count: data.count,
      }))
      .sort((a, b) => b.avg - a.avg);

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={styles.ratingRows}>
          {rowAverages.map((item) => (
            <div key={item.row} className={styles.ratingRow}>
              <span>{item.row}</span>
              <div className={styles.ratingTrack}>
                <div
                  className={styles.ratingBar}
                  style={{ width: `${(item.avg / 5) * 100}%` }}
                />
              </div>
              <b>{item.avg}</b>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Scale question (0-10)
  if (q.type === "scale") {
    const avg = stats.totalAnswered > 0 ? (stats.sum / stats.totalAnswered).toFixed(1) : 0;
    const maxValue = Math.max(...Object.values(stats.distribution), 1);

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={styles.scaleAvg}>
          <span className={styles.scaleAvgNum}>{avg}</span>
          <span className={styles.scaleAvgLabel}>average ({q.minLabel} to {q.maxLabel})</span>
        </div>
        <div className={styles.scaleChart}>
          {Object.entries(stats.distribution)
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([value, count]) => {
              const height = maxValue > 0 ? Math.round((count / maxValue) * 100) : 0;

              return (
                <div key={value} className={styles.scaleColumn}>
                  <div className={styles.scaleBarWrap}>
                    <div
                      className={styles.scaleBar}
                      style={{ height: `${Math.max(height, 4)}%` }}
                    />
                  </div>
                  <span className={styles.scaleValue}>{value}</span>
                </div>
              );
            })}
        </div>
      </div>
    );
  }

  // Long/Short text question
  if (q.type === "long" || q.type === "short") {
    const filteredAnswers = searchText.trim()
      ? stats.answers.filter(a => a.text.toLowerCase().includes(searchText.toLowerCase()))
      : stats.answers;
    const displayAnswers = showAll ? filteredAnswers : filteredAnswers.slice(0, 10);

    return (
      <div className={styles.questionCard}>
        <div className={styles.questionCardHeader}>
          <span className={styles.questionText}>{q.label}</span>
          <span className={styles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        {stats.answers.length > 10 && (
          <input
            type="text"
            className={styles.textSearchInput}
            placeholder="Search answers..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        )}
        <div className={styles.textAnswers}>
          {displayAnswers.map((answer) => (
            <div
              key={answer.id}
              className={styles.textAnswer}
              onClick={() => onOpenResponse(answer.id)}
            >
              <p className={styles.textAnswerContent}>{answer.text}</p>
              <span className={styles.textAnswerMeta}>
                {answer.school || "School not given"} · {answer.role || "Role not given"} · {formatRelativeDate(answer.submittedAt)}
              </span>
            </div>
          ))}
        </div>
        {filteredAnswers.length > 10 && !showAll && (
          <button
            type="button"
            className={styles.showAllBtn}
            onClick={() => setShowAll(true)}
          >
            Show all {filteredAnswers.length}
          </button>
        )}
        {showAll && filteredAnswers.length > 10 && (
          <button
            type="button"
            className={styles.showAllBtn}
            onClick={() => setShowAll(false)}
          >
            Show fewer
          </button>
        )}
      </div>
    );
  }

  // Consent question - skip display
  if (q.type === "consent") {
    return null;
  }

  return null;
}

// Responses Tab Component
function ResponsesTab({
  send,
  visibleResponses,
  hasMore,
  searchQuery,
  setSearchQuery,
  schoolFilter,
  setSchoolFilter,
  setVisibleCount,
  onOpenResponse,
}) {
  return (
    <div className={styles.responsesCard}>
      <div className={styles.searchRow}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search what people wrote"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <select
          className={styles.schoolSelect}
          value={schoolFilter}
          onChange={(e) => setSchoolFilter(e.target.value)}
        >
          <option value="">All schools</option>
          {send.schools.map((school) => (
            <option key={school} value={school}>{school}</option>
          ))}
        </select>
      </div>

      <div className={styles.responsesList}>
        {visibleResponses.map((response) => (
          <ResponseRow
            key={response.id}
            response={response}
            onClick={() => onOpenResponse(response.id)}
          />
        ))}

        {visibleResponses.length === 0 && (
          <div className={styles.noResults}>
            No responses match your search.
          </div>
        )}
      </div>

      {hasMore && (
        <button
          type="button"
          className={styles.showMoreBtn}
          onClick={() => setVisibleCount((c) => c + 20)}
        >
          Show more
        </button>
      )}
    </div>
  );
}

// Response Detail Panel Component
function ResponseDetailPanel({
  response,
  survey,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onClose,
  hasPrev,
  hasNext,
}) {
  const answers = response.answers || {};

  return (
    <div className={styles.detailOverlay} onClick={onClose}>
      <div className={styles.detailPanel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.detailHeader}>
          <div className={styles.detailHeaderLeft}>
            <button
              type="button"
              className={styles.detailBackBtn}
              onClick={onClose}
            >
              ← Back to all responses
            </button>
          </div>
          <div className={styles.detailNav}>
            <button
              type="button"
              className={styles.detailNavBtn}
              onClick={onPrev}
              disabled={!hasPrev}
            >
              ← Prev
            </button>
            <span className={styles.detailNavCount}>
              Response {currentIndex + 1} of {totalCount}
            </span>
            <button
              type="button"
              className={styles.detailNavBtn}
              onClick={onNext}
              disabled={!hasNext}
            >
              Next →
            </button>
          </div>
        </div>

        <div className={styles.detailContent}>
          <div className={styles.detailMeta}>
            <h2>{response.school || "School not given"}</h2>
            <p>
              {answers.role || "Role not given"} · {answers.name || "Anonymous"} · {formatFullDateTime(response.submitted_at)}
            </p>
          </div>

          {(survey.sections || []).map((section) => (
            <div key={section.title} className={styles.detailSection}>
              <h3>{section.title}</h3>
              {section.questions.map((q) => {
                const value = answers[q.id];
                let displayValue = null;

                if (q.type === "grid" && answers.ratings) {
                  return (
                    <div key={q.id} className={styles.detailAnswer}>
                      <small>{q.label}</small>
                      <span>
                        {q.rows.map((row) => {
                          const rowVal = answers.ratings[row];
                          return rowVal !== undefined ? `${row}: ${rowVal}/5` : null;
                        }).filter(Boolean).join(", ") || <span className={styles.noAnswer}>No answer</span>}
                      </span>
                    </div>
                  );
                }

                if (value === undefined || value === null || value === "") {
                  displayValue = <span className={styles.noAnswer}>No answer</span>;
                } else if (q.type === "stars") {
                  displayValue = `${value} of 5 stars`;
                } else if (q.type === "scale") {
                  displayValue = `${value} out of ${q.max}`;
                } else if (q.type === "checkboxes" && Array.isArray(value)) {
                  displayValue = value.join(", ");
                } else if (q.type === "consent") {
                  displayValue = value ? "Yes" : "No";
                } else if (q.type === "long" || q.type === "short") {
                  displayValue = <span className={styles.longAnswer}>{value}</span>;
                } else {
                  displayValue = String(value);
                }

                return (
                  <div key={q.id} className={styles.detailAnswer}>
                    <small>{q.label}</small>
                    <span>{displayValue}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Mobile bottom nav */}
        <div className={styles.detailBottomNav}>
          <button
            type="button"
            className={styles.detailNavBtn}
            onClick={onPrev}
            disabled={!hasPrev}
          >
            ← Previous
          </button>
          <button
            type="button"
            className={styles.detailNavBtn}
            onClick={onNext}
            disabled={!hasNext}
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}

function ResponseRow({ response, onClick }) {
  const answers = response.answers || {};

  // Get stars display
  const overallStars = typeof answers.overall === "number" ? answers.overall : null;

  // Get answer chips (recommend, attendance, confidence)
  const chips = [];
  if (typeof answers.recommend === "number") {
    chips.push(`Recommend ${answers.recommend}`);
  }
  if (answers.attendance) {
    const attendanceMap = {
      "Gone up a lot": "Attendance up a lot",
      "Gone up a little": "Attendance up a little",
      "Stayed the same": "Attendance same",
      "Not sure": "Attendance unsure",
      "I'm not sure": "Attendance unsure",
    };
    chips.push(attendanceMap[answers.attendance] || answers.attendance);
  }
  if (answers.confidence) {
    const confidenceMap = {
      "Yes, a lot": "Confidence: yes, a lot",
      "A little": "Confidence: a little",
      "Not really": "Confidence: not really",
      "Not sure": "Confidence: unsure",
      "I'm not sure": "Confidence: unsure",
    };
    chips.push(confidenceMap[answers.confidence] || answers.confidence);
  }

  // Get quote (story first, then other long text, then enjoyed)
  let quote = answers.story?.trim() || answers.improve?.trim() || answers.enjoyed?.trim() || answers.bring_next?.trim() || answers.anything_else?.trim() || "";
  if (quote.length > 150) {
    quote = quote.substring(0, 150) + "...";
  }

  return (
    <div className={styles.responseRow} onClick={onClick} style={{ cursor: "pointer" }}>
      <div className={styles.responseTop}>
        <div className={styles.responseWho}>
          {response.school || "Anonymous"}
          <span>
            {answers.role ? `${answers.role} · ` : ""}
            {formatRelativeDate(response.submitted_at)}
          </span>
        </div>
        {overallStars !== null && (
          <span className={styles.responseStars}>
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} style={{ opacity: i < overallStars ? 1 : 0.3 }}>&#9733;</span>
            ))}
          </span>
        )}
      </div>

      {chips.length > 0 && (
        <div className={styles.responseChips}>
          {chips.slice(0, 3).map((chip, i) => (
            <span key={i} className={styles.chip}>{chip}</span>
          ))}
        </div>
      )}

      {quote && (
        <p className={styles.responseQuote}>&ldquo;{quote}&rdquo;</p>
      )}

      <span className={styles.toggleBtn}>
        See all answers &rsaquo;
      </span>
    </div>
  );
}

function EditSchoolsModal({ survey, send, onClose }) {
  const [selectedSchools, setSelectedSchools] = useState(send.schools);
  const [otherSchools, setOtherSchools] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSchoolToggle = (school) => {
    setSelectedSchools((prev) =>
      prev.includes(school)
        ? prev.filter((s) => s !== school)
        : [...prev, school]
    );
  };

  const handleSubmit = async () => {
    const otherList = otherSchools
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const allSchools = [...selectedSchools, ...otherList];

    if (allSchools.length === 0) {
      setError("Please select at least one school.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/surveys/${survey.slug}/sends/${send.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schools: allSchools }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update");
      }

      window.location.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`${sharedStyles.scrim} ${sharedStyles.open}`} onClick={onClose}>
      <div className={sharedStyles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={sharedStyles.modalHeader}>
          <h2>Edit schools</h2>
          <div className={sharedStyles.sub}>{send.districtName}</div>
        </div>

        <div className={sharedStyles.modalBody}>
          <div className={sharedStyles.formGroup}>
            <label className={sharedStyles.formLabel}>Schools on this link</label>
            <div className={sharedStyles.checks}>
              {send.schools.map((school) => (
                <label key={school} className={sharedStyles.checkLabel}>
                  <input
                    type="checkbox"
                    checked={selectedSchools.includes(school)}
                    onChange={() => handleSchoolToggle(school)}
                  />
                  {school}
                </label>
              ))}
            </div>

            <p className={sharedStyles.formNote}>
              Add more schools:
            </p>
            <textarea
              className={sharedStyles.textarea}
              placeholder="Other schools, one per line"
              value={otherSchools}
              onChange={(e) => setOtherSchools(e.target.value)}
            />
          </div>

          {error && (
            <p style={{ color: "#c00", fontSize: 14, marginTop: 12 }}>{error}</p>
          )}
        </div>

        <div className={sharedStyles.modalFooter}>
          <button type="button" className={sharedStyles.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={sharedStyles.btnPrimary}
            disabled={loading}
            onClick={handleSubmit}
          >
            {loading ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
