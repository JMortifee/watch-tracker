-- face: the working clock made from the watch's photo. Only the watch at the top of the page has one.
ALTER TABLE watches ADD COLUMN face TEXT;
ALTER TABLE watches ADD COLUMN color TEXT NOT NULL DEFAULT '';
ALTER TABLE watches ADD COLUMN receipt TEXT;
ALTER TABLE watches ADD COLUMN receipt_name TEXT NOT NULL DEFAULT '';
