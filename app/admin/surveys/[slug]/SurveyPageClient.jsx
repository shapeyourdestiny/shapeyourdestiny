"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { exportSurveyToCSV } from "@/lib/surveys/queries";
import styles from "../page.module.css";
import districtStyles from "./[district]/district.module.css";

const ChevronIcon = () => (
  <svg className={styles.chevron} viewBox="0 0 24 24" fill="none" stroke="#5A6385" strokeWidth="2" strokeLinecap="round">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

const DistrictIcon = () => (
  <svg className={styles.districtIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6M2 10l10-6 10 6" />
  </svg>
);

function formatDate(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M3 21v-5h5" />
  </svg>
);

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

export default function SurveyPageClient({ survey, sends, allDistricts, totalResponses, responses }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [showSendModal, setShowSendModal] = useState(false);
  const [editingSend, setEditingSend] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);

  // Tab and filter state from URL
  const tab = searchParams.get("tab") || "districts";
  const districtFilter = searchParams.get("district") || "";

  // Sync selectedResponseId with URL param
  const responseIdFromUrl = searchParams.get("r");
  const selectedResponseId = responseIdFromUrl || null;

  // Open send modal if ?send=1 in URL
  const shouldOpenSend = searchParams.get("send") === "1";
  useEffect(() => {
    if (shouldOpenSend) {
      // Use setTimeout to avoid synchronous setState in effect
      const timer = setTimeout(() => {
        setShowSendModal(true);
        router.replace(`/admin/surveys/${survey.slug}`, { scroll: false });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [shouldOpenSend, router, survey.slug]);

  // Update tab in URL
  const setTab = useCallback((newTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newTab === "districts") {
      params.delete("tab");
    } else {
      params.set("tab", newTab);
    }
    params.delete("r");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // Update district filter in URL
  const setDistrictFilter = useCallback((districtId) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!districtId) {
      params.delete("district");
    } else {
      params.set("district", districtId);
    }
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

  // Filter responses by district
  const filteredResponses = useMemo(() => {
    let filtered = responses || [];
    if (districtFilter) {
      filtered = filtered.filter((r) => r.district_id === districtFilter);
    }
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((r) => {
        const answers = r.answers || {};
        for (const [_key, value] of Object.entries(answers)) {
          if (typeof value === "string" && value.toLowerCase().includes(query)) {
            return true;
          }
        }
        return false;
      });
    }
    return filtered;
  }, [responses, districtFilter, searchQuery]);

  const visibleResponses = filteredResponses.slice(0, visibleCount);
  const hasMore = filteredResponses.length > visibleCount;

  // Find current response index for navigation
  const currentResponseIndex = useMemo(() => {
    if (!selectedResponseId) return -1;
    return filteredResponses.findIndex(r => r.id === selectedResponseId);
  }, [selectedResponseId, filteredResponses]);

  const selectedResponse = useMemo(() => {
    if (!selectedResponseId) return null;
    return (responses || []).find(r => r.id === selectedResponseId);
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

  // Arrow key navigation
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

  // Get unique districts from sends for filter
  const districtOptions = useMemo(() => {
    return sends.map(s => ({
      id: s.districtId,
      name: s.districtName,
    }));
  }, [sends]);

  // Export CSV
  const handleExportCSV = () => {
    const csv = exportSurveyToCSV(filteredResponses, survey);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const periodPart = survey.period ? `-${survey.period.replace(/[^a-zA-Z0-9]/g, "-")}` : "";
    const districtPart = districtFilter ? `-${districtFilter}` : "-all";
    a.download = `${survey.slug}${periodPart}${districtPart}-responses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Print handler
  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async (e, linkSlug) => {
    e.stopPropagation();
    const url = `${window.location.origin}/survey/${survey.slug}/${linkSlug}`;
    await navigator.clipboard.writeText(url);
    // Show brief feedback
    const btn = e.currentTarget;
    const originalText = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => {
      btn.textContent = originalText;
    }, 1500);
  };

  const handleDistrictClick = (send) => {
    router.push(`/admin/surveys/${survey.slug}/${send.linkSlug}`);
  };

  const handleOpenSend = (existingSend = null) => {
    setEditingSend(existingSend);
    setShowSendModal(true);
  };

  const handleDelete = async (e, send) => {
    e.stopPropagation();
    if (!confirm(`Delete survey link for ${send.districtName}? This cannot be undone.`)) {
      return;
    }

    setDeletingId(send.id);
    try {
      const res = await fetch(`/api/admin/surveys/${survey.slug}/sends/${send.id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }

      window.location.reload();
    } catch (err) {
      alert(err.message);
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className={styles.crumb}>
        <Link href="/admin/surveys">Surveys</Link> &rsaquo;
      </div>

      <div className={styles.header}>
        <div>
          <h1>
            {survey.title}
            {survey.period && <span className={styles.period}>{survey.period}</span>}
          </h1>
          <div className={styles.sub}>
            {sends.length > 0
              ? `Sent to ${sends.length} ${sends.length === 1 ? "district" : "districts"} · ${totalResponses} ${totalResponses === 1 ? "response" : "responses"}`
              : "Not sent yet"}
          </div>
        </div>
        <div className={styles.headerButtons}>
          <a
            href={`/survey/${survey.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.btnGhost} ${styles.btnSm}`}
          >
            Preview
          </a>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => handleOpenSend()}
          >
            Send to a district
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className={districtStyles.tabs}>
        <button
          type="button"
          className={`${districtStyles.tab} ${tab === "districts" ? districtStyles.tabActive : ""}`}
          onClick={() => setTab("districts")}
        >
          Districts
        </button>
        <button
          type="button"
          className={`${districtStyles.tab} ${tab === "summary" ? districtStyles.tabActive : ""}`}
          onClick={() => setTab("summary")}
        >
          Summary
        </button>
        <button
          type="button"
          className={`${districtStyles.tab} ${tab === "responses" ? districtStyles.tabActive : ""}`}
          onClick={() => setTab("responses")}
        >
          Responses <span className={districtStyles.tabCount}>{filteredResponses.length}</span>
        </button>
        {(tab === "summary" || tab === "responses") && (
          <>
            <select
              className={styles.districtFilter}
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
            >
              <option value="">All districts</option>
              {districtOptions.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            {tab === "responses" && (
              <button
                type="button"
                className={`${styles.btnGhost} ${styles.btnSm}`}
                onClick={handleExportCSV}
                style={{ marginLeft: "auto" }}
              >
                Export CSV
              </button>
            )}
            {tab === "summary" && (
              <button
                type="button"
                className={`${styles.btnGhost} ${styles.btnSm} ${districtStyles.printBtn}`}
                onClick={handlePrint}
              >
                Print
              </button>
            )}
          </>
        )}
      </div>

      {/* Districts Tab */}
      {tab === "districts" && (
        <div className={styles.listCard}>
          {sends.length > 0 ? (
            sends.map((send) => (
              <div
                key={send.id}
                className={styles.districtItem}
                onClick={() => handleDistrictClick(send)}
              >
                <div className={styles.itemMain}>
                  <b>
                    <DistrictIcon />
                    {send.districtName}
                  </b>
                  <small>
                    {send.schools.length} {send.schools.length === 1 ? "school" : "schools"} · sent {formatDate(send.createdAt)}
                  </small>
                </div>

                <div className={styles.itemStat}>
                  <span className={styles.num}>{send.responseCount}</span>
                  <small>responses</small>
                </div>

                <div className={styles.itemStat}>
                  {send.avgOverall !== null && send.avgOverall !== undefined ? (
                    <>
                      <span className={styles.num}>
                        {send.avgOverall}
                        <span className={styles.stars}>&#9733;</span>
                      </span>
                      <small>overall</small>
                    </>
                  ) : (
                    <>
                      <span className={styles.num}>-</span>
                      <small>overall</small>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  className={`${styles.btnGhost} ${styles.btnSm} ${styles.copyBtn}`}
                  onClick={(e) => handleCopyLink(e, send.linkSlug)}
                >
                  Copy link
                </button>

                <button
                  type="button"
                  className={`${styles.btnGhost} ${styles.btnSm} ${styles.deleteBtn}`}
                  onClick={(e) => handleDelete(e, send)}
                  disabled={deletingId === send.id}
                  title="Delete this survey link"
                >
                  <TrashIcon />
                </button>

                <ChevronIcon />
              </div>
            ))
          ) : (
            <div className={styles.empty}>
              <p>Not sent to any districts yet.</p>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => handleOpenSend()}
              >
                Send to a district
              </button>
            </div>
          )}
        </div>
      )}

      {/* Summary Tab */}
      {tab === "summary" && (
        <SurveyPageSummary
          survey={survey}
          responses={filteredResponses}
          onOpenResponse={openResponse}
        />
      )}

      {/* Responses Tab */}
      {tab === "responses" && (
        <SurveyPageResponses
          visibleResponses={visibleResponses}
          hasMore={hasMore}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          setVisibleCount={setVisibleCount}
          onOpenResponse={openResponse}
          showDistrict={!districtFilter}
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

      {showSendModal && (
        <SendModal
          survey={survey}
          sends={sends}
          allDistricts={allDistricts}
          editingSend={editingSend}
          onClose={() => {
            setShowSendModal(false);
            setEditingSend(null);
          }}
        />
      )}
    </>
  );
}

// Summary Component for Survey Page
function SurveyPageSummary({ survey, responses, onOpenResponse }) {
  // Build stats per question
  const questionStats = useMemo(() => {
    const qStats = {};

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
            district: response.districts?.name,
            submittedAt: response.submitted_at,
          });
        }
      }
    }

    return qStats;
  }, [survey.sections, responses]);

  // Calculate overall stats
  const overallStats = useMemo(() => {
    let overallSum = 0;
    let overallCount = 0;
    let recommendSum = 0;
    let recommendCount = 0;

    for (const response of responses) {
      const answers = response.answers || {};
      if (typeof answers.overall === "number") {
        overallSum += answers.overall;
        overallCount++;
      }
      if (typeof answers.recommend === "number") {
        recommendSum += answers.recommend;
        recommendCount++;
      }
    }

    return {
      totalResponses: responses.length,
      avgOverall: overallCount > 0 ? parseFloat((overallSum / overallCount).toFixed(1)) : null,
      avgRecommend: recommendCount > 0 ? parseFloat((recommendSum / recommendCount).toFixed(1)) : null,
    };
  }, [responses]);

  return (
    <div className={districtStyles.summaryTab}>
      {/* Averages Card */}
      <div className={districtStyles.avgCard}>
        <div className={districtStyles.avgTop}>
          <div className={districtStyles.avgItem}>
            <small>Responses</small>
            <b>{overallStats.totalResponses}</b>
          </div>
          {overallStats.avgOverall !== null && (
            <div className={districtStyles.avgItem}>
              <small>Overall</small>
              <b>{overallStats.avgOverall} <span className={districtStyles.star}>&#9733;</span></b>
            </div>
          )}
          {overallStats.avgRecommend !== null && (
            <div className={districtStyles.avgItem}>
              <small>Would recommend</small>
              <b>{overallStats.avgRecommend}<span className={districtStyles.muted}> / 10</span></b>
            </div>
          )}
        </div>
      </div>

      {/* Question Cards by Section */}
      {(survey.sections || []).map((section) => (
        <div key={section.title} className={districtStyles.summarySection}>
          <h3 className={districtStyles.sectionTitle}>{section.title}</h3>
          {section.questions.map((q) => (
            <SurveyQuestionCard
              key={q.id}
              question={q}
              stats={questionStats[q.id]}
              onOpenResponse={onOpenResponse}
              showDistrict={true}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// Question Card Component
function SurveyQuestionCard({ question: q, stats, onOpenResponse, showDistrict }) {
  const [showAll, setShowAll] = useState(false);
  const [searchText, setSearchText] = useState("");

  if (!stats || stats.totalAnswered === 0) {
    return (
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>0 answered</span>
        </div>
        <div className={districtStyles.noAnswers}>No answers yet</div>
      </div>
    );
  }

  // Choice / Dropdown question
  if (q.type === "choice" || q.type === "dropdown") {
    const sortedOptions = [...q.options];
    const notSureIndex = sortedOptions.indexOf("I'm not sure");
    if (notSureIndex > -1) {
      sortedOptions.splice(notSureIndex, 1);
      sortedOptions.push("I'm not sure");
    }

    return (
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={districtStyles.optionBars}>
          {sortedOptions.map((opt) => {
            const count = stats.optionCounts[opt] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;
            const isNotSure = opt === "I'm not sure";

            return (
              <div key={opt} className={`${districtStyles.optionRow} ${isNotSure ? districtStyles.optionRowMuted : ""}`}>
                <div className={districtStyles.optionLabel}>{opt}</div>
                <div className={districtStyles.optionBarTrack}>
                  <div
                    className={`${districtStyles.optionBar} ${isNotSure ? districtStyles.optionBarMuted : ""}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className={districtStyles.optionStats}>
                  <span className={districtStyles.optionCount}>{count}</span>
                  <span className={districtStyles.optionPercent}>{percent}%</span>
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
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <p className={districtStyles.checkboxNote}>People could pick more than one.</p>
        <div className={districtStyles.optionBars}>
          {sortedOptions.map((opt) => {
            const count = stats.optionCounts[opt] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;

            return (
              <div key={opt} className={districtStyles.optionRow}>
                <div className={districtStyles.optionLabel}>{opt}</div>
                <div className={districtStyles.optionBarTrack}>
                  <div className={districtStyles.optionBar} style={{ width: `${percent}%` }} />
                </div>
                <div className={districtStyles.optionStats}>
                  <span className={districtStyles.optionCount}>{count}</span>
                  <span className={districtStyles.optionPercent}>{percent}%</span>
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
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={districtStyles.starsAvg}>
          <span className={districtStyles.starsAvgNum}>{avg}</span>
          <span className={districtStyles.starsAvgLabel}>out of 5</span>
        </div>
        <div className={districtStyles.starsDistribution}>
          {[5, 4, 3, 2, 1].map((star) => {
            const count = stats.distribution[star] || 0;
            const percent = stats.totalAnswered > 0 ? Math.round((count / stats.totalAnswered) * 100) : 0;

            return (
              <div key={star} className={districtStyles.starRow}>
                <span className={districtStyles.starLabel}>{star} ★</span>
                <div className={districtStyles.starBarTrack}>
                  <div className={districtStyles.starBar} style={{ width: `${percent}%` }} />
                </div>
                <span className={districtStyles.starCount}>{count}</span>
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
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={districtStyles.ratingRows}>
          {rowAverages.map((item) => (
            <div key={item.row} className={districtStyles.ratingRow}>
              <span>{item.row}</span>
              <div className={districtStyles.ratingTrack}>
                <div
                  className={districtStyles.ratingBar}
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
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        <div className={districtStyles.scaleAvg}>
          <span className={districtStyles.scaleAvgNum}>{avg}</span>
          <span className={districtStyles.scaleAvgLabel}>average ({q.minLabel} to {q.maxLabel})</span>
        </div>
        <div className={districtStyles.scaleChart}>
          {Object.entries(stats.distribution)
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([value, count]) => {
              const height = maxValue > 0 ? Math.round((count / maxValue) * 100) : 0;

              return (
                <div key={value} className={districtStyles.scaleColumn}>
                  <div className={districtStyles.scaleBarWrap}>
                    <div
                      className={districtStyles.scaleBar}
                      style={{ height: `${Math.max(height, 4)}%` }}
                    />
                  </div>
                  <span className={districtStyles.scaleValue}>{value}</span>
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
      <div className={districtStyles.questionCard}>
        <div className={districtStyles.questionCardHeader}>
          <span className={districtStyles.questionText}>{q.label}</span>
          <span className={districtStyles.answerCount}>{stats.totalAnswered} answered</span>
        </div>
        {stats.answers.length > 10 && (
          <input
            type="text"
            className={districtStyles.textSearchInput}
            placeholder="Search answers..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        )}
        <div className={districtStyles.textAnswers}>
          {displayAnswers.map((answer) => (
            <div
              key={answer.id}
              className={districtStyles.textAnswer}
              onClick={() => onOpenResponse(answer.id)}
            >
              <p className={districtStyles.textAnswerContent}>{answer.text}</p>
              <span className={districtStyles.textAnswerMeta}>
                {answer.school || "School not given"}
                {showDistrict && answer.district ? ` · ${answer.district}` : ""}
                {" · "}{answer.role || "Role not given"} · {formatRelativeDate(answer.submittedAt)}
              </span>
            </div>
          ))}
        </div>
        {filteredAnswers.length > 10 && !showAll && (
          <button
            type="button"
            className={districtStyles.showAllBtn}
            onClick={() => setShowAll(true)}
          >
            Show all {filteredAnswers.length}
          </button>
        )}
        {showAll && filteredAnswers.length > 10 && (
          <button
            type="button"
            className={districtStyles.showAllBtn}
            onClick={() => setShowAll(false)}
          >
            Show fewer
          </button>
        )}
      </div>
    );
  }

  if (q.type === "consent") {
    return null;
  }

  return null;
}

// Responses Component for Survey Page
function SurveyPageResponses({
  visibleResponses,
  hasMore,
  searchQuery,
  setSearchQuery,
  setVisibleCount,
  onOpenResponse,
  showDistrict,
}) {
  return (
    <div className={districtStyles.responsesCard}>
      <div className={districtStyles.searchRow}>
        <input
          type="text"
          className={districtStyles.searchInput}
          placeholder="Search what people wrote"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className={districtStyles.responsesList}>
        {visibleResponses.map((response) => (
          <SurveyResponseRow
            key={response.id}
            response={response}
            onClick={() => onOpenResponse(response.id)}
            showDistrict={showDistrict}
          />
        ))}

        {visibleResponses.length === 0 && (
          <div className={districtStyles.noResults}>
            No responses match your search.
          </div>
        )}
      </div>

      {hasMore && (
        <button
          type="button"
          className={districtStyles.showMoreBtn}
          onClick={() => setVisibleCount((c) => c + 20)}
        >
          Show more
        </button>
      )}
    </div>
  );
}

// Response Row for Survey Page
function SurveyResponseRow({ response, onClick, showDistrict }) {
  const answers = response.answers || {};
  const overallStars = typeof answers.overall === "number" ? answers.overall : null;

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

  let quote = answers.story?.trim() || answers.improve?.trim() || answers.enjoyed?.trim() || "";
  if (quote.length > 150) {
    quote = quote.substring(0, 150) + "...";
  }

  return (
    <div className={districtStyles.responseRow} onClick={onClick} style={{ cursor: "pointer" }}>
      <div className={districtStyles.responseTop}>
        <div className={districtStyles.responseWho}>
          {response.school || "Anonymous"}
          <span>
            {showDistrict && response.districts?.name ? `${response.districts.name} · ` : ""}
            {answers.role ? `${answers.role} · ` : ""}
            {formatRelativeDate(response.submitted_at)}
          </span>
        </div>
        {overallStars !== null && (
          <span className={districtStyles.responseStars}>
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} style={{ opacity: i < overallStars ? 1 : 0.3 }}>&#9733;</span>
            ))}
          </span>
        )}
      </div>

      {chips.length > 0 && (
        <div className={districtStyles.responseChips}>
          {chips.slice(0, 3).map((chip, i) => (
            <span key={i} className={districtStyles.chip}>{chip}</span>
          ))}
        </div>
      )}

      {quote && (
        <p className={districtStyles.responseQuote}>&ldquo;{quote}&rdquo;</p>
      )}

      <span className={districtStyles.toggleBtn}>
        See all answers &rsaquo;
      </span>
    </div>
  );
}

// Response Detail Panel for Survey Page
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
    <div className={districtStyles.detailOverlay} onClick={onClose}>
      <div className={districtStyles.detailPanel} onClick={(e) => e.stopPropagation()}>
        <div className={districtStyles.detailHeader}>
          <div className={districtStyles.detailHeaderLeft}>
            <button
              type="button"
              className={districtStyles.detailBackBtn}
              onClick={onClose}
            >
              ← Back to all responses
            </button>
          </div>
          <div className={districtStyles.detailNav}>
            <button
              type="button"
              className={districtStyles.detailNavBtn}
              onClick={onPrev}
              disabled={!hasPrev}
            >
              ← Prev
            </button>
            <span className={districtStyles.detailNavCount}>
              Response {currentIndex + 1} of {totalCount}
            </span>
            <button
              type="button"
              className={districtStyles.detailNavBtn}
              onClick={onNext}
              disabled={!hasNext}
            >
              Next →
            </button>
          </div>
        </div>

        <div className={districtStyles.detailContent}>
          <div className={districtStyles.detailMeta}>
            <h2>{response.school || "School not given"}</h2>
            <p>
              {response.districts?.name ? `${response.districts.name} · ` : ""}
              {answers.role || "Role not given"} · {answers.name || "Anonymous"} · {formatFullDateTime(response.submitted_at)}
            </p>
          </div>

          {(survey.sections || []).map((section) => (
            <div key={section.title} className={districtStyles.detailSection}>
              <h3>{section.title}</h3>
              {section.questions.map((q) => {
                const value = answers[q.id];
                let displayValue = null;

                if (q.type === "grid" && answers.ratings) {
                  return (
                    <div key={q.id} className={districtStyles.detailAnswer}>
                      <small>{q.label}</small>
                      <span>
                        {q.rows.map((row) => {
                          const rowVal = answers.ratings[row];
                          return rowVal !== undefined ? `${row}: ${rowVal}/5` : null;
                        }).filter(Boolean).join(", ") || <span className={districtStyles.noAnswer}>No answer</span>}
                      </span>
                    </div>
                  );
                }

                if (value === undefined || value === null || value === "") {
                  displayValue = <span className={districtStyles.noAnswer}>No answer</span>;
                } else if (q.type === "stars") {
                  displayValue = `${value} of 5 stars`;
                } else if (q.type === "scale") {
                  displayValue = `${value} out of ${q.max}`;
                } else if (q.type === "checkboxes" && Array.isArray(value)) {
                  displayValue = value.join(", ");
                } else if (q.type === "consent") {
                  displayValue = value ? "Yes" : "No";
                } else if (q.type === "long" || q.type === "short") {
                  displayValue = <span className={districtStyles.longAnswer}>{value}</span>;
                } else {
                  displayValue = String(value);
                }

                return (
                  <div key={q.id} className={districtStyles.detailAnswer}>
                    <small>{q.label}</small>
                    <span>{displayValue}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className={districtStyles.detailBottomNav}>
          <button
            type="button"
            className={districtStyles.detailNavBtn}
            onClick={onPrev}
            disabled={!hasPrev}
          >
            ← Previous
          </button>
          <button
            type="button"
            className={districtStyles.detailNavBtn}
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

function SendModal({ survey, sends, allDistricts, editingSend, onClose }) {
  const [step, setStep] = useState("form"); // form | done
  const [selectedDistrictId, setSelectedDistrictId] = useState(editingSend?.districtId || "");
  const [selectedSchools, setSelectedSchools] = useState(editingSend?.schools || []);
  const [otherSchools, setOtherSchools] = useState("");
  const [districtSchools, setDistrictSchools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [createdLink, setCreatedLink] = useState(null);
  const [error, setError] = useState(null);

  // Districts that already have a send (can't create new)
  const sentDistrictIds = new Set(sends.map((s) => s.districtId));

  // If editing, we're updating an existing send
  const isEditing = !!editingSend;

  // Fetch schools when district changes
  useEffect(() => {
    if (!selectedDistrictId || isEditing) {
      return;
    }

    let cancelled = false;

    // Start loading and fetch schools
    const fetchSchools = async () => {
      setLoadingSchools(true);
      try {
        const res = await fetch(`/api/admin/districts/${selectedDistrictId}/schools`);
        const data = await res.json();
        if (cancelled) return;
        const schools = data.schools || [];
        setDistrictSchools(schools);
        // Select all by default
        setSelectedSchools(schools.map((s) => s.name));
      } catch (err) {
        if (cancelled) return;
        console.error("Failed to fetch schools:", err);
        setDistrictSchools([]);
      } finally {
        if (!cancelled) setLoadingSchools(false);
      }
    };

    // Use setTimeout to avoid synchronous setState in effect
    const timer = setTimeout(fetchSchools, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedDistrictId, isEditing]);

  // Refresh schools from database (for editing)
  const handleRefreshSchools = async () => {
    if (!selectedDistrictId) return;

    setLoadingSchools(true);
    try {
      const res = await fetch(`/api/admin/districts/${selectedDistrictId}/schools`);
      const data = await res.json();
      const schools = data.schools || [];
      setDistrictSchools(schools);
      // Select all fetched schools
      setSelectedSchools(schools.map((s) => s.name));
    } catch (err) {
      console.error("Failed to fetch schools:", err);
    } finally {
      setLoadingSchools(false);
    }
  };

  const handleDistrictChange = (e) => {
    const districtId = e.target.value;

    // Check if this district already has a send
    const existingSend = sends.find((s) => s.districtId === districtId);
    if (existingSend) {
      // Switch to edit mode for this send
      setSelectedDistrictId(districtId);
      setSelectedSchools(existingSend.schools);
      setDistrictSchools([]); // Will be populated from existing
      return;
    }

    setSelectedDistrictId(districtId);
  };

  const handleSchoolToggle = (schoolName) => {
    setSelectedSchools((prev) =>
      prev.includes(schoolName)
        ? prev.filter((s) => s !== schoolName)
        : [...prev, schoolName]
    );
  };

  const handleSubmit = async () => {
    // Combine selected schools with "other" schools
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
      const existingSend = sends.find((s) => s.districtId === selectedDistrictId);

      if (existingSend) {
        // Update existing send
        const res = await fetch(`/api/admin/surveys/${survey.slug}/sends/${existingSend.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schools: allSchools }),
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Failed to update");
        }

        await res.json();
        setCreatedLink(`${window.location.origin}/survey/${survey.slug}/${existingSend.linkSlug}`);
      } else {
        // Create new send
        const res = await fetch(`/api/admin/surveys/${survey.slug}/sends`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            districtId: selectedDistrictId,
            schools: allSchools,
          }),
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Failed to create");
        }

        const data = await res.json();
        setCreatedLink(`${window.location.origin}/survey/${survey.slug}/${data.send.link_slug}`);
      }

      setStep("done");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (createdLink) {
      await navigator.clipboard.writeText(createdLink);
    }
  };

  const handleClose = () => {
    if (step === "done") {
      // Reload the page to show updated sends
      window.location.reload();
    } else {
      onClose();
    }
  };

  const selectedDistrict = allDistricts.find((d) => d.id === selectedDistrictId);
  const existingSendForDistrict = sends.find((s) => s.districtId === selectedDistrictId);

  return (
    <div className={`${styles.scrim} ${styles.open}`} onClick={handleClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2>Send to a district</h2>
          <div className={styles.sub}>{survey.title}</div>
        </div>

        {step === "form" ? (
          <>
            <div className={styles.modalBody}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>District</label>
                <select
                  className={styles.select}
                  value={selectedDistrictId}
                  onChange={handleDistrictChange}
                  disabled={isEditing}
                >
                  <option value="">Select a district...</option>
                  {allDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {sentDistrictIds.has(d.id) ? " (already sent)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedDistrictId && (
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Schools on this link</label>

                  {loadingSchools ? (
                    <p className={styles.formNote}>Loading schools...</p>
                  ) : existingSendForDistrict && districtSchools.length === 0 ? (
                    // Editing existing - show current schools as checkboxes
                    <>
                      <div className={styles.checks}>
                        {existingSendForDistrict.schools.map((school) => (
                          <label key={school} className={styles.checkLabel}>
                            <input
                              type="checkbox"
                              checked={selectedSchools.includes(school)}
                              onChange={() => handleSchoolToggle(school)}
                            />
                            {school}
                          </label>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={`${styles.btnGhost} ${styles.btnSm}`}
                        onClick={handleRefreshSchools}
                        style={{ marginTop: 8 }}
                      >
                        <RefreshIcon /> Refresh schools from database
                      </button>
                    </>
                  ) : districtSchools.length > 0 ? (
                    <div className={styles.checks}>
                      {districtSchools.map((school) => (
                        <label key={school.id} className={styles.checkLabel}>
                          <input
                            type="checkbox"
                            checked={selectedSchools.includes(school.name)}
                            onChange={() => handleSchoolToggle(school.name)}
                          />
                          {school.name}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.formNote}>No schools found for this district.</p>
                  )}

                  <p className={styles.formNote}>
                    Pick the schools to include. Add schools we don&apos;t work with yet:
                  </p>
                  <textarea
                    className={styles.textarea}
                    placeholder="Other schools, one per line"
                    value={otherSchools}
                    onChange={(e) => setOtherSchools(e.target.value)}
                  />
                </div>
              )}

              {error && (
                <p style={{ color: "#c00", fontSize: 14, marginTop: 12 }}>{error}</p>
              )}
            </div>

            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnGhost} onClick={handleClose}>
                Close
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={!selectedDistrictId || loading}
                onClick={handleSubmit}
              >
                {loading
                  ? "Saving..."
                  : existingSendForDistrict
                  ? "Update link"
                  : "Create link"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.modalBody}>
              <div className={styles.linkResult}>
                <b>Link ready for {selectedDistrict?.name}</b>
                <div className={styles.linkRow}>
                  <span className={styles.linkUrl}>
                    {createdLink?.replace("https://", "").replace("http://", "")}
                  </span>
                  <button
                    type="button"
                    className={`${styles.btnPrimary} ${styles.btnSm}`}
                    onClick={handleCopyLink}
                  >
                    Copy link
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnGhost} onClick={handleClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
