
ALTER TABLE plans
    ADD COLUMN IF NOT EXISTS user_limit INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS contact_limit INT NOT NULL DEFAULT 1000,
    ADD COLUMN IF NOT EXISTS tag_limit INT NOT NULL DEFAULT 20,
    ADD COLUMN IF NOT EXISTS bot_flow_limit INT NOT NULL DEFAULT 5,
    ADD COLUMN IF NOT EXISTS bot_reply_limit INT NOT NULL DEFAULT 1000,
    ADD COLUMN IF NOT EXISTS message_limit INT NOT NULL DEFAULT 10000,
    ADD COLUMN IF NOT EXISTS campaign_limit INT NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS template_limit INT NOT NULL DEFAULT 10;

ALTER TABLE company_features
    ADD COLUMN IF NOT EXISTS plan_id BIGINT;

ALTER TABLE company_features
    ADD CONSTRAINT fk_company_features_plan
        FOREIGN KEY (plan_id)
            REFERENCES plans(id)
            ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_company_features_plan_id
    ON company_features(plan_id);

ALTER TABLE plans
    ADD CONSTRAINT chk_plan_feature_limits
        CHECK (
            user_limit >= -1 AND
            contact_limit >= -1 AND
            tag_limit >= -1 AND
            bot_flow_limit >= -1 AND
            bot_reply_limit >= -1 AND
            message_limit >= -1 AND
            campaign_limit >= -1 AND
            template_limit >= -1
            );
