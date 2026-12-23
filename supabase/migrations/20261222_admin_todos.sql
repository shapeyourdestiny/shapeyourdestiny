-- Admin To-dos
-- =============
-- Shared to-do list for admins to assign tasks to each other.

-- Main table
CREATE TABLE IF NOT EXISTS admin_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('high', 'normal', 'low')),
  due_date date,
  assignee_id uuid NOT NULL REFERENCES profiles(id),
  created_by uuid NOT NULL REFERENCES profiles(id),
  linked_profile_ids uuid[] DEFAULT '{}',
  linked_program text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  completed_by uuid REFERENCES profiles(id),
  archived_at timestamptz
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_admin_todos_assignee ON admin_todos(assignee_id) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_admin_todos_completed ON admin_todos(completed_at) WHERE completed_at IS NOT NULL;

-- Events/history table
CREATE TABLE IF NOT EXISTS admin_todo_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id uuid NOT NULL REFERENCES admin_todos(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  actor_id uuid NOT NULL REFERENCES profiles(id),
  details jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_todo_events_todo ON admin_todo_events(todo_id);
CREATE INDEX IF NOT EXISTS idx_admin_todo_events_actor ON admin_todo_events(actor_id);

-- RLS: Admin-only access
ALTER TABLE admin_todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_todo_events ENABLE ROW LEVEL SECURITY;

-- Policy for admin_todos: admins can see and modify all
DROP POLICY IF EXISTS admin_todos_admin_all ON admin_todos;
CREATE POLICY admin_todos_admin_all ON admin_todos
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );

-- Policy for admin_todo_events: admins can see and insert
DROP POLICY IF EXISTS admin_todo_events_admin_all ON admin_todo_events;
CREATE POLICY admin_todo_events_admin_all ON admin_todo_events
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );
