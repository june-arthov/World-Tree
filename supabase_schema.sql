-- WORLD-TREE OS: Database Schema (Phase 1)
-- Run this script in the Supabase SQL Editor

-- 1. TEAM CHAT TABLE
CREATE TABLE messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_email TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE messages;

-- Enable RLS (Row Level Security) - Only authenticated users can access
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for authenticated users" ON messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Enable insert for authenticated users" ON messages FOR INSERT TO authenticated WITH CHECK (true);


-- 2. KANBAN COLUMNS TABLE
CREATE TABLE kanban_columns (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  position INT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default columns
INSERT INTO kanban_columns (title, position) VALUES 
  ('BACKLOG', 1),
  ('IN_PROGRESS', 2),
  ('REVIEW', 3),
  ('DONE', 4);

-- Enable Realtime for kanban_columns
ALTER PUBLICATION supabase_realtime ADD TABLE kanban_columns;

-- Enable RLS
ALTER TABLE kanban_columns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for authenticated users" ON kanban_columns FOR SELECT TO authenticated USING (true);
CREATE POLICY "Enable all access for authenticated users" ON kanban_columns FOR ALL TO authenticated USING (true) WITH CHECK (true);


-- 3. KANBAN TASKS TABLE
CREATE TABLE kanban_tasks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  column_id UUID REFERENCES kanban_columns(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  assigned_to TEXT, -- email of the assignee
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Realtime for kanban_tasks
ALTER PUBLICATION supabase_realtime ADD TABLE kanban_tasks;

-- Enable RLS
ALTER TABLE kanban_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for authenticated users" ON kanban_tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Enable all access for authenticated users" ON kanban_tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);
