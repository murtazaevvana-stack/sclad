import 'dotenv/config'
import pg from 'pg'

const stalePid = 4393
const pool = new pg.Pool({ connectionString: process.env.DIRECT_URL })

try {
  const result = await pool.query(`
    SELECT pg_terminate_backend(a.pid) AS terminated
    FROM pg_stat_activity a
    JOIN pg_locks l ON l.pid = a.pid
    WHERE a.pid = $1
      AND a.state = 'idle'
      AND l.locktype = 'advisory'
      AND l.granted = true
      AND a.query LIKE '%_prisma_migrations%'
      AND a.datname = current_database()
  `, [stalePid])

  console.log(result.rows[0]?.terminated === true ? 'Stale Prisma lock released.' : 'No matching stale Prisma lock found.')
} finally {
  await pool.end()
}
