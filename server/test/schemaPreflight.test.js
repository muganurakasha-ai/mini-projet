import test from 'node:test'
import assert from 'node:assert/strict'
import { REQUIRED_TABLES, verifyDatabaseSchema } from '../src/services/schemaPreflight.js'

const baseMetadata = [{ databaseName: 'parkwise_campus', serverVersion: '8.0.36' }]
const tableRows = REQUIRED_TABLES.map(tableName => ({ tableName }))
const columns = [
  ['users', 'user_id'], ['users', 'username'], ['users', 'institutional_id'], ['users', 'full_name'], ['users', 'email'], ['users', 'phone'], ['users', 'password_hash'], ['users', 'role'], ['users', 'account_status'], ['users', 'last_login_at'], ['users', 'must_change_password'], ['users', 'accessibility_approved'],
  ['institutional_roster', 'institutional_id'], ['institutional_roster', 'approved_role'], ['institutional_roster', 'is_active'],
  ['vehicles', 'vehicle_id'], ['vehicles', 'user_id'], ['vehicles', 'registration_number'], ['vehicles', 'vehicle_type'], ['vehicles', 'permit_status'], ['vehicles', 'permit_valid_until'],
  ['parking_zones', 'zone_id'], ['parking_zones', 'zone_code'], ['parking_zones', 'zone_name'], ['parking_zones', 'allowed_roles'], ['parking_zones', 'zone_type'], ['parking_zones', 'is_active'],
  ['parking_slots', 'slot_id'], ['parking_slots', 'zone_id'], ['parking_slots', 'slot_number'], ['parking_slots', 'vehicle_type'], ['parking_slots', 'operational_status'], ['parking_slots', 'is_archived'], ['parking_slots', 'reserved_for_role'],
  ['zone_capacity_allocations', 'zone_id'], ['zone_capacity_allocations', 'account_role'], ['zone_capacity_allocations', 'vehicle_type'], ['zone_capacity_allocations', 'slot_count'],
  ['rule_configs', 'rule_key'], ['rule_configs', 'rule_value'], ['rule_configs', 'is_active'],
  ['reservations', 'reservation_id'], ['reservations', 'reservation_code'], ['reservations', 'user_id'], ['reservations', 'vehicle_id'], ['reservations', 'slot_id'], ['reservations', 'start_time'], ['reservations', 'end_time'], ['reservations', 'status'], ['reservations', 'qr_token'], ['reservations', 'checkin_time'], ['reservations', 'exit_declared_at'], ['reservations', 'checkout_time'],
].map(([tableName, columnName]) => ({ tableName, columnName }))

function completeQuery(sql) {
  if (sql.includes('SELECT DATABASE()')) return baseMetadata
  if (sql.includes('information_schema.tables')) return tableRows
  if (sql.includes('information_schema.columns')) return columns
  if (sql.includes('information_schema.triggers')) return [{ triggerName: 'trg_audit_no_update' }, { triggerName: 'trg_audit_no_delete' }]
  if (sql.includes('COUNT(*) AS total')) return [{ total: 17 }]
  throw new Error(`Unexpected SQL in schema preflight test: ${sql}`)
}

test('schema preflight accepts a complete MySQL 8 ParkWise schema', async () => {
  const result = await verifyDatabaseSchema(completeQuery)
  assert.equal(result.database, 'parkwise_campus')
  assert.equal(result.serverVersion, '8.0.36')
  assert.equal(result.tablesVerified, 17)
  assert.equal(result.policyRows, 17)
})

test('schema preflight rejects MariaDB / non-MySQL 8 versions', async () => {
  const query = async sql => sql.includes('SELECT DATABASE()')
    ? [{ databaseName: 'parkwise_campus', serverVersion: '10.11.6-MariaDB' }]
    : completeQuery(sql)
  await assert.rejects(() => verifyDatabaseSchema(query), /requires MySQL 8\.0 or newer/)
})

test('schema preflight identifies missing tables before the server starts', async () => {
  const query = async sql => sql.includes('information_schema.tables')
    ? tableRows.filter(row => row.tableName !== 'zone_capacity_allocations')
    : completeQuery(sql)
  await assert.rejects(() => verifyDatabaseSchema(query), /missing ParkWise tables: zone_capacity_allocations/)
})

test('schema preflight identifies a mismatched table layout', async () => {
  const query = async sql => sql.includes('information_schema.columns')
    ? columns.filter(row => !(row.tableName === 'users' && row.columnName === 'password_hash'))
    : completeQuery(sql)
  await assert.rejects(() => verifyDatabaseSchema(query), /Missing columns: users\.password_hash/)
})

test('schema preflight rejects a missing audit immutability trigger', async () => {
  const query = async sql => sql.includes('information_schema.triggers')
    ? [{ triggerName: 'trg_audit_no_update' }]
    : completeQuery(sql)
  await assert.rejects(() => verifyDatabaseSchema(query), /audit immutability triggers are missing: trg_audit_no_delete/)
})

test('schema preflight rejects an empty rule configuration table', async () => {
  const query = async sql => sql.includes('COUNT(*) AS total') ? [{ total: 0 }] : completeQuery(sql)
  await assert.rejects(() => verifyDatabaseSchema(query), /rule_configs table is empty/)
})
