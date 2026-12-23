-- What the guest assistant is allowed to say. The owner edits these on the dashboard.
CREATE TABLE facts (topic TEXT PRIMARY KEY, words TEXT NOT NULL, text TEXT NOT NULL);
-- open = 1 means a staff member still needs to answer
CREATE TABLE questions (
  id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), at INTEGER NOT NULL,
  q TEXT NOT NULL, a TEXT NOT NULL, who TEXT NOT NULL, open INTEGER NOT NULL DEFAULT 0, urgent INTEGER NOT NULL DEFAULT 0);
CREATE INDEX questions_by_booking ON questions(booking_id, id);
-- Days to keep guest details after a stay ends
INSERT INTO settings VALUES ('keep', 30);
-- Sample answers: change these to match a real motel
INSERT INTO facts VALUES
  ('Wi-Fi', 'wifi wi-fi internet network password', 'Wi-Fi is free. The network name and password are on the card in your room.'),
  ('Parking', 'park parking car truck garage', 'Parking is free for one car per room. Park in any space without a sign.'),
  ('Breakfast', 'breakfast coffee food eat', 'Free coffee and breakfast are in the lobby from 7 AM to 10 AM.'),
  ('Pets', 'pet pets dog dogs cat cats', 'Service animals are welcome. Other pets are not allowed.'),
  ('Smoking', 'smoke smoking vape cigarette', 'All rooms are non-smoking. You can smoke outside, away from the doors.'),
  ('Quiet hours', 'quiet noise noisy loud party', 'Quiet hours are from 10 PM to 7 AM.'),
  ('Ice and snacks', 'ice snack snacks vending drinks', 'Ice and vending machines are next to the lobby.');
