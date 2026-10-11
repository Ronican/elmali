export const version = 3;
export const sql = `ALTER TABLE revisions ADD COLUMN durationSeconds REAL CHECK(durationSeconds IS NULL OR (durationSeconds >= 30 AND durationSeconds <= 90));`;
