-- Additive SRS Compliance Migration (FR-43, FR-44, FR-77..108, BR-09, BR-12, BR-15)
-- Non-destructive: preserves all existing rows and backward compatibility.

ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS formation_deadline text;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS academic_status text NOT NULL DEFAULT 'ELIGIBLE',
  ADD COLUMN IF NOT EXISTS is_final_year_eligible boolean NOT NULL DEFAULT true;

ALTER TABLE project_teams
  ADD COLUMN IF NOT EXISTS approval_comments text,
  ADD COLUMN IF NOT EXISTS approved_by_user_id integer REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS approved_at timestamp;

ALTER TABLE project_milestones
  ADD COLUMN IF NOT EXISTS weight_percent real NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS is_custom boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'NOT_STARTED',
  ADD COLUMN IF NOT EXISTS submission_notes text,
  ADD COLUMN IF NOT EXISTS review_comments text,
  ADD COLUMN IF NOT EXISTS submitted_at timestamp;

UPDATE project_milestones
SET status = 'COMPLETED'
WHERE is_completed = true AND status = 'NOT_STARTED';

ALTER TABLE plagiarism_checks
  ADD COLUMN IF NOT EXISTS entry_method text NOT NULL DEFAULT 'EXTERNAL_API',
  ADD COLUMN IF NOT EXISTS attachment_filename text,
  ADD COLUMN IF NOT EXISTS stored_attachment text;

ALTER TABLE evaluations
  ADD COLUMN IF NOT EXISTS criteria_scores_json text,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS published_at timestamp,
  ADD COLUMN IF NOT EXISTS published_by_user_id integer REFERENCES users(id);

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS results_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS results_published_at timestamp;

CREATE TABLE IF NOT EXISTS rubric_criteria (
  id serial PRIMARY KEY,
  department_id integer REFERENCES departments(id),
  name text NOT NULL,
  weight_percent real NOT NULL,
  sort_order integer NOT NULL DEFAULT 1,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grade_scales (
  id serial PRIMARY KEY,
  department_id integer REFERENCES departments(id),
  letter_grade text NOT NULL,
  min_score real NOT NULL,
  max_score real NOT NULL,
  grade_point real NOT NULL,
  description text NOT NULL,
  sort_order integer NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_rubric_criteria_dept ON rubric_criteria(department_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_grade_scales_dept ON grade_scales(department_id, sort_order);
