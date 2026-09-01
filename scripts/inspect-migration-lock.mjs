import 'dotenv/config'
import pg from 'pg'

const pool = new pg.Pool({ connectionString: process.env.DIRECT_URL })

try {
  const result = await pool.query(`
    SELECT a.pid,
           a.application_name,
           a.state,
           a.query_start,
           LEFT(a.query, 120) AS query
    FROM pg_stat_activity a
    JOIN pg_locks l ON l.pid = a.pid
    WHERE l.locktype = 'advisory'
      AND l.granted = true
      AND a.datname = current_database()
    ORDER BY a.query_start
  `)
  console.table(result.rows)
} finally {
  await pool.end()
}
