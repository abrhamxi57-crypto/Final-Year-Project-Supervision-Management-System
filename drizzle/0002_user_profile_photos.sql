ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "avatar_url" text,
  ADD COLUMN IF NOT EXISTS "avatar_storage_key" text;
