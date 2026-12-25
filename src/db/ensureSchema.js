import { createPool } from './index.js';

/**
 * Ensures additive columns, tables, and indexes exist cleanly on both
 * fresh databases and pre-existing installations without losing any user data.
 */
export async function ensureSchemaUpgraded() {
  const pool = createPool();

  await pool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'email_verified'
      ) THEN
        ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT true;
        ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT false;
      END IF;
    END $$;

    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS avatar_url text,
      ADD COLUMN IF NOT EXISTS avatar_storage_key text;

    CREATE TABLE IF NOT EXISTS department_head_invitations (
      id serial PRIMARY KEY,
      code_hash text NOT NULL UNIQUE,
      label text NOT NULL DEFAULT 'Department Head Authorization',
      intended_email text,
      expires_at timestamp NOT NULL,
      used_at timestamp,
      used_by_user_id integer REFERENCES users(id),
      revoked_at timestamp,
      created_by_user_id integer REFERENCES users(id),
      created_at timestamp NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id),
      token_hash text NOT NULL UNIQUE,
      expires_at timestamp NOT NULL,
      used_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id),
      token_hash text NOT NULL UNIQUE,
      expires_at timestamp NOT NULL,
      used_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_head_invitations_status ON department_head_invitations(expires_at, used_at);
    CREATE INDEX IF NOT EXISTS idx_email_verification_user ON email_verification_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);

    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS semester text NOT NULL DEFAULT 'Semester 1',
      ADD COLUMN IF NOT EXISTS program text NOT NULL DEFAULT 'B.Sc. Computer Science',
      ADD COLUMN IF NOT EXISTS keywords text NOT NULL DEFAULT '';

    ALTER TABLE defenses
      ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();

    ALTER TABLE notifications
      ADD COLUMN IF NOT EXISTS read_at timestamp,
      ADD COLUMN IF NOT EXISTS archived_at timestamp,
      ADD COLUMN IF NOT EXISTS dedupe_key text;

    CREATE TABLE IF NOT EXISTS project_milestones (
      id serial PRIMARY KEY,
      project_id integer NOT NULL REFERENCES projects(id),
      milestone_type text NOT NULL,
      title text NOT NULL,
      description text,
      due_date text NOT NULL,
      is_completed boolean NOT NULL DEFAULT false,
      completed_at timestamp,
      completed_by_user_id integer REFERENCES users(id),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS project_risk_assessments (
      id serial PRIMARY KEY,
      project_id integer NOT NULL REFERENCES projects(id),
      risk_score integer NOT NULL DEFAULT 0,
      risk_level text NOT NULL DEFAULT 'LOW',
      reasons_json text NOT NULL DEFAULT '[]',
      factors_json text NOT NULL DEFAULT '{}',
      recommended_action text NOT NULL,
      summary text NOT NULL,
      is_current boolean NOT NULL DEFAULT true,
      assessed_at timestamp NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_projects_department ON projects(department_id);
    CREATE INDEX IF NOT EXISTS idx_projects_academic_year ON projects(academic_year);
    CREATE INDEX IF NOT EXISTS idx_projects_semester ON projects(semester);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);

    CREATE INDEX IF NOT EXISTS idx_defenses_date ON defenses(defense_date);
    CREATE INDEX IF NOT EXISTS idx_defenses_room ON defenses(room_id);
    CREATE INDEX IF NOT EXISTS idx_defenses_project ON defenses(project_id);

    CREATE INDEX IF NOT EXISTS idx_examiner_assign_project ON examiner_assignments(project_id, examiner_id);
    CREATE INDEX IF NOT EXISTS idx_examiner_assign_defense ON examiner_assignments(defense_id);

    CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created ON notifications(user_id, is_read, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_dedupe ON notifications(user_id, dedupe_key);

    CREATE INDEX IF NOT EXISTS idx_milestones_project ON project_milestones(project_id);
    CREATE INDEX IF NOT EXISTS idx_milestones_due_date ON project_milestones(due_date);

    CREATE INDEX IF NOT EXISTS idx_risk_project_current ON project_risk_assessments(project_id, is_current);
    CREATE INDEX IF NOT EXISTS idx_risk_level ON project_risk_assessments(risk_level);

    CREATE TABLE IF NOT EXISTS team_invitations (
      id serial PRIMARY KEY,
      team_id integer NOT NULL REFERENCES project_teams(id),
      invited_student_id integer NOT NULL REFERENCES students(id),
      invited_by_user_id integer NOT NULL REFERENCES users(id),
      message text,
      status text NOT NULL DEFAULT 'PENDING',
      responded_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_team_invitations_student_status ON team_invitations(invited_student_id, status);
    CREATE INDEX IF NOT EXISTS idx_team_invitations_team_status ON team_invitations(team_id, status);

    -- SRS Compliance additive columns & tables (FR-43..FR-108)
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

    -- Universal DBU170xxxx Institutional ID for all 4 roles
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS institutional_id text;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_users_institutional_id
      ON users(institutional_id)
      WHERE institutional_id IS NOT NULL;

    UPDATE users
    SET institutional_id = 'DBU170' || LPAD(id::text, 4, '0')
    WHERE institutional_id IS NULL
       OR institutional_id !~ '^DBU170[0-9]{4,6}$';

    UPDATE students s
    SET student_number = u.institutional_id
    FROM users u
    WHERE s.user_id = u.id
      AND s.student_number !~ '^DBU170[0-9]{4,6}$';

    UPDATE advisors a
    SET staff_number = u.institutional_id
    FROM users u
    WHERE a.user_id = u.id
      AND a.staff_number !~ '^DBU170[0-9]{4,6}$';

    UPDATE examiners e
    SET staff_number = u.institutional_id
    FROM users u
    WHERE e.user_id = u.id
      AND e.staff_number !~ '^DBU170[0-9]{4,6}$';

    -- Enforce strictly name@dbu.edu.et institutional emails at database level
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_dbu_institutional_email'
      ) THEN
        IF NOT EXISTS (
          SELECT 1 FROM users WHERE LOWER(email) !~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?@dbu\.edu\.et$'
        ) THEN
          ALTER TABLE users
            ADD CONSTRAINT chk_users_dbu_institutional_email
            CHECK (LOWER(email) ~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?@dbu\.edu\.et$');
        END IF;
      END IF;
    END $$;
  `);
}
