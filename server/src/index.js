import { randomUUID } from 'node:crypto'
import { validateRuntimeConfig } from './config.js'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import api from './routes/api.js'
import authRoutes from './routes/auth.js'
import customerRoutes from './routes/customer.js'
import adminExtrasRoutes from './routes/adminExtras.js'
import { pool, query } from './db.js'
import { authenticate, requireRole } from './middleware/auth.js'
import { ensureInitialAdmin } from './services/bootstrap.js'
import { startReservationLifecycle } from './services/reservationLifecycle.js'
import { verifyDatabaseSchema } from './services/schemaPreflight.js'

const app = express()
const corsOrigins = String(process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',').map(value => value.trim()).filter(Boolean)

app.disable('x-powered-by')
app.use((req, res, next) => {
  req.requestId = randomUUID()
  res.setHeader('X-Request-Id', req.requestId)
  next()
})
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: corsOrigins, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(morgan('dev'))

app.get('/', (req, res) => res.json({ name: 'ParkWise API', version: '4.4.0', health: '/api/v1/health' }))
app.get('/api/v1/health', async (req, res, next) => {
  try {
    await query('SELECT 1 AS ok')
    let engine = 'offline'
    try {
      const response = await fetch(`${process.env.PYTHON_ENGINE_URL || 'http://127.0.0.1:5001'}/health`, { signal: AbortSignal.timeout(1500) })
      engine = response.ok ? 'online' : 'offline'
    } catch {}
    res.json({ status: 'ok', service: 'parkwise-api', version: '4.4.0', mode: 'mysql', database: 'mysql-connected', accountRecovery: 'admin-assisted', engine, timestamp: new Date().toISOString() })
  } catch (error) { next(error) }
})

app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/customer', customerRoutes)
app.use('/api/v1/admin', api)
app.use('/api/v1/admin', adminExtrasRoutes)
app.get('/api/v1/admin/me', authenticate, requireRole('ADMIN'), (req, res) => res.json({ user: req.user }))
app.use((req, res) => res.status(404).json({ message: `Endpoint not found: ${req.method} ${req.path}`, code: 'ROUTE_NOT_FOUND', requestId: req.requestId }))

const databaseErrorStatuses = {
  ER_ACCESS_DENIED_ERROR: 503, ECONNREFUSED: 503, ENOTFOUND: 503,
  ER_BAD_DB_ERROR: 503, ER_NO_SUCH_TABLE: 503, ER_BAD_FIELD_ERROR: 503, ER_TABLEACCESS_DENIED_ERROR: 503,
  ER_DUP_ENTRY: 409, ER_NO_REFERENCED_ROW_2: 409, ER_DATA_TOO_LONG: 400,
  ER_TRUNCATED_WRONG_VALUE: 400, ER_BAD_NULL_ERROR: 400, ER_NO_DEFAULT_FOR_FIELD: 400,
  ER_CHECK_CONSTRAINT_VIOLATED: 400, ER_LOCK_DEADLOCK: 409, ER_LOCK_WAIT_TIMEOUT: 503,
}

const databaseErrorMessages = {
  ER_ACCESS_DENIED_ERROR: 'MySQL rejected the configured username or password. Check MYSQL_USER and MYSQL_PASSWORD in server/.env.',
  ECONNREFUSED: 'MySQL is not accepting connections. Start the MySQL service and check MYSQL_HOST and MYSQL_PORT in server/.env.',
  ENOTFOUND: 'The configured MySQL host could not be found. Check MYSQL_HOST in server/.env.',
  ER_BAD_DB_ERROR: 'The ParkWise database does not exist. Create it in MySQL Workbench; use database/schema.sql only for a brand-new empty installation.',
  ER_TABLEACCESS_DENIED_ERROR: 'MySQL connected, but this account cannot access a required table. Check the database grants for MYSQL_USER.',
  ER_NO_SUCH_TABLE: 'A required ParkWise table is missing. For an existing database, apply the release migration; use database/schema.sql only for a brand-new empty installation.',
  ER_BAD_FIELD_ERROR: 'The database schema does not match this application version. Check the matching incremental migration; do not rerun the destructive clean-install schema over existing records.',
  ER_DUP_ENTRY: 'A record with the same unique identifier already exists. Check the email, phone, institutional ID or vehicle number.',
  ER_NO_REFERENCED_ROW_2: 'A related record no longer exists. Refresh the page and select a current user, vehicle, zone or bay.',
  ER_DATA_TOO_LONG: 'One of the submitted values is longer than the database field allows. Shorten the value and try again.',
  ER_TRUNCATED_WRONG_VALUE: 'A submitted date, time or number is not in the expected format.',
  ER_BAD_NULL_ERROR: 'A required field was not supplied. Refresh the form and complete all required fields.',
  ER_NO_DEFAULT_FOR_FIELD: 'A required database field is missing from the submitted operation. This usually indicates a schema/version mismatch.',
  ER_CHECK_CONSTRAINT_VIOLATED: 'The submitted value violates a database rule. Check the time range or status and try again.',
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  const status = Number(error.status || databaseErrorStatuses[error.code] || (error.type === 'entity.parse.failed' ? 400 : 500))
  const code = error.code || (error.type === 'entity.parse.failed' ? 'INVALID_JSON' : 'PARKWISE_API_ERROR')
  const mapped = databaseErrorMessages[code]
  const message = mapped || (status < 500 ? error.message : (process.env.NODE_ENV === 'development' ? error.message : 'The server could not complete this request. Check the API log using the request ID.'))

  if (status >= 500) {
    console.error(`\n[ParkWise API ERROR] request=${req.requestId} ${req.method} ${req.originalUrl}`)
    console.error(`code=${code} message=${error.message || 'Unknown server error'}`)
    if (error.sqlMessage) console.error(`sqlMessage=${error.sqlMessage}`)
    if (error.stack) console.error(error.stack)
  }

  res.status(status).json({
    message: message || 'The request could not be completed.',
    code,
    requestId: req.requestId,
  })
})

let server
let stopLifecycle

async function start() {
  const config = validateRuntimeConfig()
  console.log(`[ParkWise] Loading configuration from ${config.envFile}`)

  try {
    await pool.query('SELECT 1 AS mysql_ready')
    const schema = await verifyDatabaseSchema(query)
    console.log(`[ParkWise] MySQL schema verified: ${schema.database} (${schema.tablesVerified} tables, ${schema.policyRows} policy records, MySQL ${schema.serverVersion}).`)
  } catch (error) {
    const mapped = databaseErrorMessages[error.code] || error.message
    throw new Error(`MySQL preflight failed (${error.code || 'UNKNOWN'}): ${mapped}`)
  }

  await ensureInitialAdmin()
  stopLifecycle = startReservationLifecycle()

  const port = config.port
  server = app.listen(port, '0.0.0.0', () => {
    console.log(`\n  ParkWise API listening on http://localhost:${port}`)
    console.log('  Database: MySQL (required; no demo or in-memory mode)')
    console.log(`  Python rule engine: ${process.env.PYTHON_ENGINE_URL || 'http://127.0.0.1:5001'}`)
    console.log('  Account recovery: administrator-reviewed request and temporary password')
  console.log('  Note: no demo data or fallback database is enabled.\n')
  })
  server.on('error', error => {
    console.error(`[ParkWise] API listener failed: ${error.message}`)
    process.exitCode = 1
  })
}

async function shutdown(signal) {
  console.log(`\n[ParkWise] Received ${signal}; shutting down...`)
  if (stopLifecycle) stopLifecycle()
  if (server) await new Promise(resolve => server.close(resolve))
  await pool.end().catch(() => {})
  process.exit(0)
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))

start().catch(async error => {
  console.error(`\n[ParkWise STARTUP FAILED] ${error.message}`)
  console.error('The API was not opened. Fix the configuration/database issue above, then run npm run dev again.\n')
  await pool.end().catch(() => {})
  process.exitCode = 1
})

export default app
