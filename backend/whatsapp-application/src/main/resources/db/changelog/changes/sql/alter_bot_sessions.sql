ALTER TABLE bot_sessions ADD COLUMN resume_at TIMESTAMP NULL;
CREATE INDEX idx_bot_sessions_resume ON bot_sessions (waiting_for, resume_at);