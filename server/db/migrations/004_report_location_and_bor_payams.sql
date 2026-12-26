-- Where a report's map position came from. 'gps' is a fix from the reporter's phone;
-- 'payam' is an approximate point near the centre of the payam they chose.
ALTER TABLE reports
  ADD COLUMN location_source varchar(6) NOT NULL DEFAULT 'payam' CHECK (location_source IN ('gps', 'payam')),
  ADD COLUMN location_accuracy_m integer;

-- Three payams created in Bor by Gubernatorial Order No. 35/2026 (June 2026), after the OCHA
-- snapshot used in 003: Kolmerek and Akuaideng were carved from Jalle, Mathiang from Baidit.
-- Their points copy the payam they came from until the county confirms real ones.
-- Twic East also gained ten payams (Order No. 50/2026, July 2026); they are not listed here
-- because their names still have to be confirmed with the county.
UPDATE counties
   SET payams = ARRAY['Akuaideng', 'Anyidi', 'Baidit', 'Bor', 'Jalle', 'Kolmerek', 'Kolnyang', 'Makuach', 'Mathiang']::text[],
       payam_points = payam_points || jsonb_build_object(
         'Akuaideng', payam_points->'Jalle',
         'Kolmerek', payam_points->'Jalle',
         'Mathiang', payam_points->'Baidit')
 WHERE name = 'Bor South';
