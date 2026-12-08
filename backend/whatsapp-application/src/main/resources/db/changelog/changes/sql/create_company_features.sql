
CREATE TABLE IF NOT EXISTS company_features (
                                                id BIGSERIAL PRIMARY KEY,

                                                company_id BIGINT NOT NULL UNIQUE,
                                                user_limit INTEGER NOT NULL DEFAULT 1,
                                                user_count INTEGER NOT NULL DEFAULT 0,

                                                contact_limit INTEGER NOT NULL DEFAULT 1000,
                                                contact_count INTEGER NOT NULL DEFAULT 0,

                                                tag_limit INTEGER NOT NULL DEFAULT 20,
                                                tag_count INTEGER NOT NULL DEFAULT 0,

                                                bot_flow_limit INTEGER NOT NULL DEFAULT 5,
                                                bot_flow_count INTEGER NOT NULL DEFAULT 0,

                                                bot_reply_limit INTEGER NOT NULL DEFAULT 1000,
                                                bot_reply_count INTEGER NOT NULL DEFAULT 0,

                                                message_limit INTEGER NOT NULL DEFAULT 10000,
                                                message_count INTEGER NOT NULL DEFAULT 0,

                                                campaign_limit INTEGER NOT NULL DEFAULT 10,
                                                campaign_count INTEGER NOT NULL DEFAULT 0,

                                                template_limit INTEGER NOT NULL DEFAULT 10,
                                                template_count INTEGER NOT NULL DEFAULT 0,

                                                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                                updated_at TIMESTAMP,

                                                CONSTRAINT fk_company_features_company
                                                FOREIGN KEY (company_id)
    REFERENCES companies(id)
    ON DELETE CASCADE,

    CONSTRAINT chk_user_limit CHECK (user_limit >= -1),
    CONSTRAINT chk_contact_limit CHECK (contact_limit >= -1),
    CONSTRAINT chk_tag_limit CHECK (tag_limit >= -1),
    CONSTRAINT chk_bot_flow_limit CHECK (bot_flow_limit >= -1),
    CONSTRAINT chk_bot_reply_limit CHECK (bot_reply_limit >= -1),
    CONSTRAINT chk_message_limit CHECK (message_limit >= -1),
    CONSTRAINT chk_campaign_limit CHECK (campaign_limit >= -1),
    CONSTRAINT chk_template_limit CHECK (template_limit >= -1),

    CONSTRAINT chk_user_count CHECK (user_count >= 0),
    CONSTRAINT chk_contact_count CHECK (contact_count >= 0),
    CONSTRAINT chk_tag_count CHECK (tag_count >= 0),
    CONSTRAINT chk_bot_flow_count CHECK (bot_flow_count >= 0),
    CONSTRAINT chk_bot_reply_count CHECK (bot_reply_count >= 0),
    CONSTRAINT chk_message_count CHECK (message_count >= 0),
    CONSTRAINT chk_campaign_count CHECK (campaign_count >= 0),
    CONSTRAINT chk_template_count CHECK (template_count >= 0)
    );

CREATE INDEX IF NOT EXISTS idx_company_features_company_id
    ON company_features(company_id);
