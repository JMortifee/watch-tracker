-- Where the date window is on that face, so today's date can go in it.
ALTER TABLE watches ADD COLUMN face_date TEXT NOT NULL DEFAULT '';
