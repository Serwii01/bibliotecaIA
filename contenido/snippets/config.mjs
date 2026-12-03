export function requireEnv(env, keys) {
  const missing = keys.filter(key => typeof env[key] !== 'string' || !env[key].trim());
  if (missing.length) throw new Error('Faltan variables: ' + missing.join(', '));
  return Object.fromEntries(keys.map(key => [key, env[key]]));
}
