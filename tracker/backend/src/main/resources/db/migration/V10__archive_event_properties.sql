-- Trackers can now be edited after creation. Removing a field must not lose the
-- values already logged against it (logged_event_options references the field,
-- ON DELETE RESTRICT), so a removed field is archived: it leaves the entry
-- screen but past entries still resolve its name.
--
-- Schema only — no rows are changed.

ALTER TABLE event_properties ADD COLUMN archived_at timestamptz;

COMMENT ON COLUMN event_properties.archived_at IS 'Set when the field is removed from its tracker. NULL = active.';

-- Field names only need to be unique among a tracker's active fields, so a
-- removed field's name can be reused (possibly with a different widget).
ALTER TABLE event_properties DROP CONSTRAINT event_properties_event_type_id_name_key;
CREATE UNIQUE INDEX event_properties_active_name_idx
    ON event_properties (event_type_id, name) WHERE archived_at IS NULL;
