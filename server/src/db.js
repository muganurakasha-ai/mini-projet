import './config.js'
import mysql from 'mysql2/promise'

export const DB_MODE = 'mysql'
export const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'parkwise_campus',
  waitForConnections: true,
  connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  timezone: 'Z',
  dateStrings: true,
  decimalNumbers: true,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
})

export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params)
  return rows
}

export async function withTransaction(task) {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const result = await task(connection)
    await connection.commit()
    return result
  } catch (error) {
    try { await connection.rollback() } catch (rollbackError) {
      console.error('[ParkWise DB] Rollback failed:', rollbackError.message)
    }
    throw error
  } finally {
    connection.release()
  }
}
