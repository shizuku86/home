-- The profiles moved into `persona` (migration 0044), and the API deployed
-- since reads only that. The table's triggers go with it.
DROP TABLE `profile`;
