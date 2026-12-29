CREATE TABLE IF NOT EXISTS voip_tokens (
                                           id         BIGSERIAL    PRIMARY KEY,
                                           token      VARCHAR(512) NOT NULL UNIQUE,
    user_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       VARCHAR(10)  NOT NULL,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
    );

CREATE INDEX IF NOT EXISTS idx_voip_tokens_user_id
    ON voip_tokens(user_id);