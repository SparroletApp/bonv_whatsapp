
ALTER TABLE wallet
    ADD COLUMN billing_mode VARCHAR(20) NOT NULL DEFAULT 'WALLET';

ALTER TABLE wallet
    ADD CONSTRAINT chk_wallet_billing_mode
        CHECK (billing_mode IN ('WALLET', 'META_DIRECT'));
