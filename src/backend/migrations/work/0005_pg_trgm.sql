-- Trigram indexes for the grid's text filters (contains / starts with / ends
-- with / equals, all case-insensitive ILIKE). The import builds one GIN
-- gin_trgm_ops index per text column of a raw staging table; without it every
-- text filter scans the whole table. Same choice as the POC.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
