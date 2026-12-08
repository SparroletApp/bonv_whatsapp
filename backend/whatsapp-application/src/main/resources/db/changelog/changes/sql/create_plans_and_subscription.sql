CREATE TABLE plans (
                       id               BIGSERIAL PRIMARY KEY,
                       plan_name        VARCHAR(100)   NOT NULL UNIQUE,
                       price            NUMERIC(10, 2) NOT NULL,
                       duration_in_days INT            NOT NULL,
                       active           BOOLEAN        NOT NULL DEFAULT TRUE,
                       created_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
                       updated_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE plan_features (
                               plan_id BIGINT       NOT NULL,
                               feature VARCHAR(255),
                               CONSTRAINT fk_plan_features_plan
                                   FOREIGN KEY (plan_id) REFERENCES plans (id) ON DELETE CASCADE
);

CREATE INDEX idx_plan_features_plan_id ON plan_features (plan_id);

CREATE TABLE subscriptions (
                               id          BIGSERIAL PRIMARY KEY,
                               company_id  BIGINT         NOT NULL,
                               plan_id     BIGINT         NOT NULL,
                               price_paid  NUMERIC(10, 2) NOT NULL,
                               currency    VARCHAR(3),
                               start_date  TIMESTAMP      NOT NULL,
                               end_date    TIMESTAMP      NOT NULL,
                               status      VARCHAR(20)    NOT NULL,
                               payment_id  VARCHAR(100),
                               razorpay_order_id VARCHAR(100) UNIQUE,
                               created_at  TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
                               updated_at  TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
                               CONSTRAINT fk_subscriptions_company FOREIGN KEY (company_id) REFERENCES companies (id),
                               CONSTRAINT fk_subscriptions_plan    FOREIGN KEY (plan_id)    REFERENCES plans (id)
);

CREATE INDEX idx_subscriptions_company_status ON subscriptions (company_id, status);