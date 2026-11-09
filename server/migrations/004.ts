export const version = 4;
export const sql = `CREATE TABLE samples (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), audio BLOB) STRICT;`;
