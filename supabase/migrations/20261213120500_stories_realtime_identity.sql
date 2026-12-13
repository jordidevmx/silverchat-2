-- Stories must deliver DELETE events to viewers. Realtime evaluates the
-- story's SELECT policy on the old row; with the default replica identity only
-- the primary key is present, so user_id/expires_at are unavailable. Stories
-- are low-volume, so FULL identity is the cheapest correct trade-off.
ALTER TABLE public.stories REPLICA IDENTITY FULL;
