CREATE TABLE IF NOT EXISTS bot_sessions (
                                            id BIGSERIAL PRIMARY KEY,

                                            company_id BIGINT NOT NULL,

                                            phone VARCHAR(30) NOT NULL,

    flow_id BIGINT,

    current_node_id VARCHAR(100),

    waiting_for VARCHAR(20) NOT NULL DEFAULT 'NONE',

    variables_json TEXT NOT NULL DEFAULT '{}',

    updated_at TIMESTAMP WITHOUT TIME ZONE,

    CONSTRAINT uk_bot_sessions_company_phone
    UNIQUE (company_id, phone)
    );

-- Index for faster company and phone lookup
CREATE INDEX IF NOT EXISTS idx_bot_sessions_company_phone
    ON bot_sessions(company_id, phone);

-- Index for flow lookup
CREATE INDEX IF NOT EXISTS idx_bot_sessions_flow_id
    ON bot_sessions(flow_id);