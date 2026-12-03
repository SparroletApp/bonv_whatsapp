
CREATE TABLE wallet (
                        id                    BIGSERIAL PRIMARY KEY,
                        company_id            BIGINT        NOT NULL UNIQUE,
                        balance               NUMERIC(16,6) NOT NULL DEFAULT 0,
                        currency              VARCHAR(3)    NOT NULL DEFAULT 'INR',
                        credit_limit          NUMERIC(16,6) NOT NULL DEFAULT 0,    -- allowed overdraft (postpaid customers)
                        low_balance_threshold NUMERIC(16,6) NOT NULL DEFAULT 100,
                        low_balance_alerted   BOOLEAN       NOT NULL DEFAULT FALSE,
                        updated_at            TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE wallet_transaction (
                                    id            BIGSERIAL PRIMARY KEY,
                                    wallet_id     BIGINT        NOT NULL REFERENCES wallet(id),
                                    company_id    BIGINT        NOT NULL,
                                    type          VARCHAR(30)   NOT NULL,   -- CREDIT_RECHARGE | DEBIT_MESSAGE | REFUND | ADJUSTMENT
                                    amount        NUMERIC(16,6) NOT NULL,   -- always positive; direction comes from type
                                    balance_after NUMERIC(16,6) NOT NULL,
                                    reference     VARCHAR(160)  NOT NULL UNIQUE,  -- 'MSG:<wamid>' | 'PAY:<razorpay_payment_id>' | ...
                                    description   VARCHAR(255),
                                    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX idx_wallet_txn_company ON wallet_transaction (company_id, created_at DESC);

CREATE TABLE meta_rate_card (
                                id             BIGSERIAL PRIMARY KEY,
                                market         VARCHAR(60)   NOT NULL,   -- Meta market name: 'India', 'North America', 'Rest of Africa'...
                                category       VARCHAR(40)   NOT NULL,   -- MARKETING | UTILITY | AUTHENTICATION | AUTHENTICATION_INTERNATIONAL
                                currency       VARCHAR(3)    NOT NULL,   -- currency Meta bills your WABA in
                                rate           NUMERIC(14,6) NOT NULL,   -- per delivered message
                                effective_from DATE          NOT NULL,
                                effective_to   DATE,                     -- NULL = still current
                                source_file    VARCHAR(200),
                                created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
                                UNIQUE (market, category, currency, effective_from)
);
CREATE INDEX idx_rate_lookup ON meta_rate_card (market, category, effective_from DESC);

CREATE TABLE company_pricing_rule (
                                      id           BIGSERIAL PRIMARY KEY,
                                      company_id   BIGINT,
                                      category     VARCHAR(40),
                                      markup_type  VARCHAR(10)   NOT NULL,     -- PERCENT | FLAT
                                      markup_value NUMERIC(12,4) NOT NULL,
                                      active       BOOLEAN       NOT NULL DEFAULT TRUE,
                                      created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
                                      updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX idx_pricing_rule_company ON company_pricing_rule (company_id, category);

CREATE TABLE exchange_rate (
                               id             BIGSERIAL PRIMARY KEY,
                               from_currency  VARCHAR(3)    NOT NULL,
                               to_currency    VARCHAR(3)    NOT NULL,
                               rate           NUMERIC(18,8) NOT NULL,
                               effective_date DATE          NOT NULL,
                               UNIQUE (from_currency, to_currency, effective_date)
);

-- 6. ISO country
CREATE TABLE country_market_map (
                                    country_code VARCHAR(2)  PRIMARY KEY,
                                    market       VARCHAR(60) NOT NULL
);
INSERT INTO country_market_map (country_code, market) VALUES
                                                          ('IN','India'),('ID','Indonesia'),('MY','Malaysia'),('BR','Brazil'),('AR','Argentina'),
                                                          ('CO','Colombia'),('MX','Mexico'),('EG','Egypt'),('NG','Nigeria'),('ZA','South Africa'),
                                                          ('SA','Saudi Arabia'),('AE','United Arab Emirates'),('IL','Israel'),('TR','Turkey'),
                                                          ('RU','Russia'),('PK','Pakistan'),('DE','Germany'),('FR','France'),('IT','Italy'),
                                                          ('NL','Netherlands'),('ES','Spain'),('GB','United Kingdom'),('US','North America'),
                                                          ('CA','North America');

CREATE TABLE message_usage (
                               id                     BIGSERIAL PRIMARY KEY,
                               company_id             BIGINT        NOT NULL,
                               wamid                  VARCHAR(128)  NOT NULL UNIQUE,
                               campaign_id            BIGINT,
                               template_name          VARCHAR(200),
                               recipient_phone        VARCHAR(30),
                               recipient_country_code VARCHAR(2),
                               market                 VARCHAR(60),
                               category               VARCHAR(40),
                               number_mode            VARCHAR(10)   NOT NULL,
                               status                 VARCHAR(20)   NOT NULL,
                               billable               BOOLEAN,
                               meta_cost              NUMERIC(14,6),
                               meta_currency          VARCHAR(3),
                               fx_rate                NUMERIC(18,8),
                               meta_cost_wallet       NUMERIC(14,6),
                               markup_amount          NUMERIC(14,6),
                               charged_amount         NUMERIC(14,6),
                               charged                BOOLEAN       NOT NULL DEFAULT FALSE,
                               charged_at             TIMESTAMPTZ,
                               billing_error          VARCHAR(255),
                               created_at             TIMESTAMPTZ   NOT NULL DEFAULT now(),
                               delivered_at           TIMESTAMPTZ
);
CREATE INDEX idx_usage_company_created ON message_usage (company_id, created_at);
CREATE INDEX idx_usage_uncharged ON message_usage (charged, status);
CREATE INDEX idx_usage_delivered ON message_usage (delivered_at);

CREATE TABLE payment_order (
                               id                   BIGSERIAL PRIMARY KEY,
                               company_id           BIGINT        NOT NULL,
                               razorpay_order_id    VARCHAR(80)   NOT NULL UNIQUE,
                               razorpay_payment_id  VARCHAR(80)   UNIQUE,
                               amount               NUMERIC(14,2) NOT NULL,   -- credited to wallet
                               gst_amount           NUMERIC(14,2) NOT NULL DEFAULT 0,
                               total_amount         NUMERIC(14,2) NOT NULL,   -- what Razorpay collects
                               currency             VARCHAR(3)    NOT NULL DEFAULT 'INR',
                               status               VARCHAR(20)   NOT NULL,                                 failure_reason       VARCHAR(255),
                               created_at           TIMESTAMPTZ   NOT NULL DEFAULT now(),
                               paid_at              TIMESTAMPTZ
);
CREATE INDEX idx_payment_company ON payment_order (company_id, created_at DESC);


CREATE TABLE invoice (
                         id               BIGSERIAL PRIMARY KEY,
                         company_id       BIGINT        NOT NULL,
                         invoice_number   VARCHAR(40)   NOT NULL UNIQUE,
                         period_start     DATE          NOT NULL,
                         period_end       DATE          NOT NULL,
                         subtotal         NUMERIC(14,2) NOT NULL,
                         gst_rate         NUMERIC(5,2)  NOT NULL DEFAULT 18.00,
                         gst_amount       NUMERIC(14,2) NOT NULL,
                         total            NUMERIC(14,2) NOT NULL,
                         status           VARCHAR(20)   NOT NULL,       -- DRAFT | ISSUED | PAID | VOID
                         payment_order_id BIGINT REFERENCES payment_order(id),
                         pdf_path         VARCHAR(300),
                         issued_at        TIMESTAMPTZ,
                         created_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX idx_invoice_company ON invoice (company_id, period_start);


CREATE TABLE reconciliation_run (
                                    id                BIGSERIAL PRIMARY KEY,
                                    period_start      DATE          NOT NULL,
                                    period_end        DATE          NOT NULL,
                                    waba_id           VARCHAR(40)   NOT NULL,
                                    currency          VARCHAR(3),
                                    meta_cost         NUMERIC(16,6),
                                    our_cost          NUMERIC(16,6),
                                    meta_volume       BIGINT,
                                    our_volume        BIGINT,
                                    cost_difference   NUMERIC(16,6),
                                    volume_difference BIGINT,
                                    status            VARCHAR(20)   NOT NULL,      -- MATCHED | MISMATCH | ERROR
                                    raw_response      TEXT,
                                    created_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);
