"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createTodoAction,
  completeTodoAction,
  reopenTodoAction,
} from "@/lib/admin/todo-actions";
import styles from "./Dashboard.module.css";

// Icon components
const Icons = {
  plus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  person: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    </svg>
  ),
  megaphone: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 10v4h3l6 4V6L7 10z" />
    </svg>
  ),
  chevronLeft: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  ),
  chevronRight: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      <path d="M9 6l6 6-6 6" />
    </svg>
  ),
  swap: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 4l-3 3 3 3M4 7h12M17 20l3-3-3-3M20 17H8" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l9 16H3z" />
      <path d="M12 10v4M12 17h.01" />
    </svg>
  ),
  dollar: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  ),
  mail: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M22 6l-10 7L2 6" />
    </svg>
  ),
  document: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  ),
  calendar: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  ),
  flag: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 21V4h11l-2 4 2 4H5" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <path d="M5 12l5 5 9-10" />
    </svg>
  ),
};

const iconForType = {
  no_sub: Icons.swap,
  incident: Icons.alert,
  pay_rate: Icons.dollar,
  not_signed_in: Icons.person,
  needs_coach: Icons.person,
  drafts: Icons.calendar,
  applications: Icons.document,
  messages: Icons.mail,
};

function getInitials(name) {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function getAvatarColor(name) {
  const colors = ["#26408F", "#2A6470", "#3BB5E3", "#5BC25A", "#F29A4A", "#C9567A"];
  let hash = 0;
  for (let i = 0; i < (name || "").length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export default function DashboardClient({
  greeting,
  firstName,
  dateLabel,
  nextStartDate,
  weekData,
  appReminders,
  adminList,
  currentAdminId,
  teamTodos: initialTodos,
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [_weekOffset, setWeekOffset] = useState(0);
  const [todoTab, setTodoTab] = useState(currentAdminId);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoPriority, setNewTodoPriority] = useState("normal");
  const [newTodoAssignee, setNewTodoAssignee] = useState(currentAdminId);

  // Reorder admin list to put current admin first
  const orderedAdmins = [
    ...adminList.filter((a) => a.id === currentAdminId),
    ...adminList.filter((a) => a.id !== currentAdminId),
  ];

  // Filter todos by tab
  const getFilteredTodos = () => {
    if (todoTab === "all") return initialTodos;
    return initialTodos.filter((t) => t.assignee_id === todoTab);
  };

  const filteredTodos = getFilteredTodos();

  // Separate todos by status
  const openTodos = filteredTodos.filter((t) => !t.completed_at);
  const doneTodos = filteredTodos.filter((t) => t.completed_at);
  const highPriority = openTodos.filter((t) => t.priority === "high");
  const normalLow = openTodos.filter((t) => t.priority !== "high");

  // "You assigned" - only on your own tab
  const youAssigned =
    todoTab === currentAdminId
      ? initialTodos.filter(
          (t) => t.created_by === currentAdminId && t.assignee_id !== currentAdminId && !t.completed_at
        )
      : [];

  // Count per admin
  const countForAdmin = (adminId) => {
    return initialTodos.filter((t) => t.assignee_id === adminId && !t.completed_at).length;
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (!newTodoTitle.trim()) return;

    startTransition(async () => {
      await createTodoAction({
        title: newTodoTitle.trim(),
        priority: newTodoPriority,
        assigneeId: newTodoAssignee,
      });
      setNewTodoTitle("");
      setNewTodoPriority("normal");
      router.refresh();
    });
  };

  const handleToggleTodo = async (todo) => {
    startTransition(async () => {
      if (todo.completed_at) {
        await reopenTodoAction(todo.id);
      } else {
        await completeTodoAction(todo.id);
      }
      router.refresh();
    });
  };

  // Format date for display
  const formatDueDate = (date) => {
    if (!date) return "No date";
    const d = new Date(date + "T12:00:00");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return `Due ${weekdays[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
  };

  // Check if overdue
  const isOverdue = (date) => {
    if (!date) return false;
    const today = new Date();
    const dueDate = new Date(date + "T23:59:59");
    return dueDate < today;
  };

  // Before date label
  const beforeDateLabel = nextStartDate ? `Before ${nextStartDate}` : "Coming up";

  const hasUrgent = appReminders.urgent.length > 0;
  const hasBeforeDate = appReminders.beforeDate.length > 0;
  const hasWhenYouCan = appReminders.whenYouCan.length > 0;
  const hasAnyReminders = hasUrgent || hasBeforeDate || hasWhenYouCan;

  return (
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.greeting}>
            {greeting}, {firstName}
          </h1>
          <p className={styles.dateLine}>
            {dateLabel}
            {nextStartDate && <> · New classes start {nextStartDate}</>}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/admin/programs?action=addClass" className={styles.actionBtn}>
            {Icons.plus}
            Add class
          </Link>
          <Link href="/admin/instructors?action=addPerson" className={styles.actionBtn}>
            {Icons.person}
            Add person
          </Link>
          <Link href="/admin/updates?action=post" className={styles.actionBtn}>
            {Icons.megaphone}
            Post update
          </Link>
          <Link href="/admin/schedule?action=markOut" className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}>
            {Icons.plus}
            Mark someone out
          </Link>
        </div>
      </header>

      {/* This Week Card */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>This week</h3>
          <div className={styles.weekNav}>
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => setWeekOffset((w) => w - 1)}
            >
              {Icons.chevronLeft}
            </button>
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => setWeekOffset((w) => w + 1)}
            >
              {Icons.chevronRight}
            </button>
          </div>
          <Link href="/admin/schedule" className={styles.cardLink}>
            Schedule board
            {Icons.chevronRight}
          </Link>
        </div>

        <div className={styles.weekGrid}>
          {weekData.days.map((day) => (
            <div
              key={day.date}
              className={`${styles.dayCol} ${day.isToday ? styles.dayColToday : ""} ${day.isBreak ? styles.dayColBreak : ""}`}
            >
              <div className={styles.dayHeader}>
                <span className={styles.dayName}>{day.weekday}</span>
                <span className={styles.dayNum}>{day.dayNum}</span>
              </div>
              {!day.isBreak && day.sessions.length === 0 && (
                <span className={styles.noClasses}>No classes</span>
              )}
              {!day.isBreak &&
                day.sessions.slice(0, 4).map((session, sIdx) => (
                  <Link
                    key={sIdx}
                    href={`/admin/programs?class=${session.classId}`}
                    className={`${styles.sessionBlock} ${session.hasUncoveredAbsence ? styles.sessionBlockBad : ""}`}
                    style={{ backgroundColor: session.color }}
                  >
                    <span className={styles.sessionTime}>{session.time}</span>
                    <span className={styles.sessionSchool}>{session.schoolName}</span>
                    {session.hasUncoveredAbsence && (
                      <span className={styles.noSubPill}>No sub</span>
                    )}
                  </Link>
                ))}
              {!day.isBreak && day.sessions.length > 4 && (
                <span className={styles.moreClasses}>+{day.sessions.length - 4} more</span>
              )}
            </div>
          ))}
          {weekData.breakLabel && (
            <div
              className={styles.breakLabel}
              style={{
                left: `calc((100% / 7) * ${weekData.breakLabel.startIdx} + 10px)`,
                right: `calc((100% / 7) * ${6 - weekData.breakLabel.endIdx} + 10px)`,
              }}
            >
              {weekData.breakLabel.text}
            </div>
          )}
        </div>
      </section>

      {/* To Do Card */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>To do</h3>
          <span className={styles.cardHint}>From the app on the left, your team&apos;s on the right</span>
        </div>

        <div className={styles.todoGrid}>
          {/* Left: App Reminders */}
          <div className={styles.appReminders}>
            {!hasAnyReminders && (
              <p className={styles.caughtUp}>You&apos;re all caught up</p>
            )}

            {hasUrgent && (
              <div className={`${styles.reminderGroup} ${styles.reminderGroupRed}`}>
                <div className={styles.reminderGroupHeader}>
                  <i className={styles.dotRed} />
                  Urgent
                  <span className={styles.reminderCount}>{appReminders.urgent.length}</span>
                </div>
                {appReminders.urgent.map((item, idx) => (
                  <Link key={idx} href={item.href} className={styles.reminderRow}>
                    <span className={styles.reminderIcon}>{iconForType[item.type]}</span>
                    <div className={styles.reminderContent}>
                      <span className={styles.reminderTitle}>{item.title}</span>
                      <span className={styles.reminderMeta}>{item.meta}</span>
                    </div>
                    <span className={styles.reminderAction}>
                      {item.action}
                      {Icons.chevronRight}
                    </span>
                  </Link>
                ))}
              </div>
            )}

            {hasBeforeDate && (
              <div className={`${styles.reminderGroup} ${styles.reminderGroupOrange}`}>
                <div className={styles.reminderGroupHeader}>
                  <i className={styles.dotOrange} />
                  {beforeDateLabel}
                  <span className={styles.reminderCount}>{appReminders.beforeDate.length}</span>
                </div>
                {appReminders.beforeDate.map((item, idx) => (
                  <Link key={idx} href={item.href} className={styles.reminderRow}>
                    <span className={styles.reminderIcon}>{iconForType[item.type]}</span>
                    <div className={styles.reminderContent}>
                      <span className={styles.reminderTitle}>{item.title}</span>
                      <span className={styles.reminderMeta}>{item.meta}</span>
                    </div>
                    <span className={styles.reminderAction}>
                      {item.action}
                      {Icons.chevronRight}
                    </span>
                  </Link>
                ))}
              </div>
            )}

            {hasWhenYouCan && (
              <div className={`${styles.reminderGroup} ${styles.reminderGroupNavy}`}>
                <div className={styles.reminderGroupHeader}>
                  <i className={styles.dotNavy} />
                  When you can
                  <span className={styles.reminderCount}>{appReminders.whenYouCan.length}</span>
                </div>
                {appReminders.whenYouCan.map((item, idx) => (
                  <Link key={idx} href={item.href} className={styles.reminderRow}>
                    <span className={styles.reminderIcon}>{iconForType[item.type]}</span>
                    <div className={styles.reminderContent}>
                      <span className={styles.reminderTitle}>{item.title}</span>
                      <span className={styles.reminderMeta}>{item.meta}</span>
                    </div>
                    <span className={styles.reminderAction}>
                      {item.action}
                      {Icons.chevronRight}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right: Team To-dos */}
          <div className={styles.teamTodos}>
            <div className={styles.teamTodosHeader}>
              <h4 className={styles.teamTodosTitle}>Team to-dos</h4>
              <div className={styles.todoTabs}>
                {orderedAdmins.map((admin, idx) => (
                  <button
                    key={admin.id}
                    type="button"
                    className={`${styles.todoTab} ${todoTab === admin.id ? styles.todoTabActive : ""}`}
                    onClick={() => setTodoTab(admin.id)}
                  >
                    {idx === 0 ? "Mine" : admin.firstName}
                    <span className={todoTab === admin.id ? styles.todoTabCountActive : styles.todoTabCount}>
                      {countForAdmin(admin.id)}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`${styles.todoTab} ${todoTab === "all" ? styles.todoTabActive : ""}`}
                  onClick={() => setTodoTab("all")}
                >
                  All
                </button>
              </div>
            </div>

            {/* Add row */}
            <form className={styles.addTodoRow} onSubmit={handleAddTodo}>
              {Icons.plus}
              <input
                type="text"
                placeholder="Add a to-do"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                className={styles.addTodoInput}
              />
              <button
                type="button"
                className={styles.todoOption}
                onClick={() => {
                  const admins = orderedAdmins.map((a) => a.id);
                  const idx = admins.indexOf(newTodoAssignee);
                  setNewTodoAssignee(admins[(idx + 1) % admins.length]);
                }}
              >
                {Icons.person}
                For: {orderedAdmins.find((a) => a.id === newTodoAssignee)?.firstName || "Me"}
              </button>
              <button
                type="button"
                className={styles.todoOption}
                onClick={() => {
                  const priorities = ["normal", "high", "low"];
                  const idx = priorities.indexOf(newTodoPriority);
                  setNewTodoPriority(priorities[(idx + 1) % priorities.length]);
                }}
              >
                {Icons.flag}
                {newTodoPriority === "normal" ? "Priority" : newTodoPriority.charAt(0).toUpperCase() + newTodoPriority.slice(1)}
              </button>
            </form>

            {/* High priority */}
            {highPriority.length > 0 && (
              <>
                <div className={styles.todoSectionHeader}>High priority</div>
                {highPriority.map((todo) => (
                  <div key={todo.id} className={`${styles.todoRow} ${styles.todoRowHigh}`}>
                    <button
                      type="button"
                      className={styles.todoCheckbox}
                      onClick={() => handleToggleTodo(todo)}
                      disabled={isPending}
                    />
                    <div className={styles.todoContent}>
                      <span className={styles.todoTitle}>{todo.title}</span>
                      <span className={styles.todoMeta}>
                        <span className={isOverdue(todo.due_date) ? styles.todoOverdue : ""}>
                          {formatDueDate(todo.due_date)}
                        </span>
                        {todo.created_by !== currentAdminId && todo.creator && (
                          <span className={styles.todoFromPill}>
                            from {todo.creator.full_name.split(" ")[0]}
                          </span>
                        )}
                      </span>
                    </div>
                    <div
                      className={styles.todoAvatar}
                      style={{ backgroundColor: getAvatarColor(todo.assignee?.full_name) }}
                    >
                      {getInitials(todo.assignee?.full_name)}
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Everything else */}
            {normalLow.length > 0 && (
              <>
                <div className={styles.todoSectionHeader}>Everything else</div>
                {normalLow.map((todo) => (
                  <div key={todo.id} className={styles.todoRow}>
                    <button
                      type="button"
                      className={styles.todoCheckbox}
                      onClick={() => handleToggleTodo(todo)}
                      disabled={isPending}
                    />
                    <div className={styles.todoContent}>
                      <span className={styles.todoTitle}>
                        {todo.title}
                        {todo.priority === "low" && <span className={styles.todoPillLow}>Low</span>}
                      </span>
                      <span className={styles.todoMeta}>
                        <span className={isOverdue(todo.due_date) ? styles.todoOverdue : ""}>
                          {formatDueDate(todo.due_date)}
                        </span>
                        {todo.created_by !== currentAdminId && todo.creator && (
                          <span className={styles.todoFromPill}>
                            from {todo.creator.full_name.split(" ")[0]}
                          </span>
                        )}
                      </span>
                    </div>
                    <div
                      className={styles.todoAvatar}
                      style={{ backgroundColor: getAvatarColor(todo.assignee?.full_name) }}
                    >
                      {getInitials(todo.assignee?.full_name)}
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* You assigned */}
            {youAssigned.length > 0 && (
              <>
                <div className={styles.todoSectionHeader}>You assigned</div>
                {youAssigned.map((todo) => (
                  <div key={todo.id} className={`${styles.todoRow} ${todo.priority === "high" ? styles.todoRowHigh : ""}`}>
                    <button
                      type="button"
                      className={styles.todoCheckbox}
                      onClick={() => handleToggleTodo(todo)}
                      disabled={isPending}
                    />
                    <div className={styles.todoContent}>
                      <span className={styles.todoTitle}>
                        {todo.title}
                        {todo.priority === "high" && <span className={styles.todoPillHigh}>High</span>}
                        {todo.priority === "low" && <span className={styles.todoPillLow}>Low</span>}
                      </span>
                      <span className={styles.todoMeta}>
                        {formatDueDate(todo.due_date)}
                      </span>
                    </div>
                    <div
                      className={styles.todoAvatar}
                      style={{ backgroundColor: getAvatarColor(todo.assignee?.full_name) }}
                    >
                      {getInitials(todo.assignee?.full_name)}
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Done this week */}
            {doneTodos.length > 0 && (
              <>
                <div className={styles.todoSectionHeaderDone}>
                  Done this week <span className={styles.doneCount}>{doneTodos.length}</span>
                </div>
                {doneTodos.slice(0, 3).map((todo) => (
                  <div key={todo.id} className={`${styles.todoRow} ${styles.todoRowDone}`}>
                    <button
                      type="button"
                      className={`${styles.todoCheckbox} ${styles.todoCheckboxDone}`}
                      onClick={() => handleToggleTodo(todo)}
                      disabled={isPending}
                    >
                      {Icons.check}
                    </button>
                    <div className={styles.todoContent}>
                      <span className={styles.todoTitleDone}>{todo.title}</span>
                      <span className={styles.todoMeta}>
                        Done {new Date(todo.completed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} by {todo.completer?.full_name?.split(" ")[0] || "Unknown"}
                      </span>
                    </div>
                    <div
                      className={styles.todoAvatar}
                      style={{ backgroundColor: getAvatarColor(todo.assignee?.full_name) }}
                    >
                      {getInitials(todo.assignee?.full_name)}
                    </div>
                  </div>
                ))}
              </>
            )}

            {openTodos.length === 0 && doneTodos.length === 0 && (
              <p className={styles.noTodos}>No to-dos yet</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
