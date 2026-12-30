/**
 * Validate the selected MySQL database before Express begins listening.
 * The callback is intentionally injected so this check can be unit-tested
 * without needing a live MySQL server.
 */
export const REQUIRED_TABLES = Object.freeze([
  'users',
  'institutional_roster',
  'visitor_requests',
  'vehicles',
  'parking_zones',
  'parking_slots',
  'rule_configs',
  'reservations',
  'reservation_rule_evaluations',
  'violations',
  'notifications',
  'notification_deliveries',
  'gate_events',
  'priority_vehicle_assignments',
  'priority_access_events',
  'zone_capacity_allocations',
  'audit_logs',
])

const REQUIRED_COLUMNS = Object.freeze({
  users: ['user_id', 'username', 'institutional_id', 'full_name', 'email', 'phone', 'password_hash', 'role', 'account_status', 'last_login_at', 'must_change_password', 'accessibility_approved'],
  institutional_roster: ['institutional_id', 'approved_role', 'is_active'],
  vehicles: ['vehicle_id', 'user_id', 'registration_number', 'vehicle_type', 'permit_status', 'permit_valid_until'],
  parking_zones: ['zone_id', 'zone_code', 'zone_name', 'allowed_roles', 'zone_type', 'is_active'],
  parking_slots: ['slot_id', 'zone_id', 'slot_number', 'vehicle_type', 'operational_status', 'is_archived', 'reserved_for_role'],
  rule_configs: ['rule_key', 'rule_value', 'is_active'],
  reservations: ['reservation_id', 'reservation_code', 'user_id', 'vehicle_id', 'slot_id', 'start_time', 'end_time', 'status', 'qr_token', 'checkin_time', 'exit_declared_at', 'checkout_time'],
})

export async function verifyDatabaseSchema(runQuery) {
  if (typeof runQuery !== 'function') throw new TypeError('verifyDatabaseSchema requires a database query function.')

  const metadataRows = await runQuery('SELECT DATABASE() AS databaseName, VERSION() AS serverVersion')
  const metadata = metadataRows?.[0]
  if (!metadata?.databaseName) {
    throw new Error('MySQL is connected, but no database is selected. Set MYSQL_DATABASE=parkwise_campus in server/.env and execute database/schema.sql.')
  }
  const configuredDatabase = String(process.env.MYSQL_DATABASE || '').trim()
  if (configuredDatabase && String(metadata.databaseName) !== configuredDatabase) {
    throw new Error(`MySQL selected database "${metadata.databaseName}" but server/.env specifies "${configuredDatabase}". Check MYSQL_DATABASE and the schema import target.`)
  }

  const serverVersion = String(metadata.serverVersion || '')
  const versionMatch = serverVersion.match(/^(\d+)\.(\d+)/)
  if (/mariadb/i.test(serverVersion) || !versionMatch || Number(versionMatch[1]) < 8) {
    throw new Error(`ParkWise requires MySQL 8.0 or newer. Detected server version: ${serverVersion || 'unknown'}.`)
  }

  const tableRows = await runQuery(
    `SELECT TABLE_NAME AS tableName
     FROM information_schema.tables
     WHERE table_schema=DATABASE() AND table_type='BASE TABLE'`,
  )
  const existingTables = new Set((tableRows || []).map(row => String(row.tableName)))
  const missingTables = REQUIRED_TABLES.filter(table => !existingTables.has(table))
  if (missingTables.length) {
    const guidance = 'The selected database is missing core ParkWise tables or may be the wrong database. Back up first and apply the operations/free-allocation migration for this release. Do not run the destructive clean-install schema over records you need to keep.'
    throw new Error(
      `The selected database "${metadata.databaseName}" is missing ParkWise tables: ${missingTables.join(', ')}. ${guidance}`,
    )
  }

  const tableNames = Object.keys(REQUIRED_COLUMNS)
  const columnPlaceholders = tableNames.map(() => '?').join(',')
  const columnRows = await runQuery(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
     FROM information_schema.columns
     WHERE table_schema=DATABASE() AND table_name IN (${columnPlaceholders})`,
    tableNames,
  )
  const columnsByTable = new Map()
  for (const row of columnRows || []) {
    const table = String(row.tableName)
    if (!columnsByTable.has(table)) columnsByTable.set(table, new Set())
    columnsByTable.get(table).add(String(row.columnName))
  }

  const missingColumns = []
  for (const [table, required] of Object.entries(REQUIRED_COLUMNS)) {
    const actual = columnsByTable.get(table) || new Set()
    for (const column of required) {
      if (!actual.has(column)) missingColumns.push(`${table}.${column}`)
    }
  }
  if (missingColumns.length) {
    throw new Error(
      `The selected database does not match this ParkWise release. Missing columns: ${missingColumns.join(', ')}. ` +
      'Apply the incremental database migrations for this release (including database/migrations/2026-11-27-archive-parking-bays.sql). Use database/schema.sql only for a brand-new empty database; it is destructive to existing ParkWise tables.',
    )
  }

  const triggerRows = await runQuery(
    `SELECT TRIGGER_NAME AS triggerName FROM information_schema.triggers
     WHERE trigger_schema=DATABASE() AND trigger_name IN ('trg_audit_no_update','trg_audit_no_delete')`,
  )
  const triggers = new Set((triggerRows || []).map(row => String(row.triggerName)))
  const missingTriggers = ['trg_audit_no_update', 'trg_audit_no_delete'].filter(name => !triggers.has(name))
  if (missingTriggers.length) {
    throw new Error(`The audit immutability triggers are missing: ${missingTriggers.join(', ')}. Re-run the complete database/schema.sql clean-install script on the ParkWise database.`)
  }

  const policyRows = await runQuery('SELECT COUNT(*) AS total FROM rule_configs')
  if (Number(policyRows?.[0]?.total || 0) === 0) {
    throw new Error('The rule_configs table is empty. Execute the complete database/schema.sql so the eligibility policy defaults are installed.')
  }

  return {
    database: String(metadata.databaseName),
    serverVersion,
    tablesVerified: REQUIRED_TABLES.length,
    policyRows: Number(policyRows[0].total),
  }
}
