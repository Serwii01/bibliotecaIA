-- $1: ID de usuario. $2 y $3: cursor o ambos NULL. $4: límite validado.
-- created_at e id son NOT NULL y el ID es único.
SELECT id, created_at, status
FROM orders
WHERE user_id = $1
  AND (
    ($2::timestamptz IS NULL AND $3::bigint IS NULL)
    OR (created_at, id) < ($2::timestamptz, $3::bigint)
  )
ORDER BY created_at DESC, id DESC
LIMIT $4;
