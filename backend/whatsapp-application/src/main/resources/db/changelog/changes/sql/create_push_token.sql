CREATE TABLE IF NOT EXISTS push_tokens (
                                           id      BIGSERIAL PRIMARY KEY,
                                           token   VARCHAR(255) NOT NULL UNIQUE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE
    );

CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id
    ON push_tokens(user_id);