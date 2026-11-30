ALTER TABLE whatsapp_messages
    ADD COLUMN header_text  TEXT,
  ADD COLUMN footer_text  VARCHAR(255),
  ADD COLUMN buttons_json TEXT;