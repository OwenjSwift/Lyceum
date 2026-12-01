-- Accounts for friends. The existing data becomes account 1 (Swifty). The old items table is kept as items_old as a backup.
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT, pw TEXT NOT NULL, created INTEGER NOT NULL, mcp_token TEXT UNIQUE, notion_token TEXT, admin INTEGER NOT NULL DEFAULT 0);
INSERT INTO users(id,username,name,pw,created,mcp_token,notion_token,admin)
  SELECT 1, 'swifty', (SELECT json_extract(data,'$.name') FROM items WHERE id='settings'), (SELECT v FROM config WHERE k='password'), CAST(strftime('%s','now') AS INTEGER)*1000, (SELECT v FROM config WHERE k='mcp_token'), (SELECT v FROM config WHERE k='notion_token'), 1
  WHERE EXISTS (SELECT 1 FROM config WHERE k='password');
ALTER TABLE items RENAME TO items_old;
CREATE TABLE items (uid INTEGER NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(uid,id));
INSERT INTO items(uid,id,kind,data,deleted,rev,updated) SELECT 1,id,kind,data,deleted,rev,updated FROM items_old;
CREATE INDEX items_urev ON items(uid, rev);
CREATE INDEX items_ukind ON items(uid, kind, deleted);
CREATE INDEX items_grev ON items(rev);
ALTER TABLE sessions ADD COLUMN uid INTEGER NOT NULL DEFAULT 1;
ALTER TABLE reminders ADD COLUMN uid INTEGER NOT NULL DEFAULT 1;
ALTER TABLE push_subs ADD COLUMN uid INTEGER NOT NULL DEFAULT 1;
