ALTER TABLE contacts
DROP CONSTRAINT IF EXISTS uk_contacts_phone;

ALTER TABLE contacts
    ADD CONSTRAINT uk_contacts_company_phone
        UNIQUE (company_id, phone);