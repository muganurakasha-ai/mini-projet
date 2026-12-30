import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateRuntimeConfig as validate } from './configValidation.js'

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url))
export const ENV_FILE = path.resolve(SERVER_DIR, '..', '.env')

// Always load server/.env, independent of the shell's current directory.
// Let the project file win over stale shell variables while diagnosing setup.
const dotenvResult = dotenv.config({ path: ENV_FILE, override: true })

export function validateRuntimeConfig() {
  try {
    if (dotenvResult.error) {
      throw new Error(`The required configuration file could not be loaded: ${ENV_FILE}. Create server/.env from your private local configuration and fill in its required values.`)
    }
    const result = validate(process.env)
    return {
      ...result,
      envFile: ENV_FILE,
      dotenvWarning: dotenvResult.error?.code === 'ENOENT' ? 'server/.env was not found.' : null,
    }
  } catch (error) {
    error.message = `${error.message}\nEdit ${ENV_FILE} and restart the API.`
    throw error
  }
}
