ALTER TABLE "tags" ADD COLUMN IF NOT EXISTS "synonyms" jsonb DEFAULT '[]'::jsonb NOT NULL;
