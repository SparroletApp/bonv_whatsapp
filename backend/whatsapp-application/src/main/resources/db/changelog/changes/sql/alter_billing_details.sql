
ALTER TABLE companies
    ADD COLUMN IF NOT EXISTS whatsapp_number_mode VARCHAR(10) NOT NULL DEFAULT 'SHARED';
INSERT INTO wallet (company_id)
SELECT id FROM companies
    ON CONFLICT (company_id) DO NOTHING;

ALTER TABLE wallet              ADD CONSTRAINT fk_wallet_company       FOREIGN KEY (company_id) REFERENCES companies(id);
ALTER TABLE wallet_transaction  ADD CONSTRAINT fk_wallet_txn_company   FOREIGN KEY (company_id) REFERENCES companies(id);
ALTER TABLE message_usage       ADD CONSTRAINT fk_usage_company        FOREIGN KEY (company_id) REFERENCES companies(id);
ALTER TABLE payment_order       ADD CONSTRAINT fk_payment_company      FOREIGN KEY (company_id) REFERENCES companies(id);
ALTER TABLE invoice             ADD CONSTRAINT fk_invoice_company      FOREIGN KEY (company_id) REFERENCES companies(id);
ALTER TABLE company_pricing_rule ADD CONSTRAINT fk_pricing_rule_company FOREIGN KEY (company_id) REFERENCES companies(id);