export const version = 2;
export const sql = `
CREATE TABLE knowledge_items (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('card','recipe')),
  family TEXT NOT NULL CHECK(family IN ('techno','house')), genreId TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('candidate','sourced','runtime_verified','stale','rejected')),
  corpusVersion TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE INDEX knowledge_metadata ON knowledge_items(kind,family,genreId,status,corpusVersion);
CREATE TABLE knowledge_sources (
  id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('candidate','sourced','stale','rejected')),
  data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE TABLE knowledge_item_sources (
  itemId TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
  sourceId TEXT NOT NULL REFERENCES knowledge_sources(id), PRIMARY KEY(itemId,sourceId)
) STRICT;
CREATE TABLE knowledge_aliases (
  itemId TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
  alias TEXT NOT NULL, PRIMARY KEY(itemId,alias)
) STRICT;
CREATE INDEX knowledge_alias_lookup ON knowledge_aliases(alias,itemId);
CREATE VIRTUAL TABLE knowledge_fts USING fts5(itemId UNINDEXED, title, aliases, content, tokenize='unicode61 remove_diacritics 2');
CREATE TABLE knowledge_corpus (singleton INTEGER PRIMARY KEY CHECK(singleton=1), version TEXT NOT NULL) STRICT;
`;
