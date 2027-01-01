
export function getCounter(env, key) {
  return env.KV.get(key, 'json');
}

export function saveCounter(env, key, data) {
  return env.KV.put(key, JSON.stringify(data), { expirationTtl: 120 });
}
