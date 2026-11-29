CREATE TABLE IF NOT EXISTS bot_flows (
                                         id BIGSERIAL PRIMARY KEY,

                                         company_id BIGINT NOT NULL,

                                         name VARCHAR(150) NOT NULL,

    template_id BIGINT NOT NULL,

    template_name VARCHAR(150),

    active BOOLEAN NOT NULL DEFAULT TRUE,

    graph_json TEXT NOT NULL,

    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP WITHOUT TIME ZONE,

    CONSTRAINT fk_bot_flows_company
    FOREIGN KEY (company_id)
    REFERENCES companies(id)
                         ON DELETE CASCADE
    );

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_bot_flows_company_id
    ON bot_flows(company_id);

CREATE INDEX IF NOT EXISTS idx_bot_flows_company_active
    ON bot_flows(company_id, active);

CREATE INDEX IF NOT EXISTS idx_bot_flows_template_id
    ON bot_flows(template_id);