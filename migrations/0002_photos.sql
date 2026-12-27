-- Extra photos. The main one stays in watches.photo.
CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  watch_id INTEGER NOT NULL REFERENCES watches(id),
  key TEXT NOT NULL
);
CREATE INDEX photos_watch ON photos(watch_id, id);
