WITH RECURSIVE days(ago) AS (
  SELECT 1
  UNION ALL
  SELECT ago + 1 FROM days WHERE ago < julianday(date('now')) - julianday(date('now', '-5 years'))
),
latest_session AS (
  SELECT json_extract(user_json, '$.id') AS user_id
  FROM sessions
  WHERE expires_at > unixepoch() * 1000
  ORDER BY expires_at DESC
  LIMIT 1
)
INSERT OR REPLACE INTO body_compositions (user_id, date, weight, body_fat)
SELECT
  user_id,
  date('now', '-' || ago || ' days'),
  round(70 + (random() % 10) * 0.1, 1),
  CASE WHEN ago % 7 != 0 THEN round(18 + (random() % 10) * 0.1, 1) END
FROM latest_session CROSS JOIN days;
