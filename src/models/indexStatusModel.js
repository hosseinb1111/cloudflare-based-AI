
export function getIndexStatus(env, key) {
  return env.KV.get(`index_status:${key}`, 'json');
}
