// Find a setting even when Vercel adds a prefix to its name (e.g. MYDB_DATABASE_URL).
export function findEnv(...names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  const keys = Object.keys(process.env).sort();
  for (const n of names) {
    const k = keys.find(k => k.endsWith('_' + n) && process.env[k]);
    if (k) return process.env[k];
  }
  return '';
}

export const databaseUrl = () => findEnv('DATABASE_URL', 'POSTGRES_URL');
export const blobToken = () => findEnv('BLOB_READ_WRITE_TOKEN');
// Newer stores connect with BLOB_STORE_ID; the Blob library then signs in automatically (OIDC).
export const blobReady = () => !!(blobToken() || findEnv('BLOB_STORE_ID'));
