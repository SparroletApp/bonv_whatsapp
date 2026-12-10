ALTER TABLE plans
DROP COLUMN IF EXISTS message_limit,
DROP COLUMN IF EXISTS template_limit;