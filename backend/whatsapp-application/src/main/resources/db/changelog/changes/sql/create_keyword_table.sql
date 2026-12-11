
CREATE TABLE IF NOT EXISTS keyword_triggers (
                                                id           BIGSERIAL     PRIMARY KEY,
                                                company_id   BIGINT        NOT NULL,
                                                keyword      VARCHAR(100)  NOT NULL,
    match_type   VARCHAR(20)   NOT NULL DEFAULT 'CONTAINS',
    bot_flow_id  BIGINT        NOT NULL,
    priority     INTEGER       NOT NULL DEFAULT 0,
    active       BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMP(6),
    updated_at   TIMESTAMP(6),

    CONSTRAINT uk_keyword_company_keyword_type
    UNIQUE (company_id, keyword, match_type),

    CONSTRAINT chk_keyword_match_type
    CHECK (match_type IN ('CONTAINS', 'EXACT', 'STARTS_WITH')),

    CONSTRAINT fk_keyword_company
    FOREIGN KEY (company_id)  REFERENCES companies (id)   ON DELETE CASCADE,

    CONSTRAINT fk_keyword_bot_flow
    FOREIGN KEY (bot_flow_id) REFERENCES bot_flows (id) ON DELETE CASCADE
    );

CREATE INDEX IF NOT EXISTS idx_keyword_company_active
    ON keyword_triggers (company_id, active);