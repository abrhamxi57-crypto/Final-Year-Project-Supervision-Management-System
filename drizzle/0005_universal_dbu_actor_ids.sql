-- Universal DBU170xxxx Institutional ID for all actors (STUDENT, ADVISOR, EXAMINER, DEPARTMENT_HEAD)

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
