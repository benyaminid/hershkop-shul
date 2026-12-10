-- Store Hebrew day/year as Hebrew text. Keep legacy numeric columns temporarily for rollback, but clear them after backfill.
ALTER TABLE person_birth_dates ADD COLUMN birth_hebrew_day_text TEXT;
ALTER TABLE person_birth_dates ADD COLUMN birth_hebrew_year_text TEXT;
ALTER TABLE deceased_parents ADD COLUMN death_hebrew_day_text TEXT;
ALTER TABLE deceased_parents ADD COLUMN death_hebrew_year_text TEXT;
