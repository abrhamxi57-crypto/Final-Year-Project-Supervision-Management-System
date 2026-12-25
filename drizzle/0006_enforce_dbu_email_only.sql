-- Enforce institutional name@dbu.edu.et email format strictly at the PostgreSQL layer
-- Rejects @gmail.com and all other external email domains across every code path.

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_dbu_institutional_email;

ALTER TABLE users
  ADD CONSTRAINT chk_users_dbu_institutional_email
  CHECK (LOWER(email) ~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?@dbu\.edu\.et$');
