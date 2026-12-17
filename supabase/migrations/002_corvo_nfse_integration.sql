-- Persist Corvo's asynchronous invoice identifier and its fiscal lifecycle state.
ALTER TABLE public.nfse_items
    ADD COLUMN IF NOT EXISTS corvo_invoice_id TEXT,
    ADD COLUMN IF NOT EXISTS corvo_status TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS nfse_items_corvo_invoice_id_unique
    ON public.nfse_items (corvo_invoice_id)
    WHERE corvo_invoice_id IS NOT NULL;
