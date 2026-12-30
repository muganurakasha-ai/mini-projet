const isConfiguredSecret = value => {
  const secret = String(value || '').trim()
  return secret.length >= 32 && !/^(CHANGE_ME|REPLACE_WITH|YOUR_)/i.test(secret)
}

export function validateRuntimeConfig(env = process.env) {
  const problems = []

  if (!isConfiguredSecret(env.JWT_SECRET)) {
    problems.push('JWT_SECRET in server/.env must be a unique random value of at least 32 characters.')
  }
  if (!String(env.MYSQL_HOST || '').trim()) problems.push('MYSQL_HOST is required in server/.env.')
  if (!String(env.MYSQL_USER || '').trim()) problems.push('MYSQL_USER is required in server/.env.')
  if (!String(env.MYSQL_DATABASE || '').trim()) problems.push('MYSQL_DATABASE is required in server/.env.')
  if (String(env.DB_MODE || 'mysql').toLowerCase() !== 'mysql') {
    problems.push('DB_MODE must be mysql. ParkWise does not include a demo or in-memory data mode.')
  }

  if (!String(env.ADMIN_USERNAME || '').trim()) problems.push('ADMIN_USERNAME is required in server/.env.')
  const adminPassword = String(env.ADMIN_PASSWORD || '').trim()
  if (adminPassword.length < 12 || /^(CHANGE_ME|REPLACE_WITH|YOUR_)/i.test(adminPassword)) {
    problems.push('ADMIN_PASSWORD must be a private password of at least 12 characters in server/.env.')
  }
  if (!/^\S+@\S+\.\S+$/.test(String(env.ADMIN_EMAIL || '').trim())) {
    problems.push('ADMIN_EMAIL must be a valid email address in server/.env.')
  }
  if (!String(env.ADMIN_NAME || '').trim()) problems.push('ADMIN_NAME is required in server/.env.')

  const port = Number(env.PORT || 4000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT must be a valid TCP port between 1 and 65535.')
  const mysqlPort = Number(env.MYSQL_PORT || 3306)
  if (!Number.isInteger(mysqlPort) || mysqlPort < 1 || mysqlPort > 65535) problems.push('MYSQL_PORT must be a valid TCP port between 1 and 65535.')

  if (problems.length) {
    const error = new Error(`ParkWise configuration is incomplete:\n- ${problems.join('\n- ')}`)
    error.code = 'PARKWISE_CONFIG_INVALID'
    error.status = 500
    throw error
  }

  return { port }
}
