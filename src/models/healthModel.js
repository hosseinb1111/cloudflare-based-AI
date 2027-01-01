
export async function checkKvWrite(env, traceId) {
  const key = `__health_check__:${traceId}`;
  await env.KV.put(key, '1', { expirationTtl: 30 });
  return (await env.KV.get(key)) === '1';
}
