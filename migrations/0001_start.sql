-- Room types and prices (prices are in cents)
CREATE TABLE types (name TEXT PRIMARY KEY, price INTEGER NOT NULL);
-- tries = wrong codes in a row at this door
CREATE TABLE rooms (n TEXT PRIMARY KEY, type TEXT NOT NULL REFERENCES types(name), clean INTEGER NOT NULL DEFAULT 1, tries INTEGER NOT NULL DEFAULT 0);
-- st: id, help, sign, wait, key, out, no
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY, link TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT, src TEXT NOT NULL,
  type TEXT NOT NULL REFERENCES types(name), date TEXT NOT NULL, nights INTEGER NOT NULL, adults INTEGER NOT NULL, kids INTEGER NOT NULL,
  price INTEGER NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, st TEXT NOT NULL DEFAULT 'id', why TEXT, young INTEGER NOT NULL DEFAULT 0,
  room TEXT REFERENCES rooms(n), keyv INTEGER NOT NULL DEFAULT 1, over INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
-- The database itself refuses two active guests in one room
CREATE UNIQUE INDEX one_guest_per_room ON bookings(room) WHERE st = 'key';
CREATE INDEX bookings_by_time ON bookings(type, starts, ends);
CREATE TABLE staff (id INTEGER PRIMARY KEY, user TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL);
CREATE TABLE sessions (hash TEXT PRIMARY KEY, staff_id INTEGER NOT NULL REFERENCES staff(id), ends INTEGER NOT NULL);
CREATE TABLE limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE settings (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
INSERT INTO settings VALUES ('age', 21), ('adults', 2), ('kids', 2), ('clock', 0);
-- Sample motel: change these to match a real one
INSERT INTO types VALUES ('1 bed', 7900), ('2 beds', 9900), ('Suite with lounge', 13900);
INSERT INTO rooms (n, type, clean) VALUES ('101','1 bed',1), ('102','1 bed',1), ('103','1 bed',0), ('104','2 beds',1), ('105','2 beds',0), ('106','2 beds',1), ('201','Suite with lounge',0), ('202','Suite with lounge',1);
