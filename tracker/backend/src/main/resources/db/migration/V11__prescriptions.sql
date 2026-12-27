-- Prescriptions: a user's dosing instructions for a medication tracker. Unlike
-- trackers these are PRIVATE to the user. Doses are ordinary logged events on
-- the tracker; last/next dose times are always derived from the log, not stored.

CREATE TABLE prescriptions (
    id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type_id        uuid        NOT NULL REFERENCES event_types(id) ON DELETE RESTRICT,
    dose_min             numeric     NOT NULL CHECK (dose_min > 0),
    dose_max             numeric     NOT NULL,
    dose_unit            text        NOT NULL,
    interval_min_minutes integer     CHECK (interval_min_minutes > 0),
    interval_max_minutes integer,
    times_per_day        integer     CHECK (times_per_day > 0),
    as_needed            boolean     NOT NULL DEFAULT false,
    max_per_day          numeric,
    start_date           date        NOT NULL,
    end_date             date,
    instructions         text,
    prescriber           text,
    pharmacy             text,
    issued_on            date,
    created_at           timestamptz NOT NULL DEFAULT now(),
    CHECK (dose_max >= dose_min),
    CHECK (max_per_day IS NULL OR max_per_day >= dose_min),
    CHECK (end_date IS NULL OR end_date >= start_date),
    -- "every 4-6 hours" (both interval columns) or "3 times a day", never both
    CHECK ((interval_min_minutes IS NULL) = (interval_max_minutes IS NULL)),
    CHECK ((interval_min_minutes IS NULL) <> (times_per_day IS NULL)),
    CHECK (interval_max_minutes >= interval_min_minutes)
);
CREATE INDEX prescriptions_user_idx ON prescriptions (user_id, start_date DESC);

COMMENT ON COLUMN prescriptions.interval_min_minutes IS 'Dose window opens this long after the last dose.';
COMMENT ON COLUMN prescriptions.interval_max_minutes IS 'Dose window closes this long after the last dose.';
COMMENT ON COLUMN prescriptions.max_per_day IS 'In dose_unit, over any rolling 24 hours.';

-- Unit-less amount, for doses that aren't whole tablets or mg (half tablets,
-- mL, puffs…). Added to a tracker that has no suitable dose field.
INSERT INTO property_presets (slug, name, widget, options, is_seed) VALUES
    ('dose-amount', 'Dose (amount)', 'dose',
     '{"min":0,"max":1000,"step":0.5,"default":1}'::jsonb, true);
