ALTER TABLE nfse_items
    ADD COLUMN IF NOT EXISTS corvo_invoice_id TEXT,
    ADD COLUMN IF NOT EXISTS corvo_status TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS nfse_items_corvo_invoice_id_unique
    ON nfse_items (corvo_invoice_id)
    WHERE corvo_invoice_id IS NOT NULL;
