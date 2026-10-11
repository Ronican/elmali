export const version = 1;
export const sql = `
CREATE TABLE projects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('fast','standard')), settingsVersion INTEGER NOT NULL CHECK(settingsVersion >= 0),
  activeRevisionId TEXT REFERENCES revisions(id), brief TEXT NOT NULL
) STRICT;
CREATE TABLE drafts (
  projectId TEXT PRIMARY KEY REFERENCES projects(id), code TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 0), codeHash TEXT NOT NULL, updatedAt TEXT NOT NULL
) STRICT;
CREATE TABLE revisions (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), parentId TEXT REFERENCES revisions(id),
  code TEXT NOT NULL, codeHash TEXT NOT NULL, origin TEXT NOT NULL CHECK(origin IN ('manual','proposal','restore')), createdAt TEXT NOT NULL
) STRICT;
CREATE TRIGGER revisions_immutable_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
CREATE TRIGGER revisions_immutable_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
CREATE TABLE messages (id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE VIRTUAL TABLE message_search USING fts5(messageId UNINDEXED, projectId UNINDEXED, content);
CREATE TABLE runs (id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE TABLE proposals (id TEXT PRIMARY KEY, runId TEXT NOT NULL REFERENCES runs(id), data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE TABLE decisions (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id),
  revisionId TEXT REFERENCES revisions(id), commandId TEXT NOT NULL UNIQUE, data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE TABLE events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, projectId TEXT NOT NULL REFERENCES projects(id),
  runId TEXT, type TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE INDEX events_project_seq ON events(projectId, seq);
CREATE TABLE commands (id TEXT PRIMARY KEY, payload TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result))) STRICT;
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, appliedAt TEXT NOT NULL) STRICT;
`;
