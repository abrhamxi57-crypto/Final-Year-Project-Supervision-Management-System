CREATE TABLE IF NOT EXISTS "team_invitations" (
  "id" serial PRIMARY KEY NOT NULL,
  "team_id" integer NOT NULL REFERENCES "project_teams"("id"),
  "invited_student_id" integer NOT NULL REFERENCES "students"("id"),
  "invited_by_user_id" integer NOT NULL REFERENCES "users"("id"),
  "message" text,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "responded_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_team_invitations_student_status" ON "team_invitations" ("invited_student_id", "status");
CREATE INDEX IF NOT EXISTS "idx_team_invitations_team_status" ON "team_invitations" ("team_id", "status");
