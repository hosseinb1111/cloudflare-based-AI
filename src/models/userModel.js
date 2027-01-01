
export function getUser(env, username, type) {
  return env.KV.get(`user:${username}`, type);
}

export function saveUser(env, username, record) {
  return env.KV.put(`user:${username}`, JSON.stringify(record));
}

export function deleteUserRecords(env, username) {
  const keys = ['', ':convs', ':memories', ':memory_settings'];
  return Promise.all(keys.map(k => env.KV.delete(`user:${username}${k}`)));
}
