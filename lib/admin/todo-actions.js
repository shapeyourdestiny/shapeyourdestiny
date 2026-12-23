"use server";

/**
 * Admin Team To-do Actions
 * ========================
 * Server actions for managing team to-dos.
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { logInstructorHistory } from "@/lib/instructor-notes/logger";

/**
 * Get the current admin user
 */
async function getCurrentAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("id, full_name, role")
    .or(`user_id.eq.${user.id},id.eq.${user.id}`)
    .maybeSingle();

  if (!profile || profile.role !== "admin") return null;
  return profile;
}

/**
 * Log a to-do event
 */
async function logTodoEvent(todoId, eventType, actorId, details = {}) {
  const adminClient = createAdminClient();
  await adminClient.from("admin_todo_events").insert({
    todo_id: todoId,
    event_type: eventType,
    actor_id: actorId,
    details,
  });
}

/**
 * Send inbox notification for to-do assignment
 */
async function sendTodoNotification(assigneeId, creatorName, todoTitle, priority, dueDate) {
  // Format message
  let message = `${creatorName} assigned you: ${todoTitle}`;
  if (priority === "high") message += " · High";
  if (dueDate) {
    const d = new Date(dueDate + "T12:00:00");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    message += ` · due ${months[d.getMonth()]} ${d.getDate()}`;
  }

  // Create inbox message (using instructor_shoutouts table as it's the inbox mechanism)
  // Actually, we should use a dedicated admin notification system
  // For now, we'll log it and note this needs a proper implementation
  // TODO: Implement admin notification system
  console.log(`[TODO NOTIFICATION] To: ${assigneeId} - ${message}`);
}

/**
 * Create a new to-do
 */
export async function createTodoAction(data) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  const { data: todo, error } = await adminClient
    .from("admin_todos")
    .insert({
      title: data.title,
      priority: data.priority || "normal",
      due_date: data.dueDate || null,
      assignee_id: data.assigneeId || admin.id,
      created_by: admin.id,
      linked_profile_ids: data.linkedProfileIds || [],
      linked_program: data.linkedProgram || null,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Error creating todo:", error);
    return { error: "Failed to create to-do" };
  }

  // Log event
  await logTodoEvent(todo.id, "created", admin.id, {
    title: data.title,
    priority: data.priority || "normal",
    assignee_id: data.assigneeId || admin.id,
  });

  // Log to linked profiles' Notes & history
  if (data.linkedProfileIds?.length > 0) {
    for (const profileId of data.linkedProfileIds) {
      await logInstructorHistory({
        profileId,
        type: "admin_todo",
        title: `To-do: ${data.title}`,
        body: null,
        details: { todoId: todo.id, priority: data.priority || "normal" },
        authorId: admin.id,
        source: "todo",
      });
    }
  }

  // Notify assignee if different from creator
  if (data.assigneeId && data.assigneeId !== admin.id) {
    await sendTodoNotification(
      data.assigneeId,
      admin.full_name.split(" ")[0],
      data.title,
      data.priority,
      data.dueDate
    );
  }

  revalidatePath("/admin/dashboard");
  return { success: true, todoId: todo.id };
}

/**
 * Update a to-do
 */
export async function updateTodoAction(todoId, updates) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  // Get current state for event logging
  const { data: oldTodo } = await adminClient
    .from("admin_todos")
    .select("*")
    .eq("id", todoId)
    .single();

  if (!oldTodo) return { error: "To-do not found" };

  const updateData = {};
  const eventDetails = {};

  if (updates.title !== undefined && updates.title !== oldTodo.title) {
    updateData.title = updates.title;
    eventDetails.title = { from: oldTodo.title, to: updates.title };
  }

  if (updates.priority !== undefined && updates.priority !== oldTodo.priority) {
    updateData.priority = updates.priority;
    eventDetails.priority = { from: oldTodo.priority, to: updates.priority };

    // Notify if changed to high and assigned to someone else
    if (updates.priority === "high" && oldTodo.assignee_id !== admin.id) {
      await sendTodoNotification(
        oldTodo.assignee_id,
        admin.full_name.split(" ")[0],
        oldTodo.title,
        "high",
        oldTodo.due_date
      );
    }
  }

  if (updates.dueDate !== undefined && updates.dueDate !== oldTodo.due_date) {
    updateData.due_date = updates.dueDate;
    eventDetails.due_date = { from: oldTodo.due_date, to: updates.dueDate };
  }

  if (updates.linkedProfileIds !== undefined) {
    updateData.linked_profile_ids = updates.linkedProfileIds;
  }

  if (updates.linkedProgram !== undefined) {
    updateData.linked_program = updates.linkedProgram;
  }

  if (Object.keys(updateData).length === 0) {
    return { success: true }; // Nothing to update
  }

  const { error } = await adminClient
    .from("admin_todos")
    .update(updateData)
    .eq("id", todoId);

  if (error) {
    console.error("Error updating todo:", error);
    return { error: "Failed to update to-do" };
  }

  // Log event
  await logTodoEvent(todoId, "edited", admin.id, eventDetails);

  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Reassign a to-do
 */
export async function reassignTodoAction(todoId, newAssigneeId) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  // Get current state
  const { data: oldTodo } = await adminClient
    .from("admin_todos")
    .select("*, assignee:assignee_id (full_name)")
    .eq("id", todoId)
    .single();

  if (!oldTodo) return { error: "To-do not found" };

  // Get new assignee name
  const { data: newAssignee } = await adminClient
    .from("profiles")
    .select("full_name")
    .eq("id", newAssigneeId)
    .single();

  const { error } = await adminClient
    .from("admin_todos")
    .update({ assignee_id: newAssigneeId })
    .eq("id", todoId);

  if (error) {
    console.error("Error reassigning todo:", error);
    return { error: "Failed to reassign to-do" };
  }

  // Log event
  await logTodoEvent(todoId, "reassigned", admin.id, {
    from: { id: oldTodo.assignee_id, name: oldTodo.assignee?.full_name },
    to: { id: newAssigneeId, name: newAssignee?.full_name },
  });

  // Notify new assignee
  if (newAssigneeId !== admin.id) {
    await sendTodoNotification(
      newAssigneeId,
      admin.full_name.split(" ")[0],
      oldTodo.title,
      oldTodo.priority,
      oldTodo.due_date
    );
  }

  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Complete a to-do
 */
export async function completeTodoAction(todoId) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  // Get todo to check for linked profiles
  const { data: todo } = await adminClient
    .from("admin_todos")
    .select("*")
    .eq("id", todoId)
    .single();

  if (!todo) return { error: "To-do not found" };

  const { error } = await adminClient
    .from("admin_todos")
    .update({
      completed_at: new Date().toISOString(),
      completed_by: admin.id,
    })
    .eq("id", todoId);

  if (error) {
    console.error("Error completing todo:", error);
    return { error: "Failed to complete to-do" };
  }

  // Log event
  await logTodoEvent(todoId, "completed", admin.id);

  // Update linked profiles' Notes & history
  if (todo.linked_profile_ids?.length > 0) {
    for (const profileId of todo.linked_profile_ids) {
      await logInstructorHistory({
        profileId,
        type: "admin_todo_done",
        title: `Done: ${todo.title}`,
        body: null,
        details: { todoId: todo.id },
        authorId: admin.id,
        source: "todo",
      });
    }
  }

  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Reopen a to-do
 */
export async function reopenTodoAction(todoId) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  const { error } = await adminClient
    .from("admin_todos")
    .update({
      completed_at: null,
      completed_by: null,
    })
    .eq("id", todoId);

  if (error) {
    console.error("Error reopening todo:", error);
    return { error: "Failed to reopen to-do" };
  }

  // Log event
  await logTodoEvent(todoId, "reopened", admin.id);

  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Delete a to-do (only creator or assignee can delete)
 */
export async function deleteTodoAction(todoId) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  // Check if admin is creator or assignee
  const { data: todo } = await adminClient
    .from("admin_todos")
    .select("created_by, assignee_id")
    .eq("id", todoId)
    .single();

  if (!todo) return { error: "To-do not found" };

  if (todo.created_by !== admin.id && todo.assignee_id !== admin.id) {
    return { error: "Only the creator or assignee can delete this to-do" };
  }

  // Log event before deleting
  await logTodoEvent(todoId, "deleted", admin.id);

  const { error } = await adminClient
    .from("admin_todos")
    .delete()
    .eq("id", todoId);

  if (error) {
    console.error("Error deleting todo:", error);
    return { error: "Failed to delete to-do" };
  }

  revalidatePath("/admin/dashboard");
  return { success: true };
}

/**
 * Archive a to-do
 */
export async function archiveTodoAction(todoId) {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Unauthorized" };

  const adminClient = createAdminClient();

  const { error } = await adminClient
    .from("admin_todos")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", todoId);

  if (error) {
    console.error("Error archiving todo:", error);
    return { error: "Failed to archive to-do" };
  }

  revalidatePath("/admin/dashboard");
  return { success: true };
}
