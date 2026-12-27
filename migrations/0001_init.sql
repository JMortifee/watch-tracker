CREATE TABLE watches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  cost REAL,
  bought TEXT,
  link TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  photo TEXT
);
CREATE TABLE prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  watch_id INTEGER NOT NULL REFERENCES watches(id),
  date TEXT NOT NULL,
  amount REAL NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX prices_watch ON prices(watch_id, id);
