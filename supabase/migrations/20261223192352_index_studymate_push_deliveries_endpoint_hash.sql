-- Support subscription endpoint deletes/cascades efficiently.
-- The existing composite primary key starts with assignment_id, so it cannot
-- serve lookups by endpoint_hash from the referencing foreign key.
CREATE INDEX IF NOT EXISTS studymate_push_deliveries_endpoint_hash_idx
  ON public.studymate_push_deliveries USING btree (endpoint_hash);
