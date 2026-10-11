import assert from 'node:assert/strict';
import { DatabaseSync, backup } from 'node:sqlite';

// Disposable TEMP probe only; application schema/migrations belong to T04.
const db = new DatabaseSync(':memory:');
try {
  const version = db.prepare('SELECT sqlite_version() AS version').get().version;
  assert.equal(db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS enabled").get().enabled, 1);
  db.exec('CREATE VIRTUAL TABLE temp.fts_probe USING fts5(body)');
  db.prepare('INSERT INTO temp.fts_probe(body) VALUES (?)').run('techno house ritim');
  assert.equal(db.prepare('SELECT count(*) AS count FROM temp.fts_probe WHERE body MATCH ?').get('techno AND house').count, 1);
  assert.equal(typeof backup, 'function');
  console.log(`Node ${process.version}; SQLite ${version}; FTS5 MATCH passed; backup API available (not exercised).`);
} finally {
  db.close();
}
