
CREATE TABLE profiles(
 uid TEXT PRIMARY KEY NOT NULL,
 code TEXT UNIQUE NOT NULL,
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE requests(
 ticket TEXT PRIMARY KEY NOT NULL,
 uid TEXT NOT NULL REFERENCES profiles(uid),
 created INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(ticket,uid)
);
CREATE INDEX request_owner ON requests(uid);
CREATE TABLE supplies(
 id TEXT PRIMARY KEY NOT NULL,
 ticket TEXT NOT NULL,
 uid TEXT NOT NULL,
 kind INTEGER NOT NULL CHECK(kind BETWEEN 0 AND 3),
 threshold REAL,
 FOREIGN KEY(ticket,uid) REFERENCES requests(ticket,uid),
 UNIQUE(id,uid)
);
CREATE INDEX supply_owner ON supplies(uid);
CREATE TABLE api_keys(
 id TEXT PRIMARY KEY NOT NULL,
 uid TEXT NOT NULL,
 supply TEXT NOT NULL,
 digest TEXT NOT NULL UNIQUE,
 suffix TEXT NOT NULL,
 issued INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 revoked INTEGER,
 last_used INTEGER,
 FOREIGN KEY(supply,uid) REFERENCES supplies(id,uid)
);
CREATE UNIQUE INDEX one_active_key ON api_keys(supply) WHERE revoked IS NULL;
CREATE INDEX key_owner ON api_keys(uid);
-- Consumption is a daily delta. A manual reading is a cumulative meter index.
CREATE TABLE readings(
 uid TEXT NOT NULL,
 supply TEXT NOT NULL,
 day TEXT NOT NULL,
 value REAL NOT NULL CHECK(value>=0),
 source TEXT NOT NULL CHECK(source IN ('manual','api')),
 created INTEGER NOT NULL DEFAULT (unixepoch()),
 FOREIGN KEY(supply,uid) REFERENCES supplies(id,uid),
 PRIMARY KEY(supply,day,source)
);
CREATE INDEX readings_by_owner ON readings(uid,day);
