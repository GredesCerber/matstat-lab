/** Classify a persisted last-results key by the version encoded in its namespace. */
export function classifyLastResultsKey(key) {
  if (typeof key !== 'string') return { supported: false, reason: 'invalid_key' };
  const match = /^statum-lab:v(\d+):([a-z-]+)$/.exec(key);
  if (!match) return { supported: false, reason: 'invalid_key' };
  const version = Number(match[1]);
  if (match[1] !== String(version)) return { supported: false, version, reason: 'noncanonical_version' };
  if (version !== 1) return { supported: false, version, reason: 'unsupported_version' };
  return { supported: true, version, module: match[2] };
}
