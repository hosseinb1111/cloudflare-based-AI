export const AUTH_RL_WINDOW_MS = 10 * 60 * 1000;

export const AUTH_RL_MAX_ATTEMPTS = 10;

export const AUTH_RL_BACKOFF_AFTER = 5;

export const AUTH_RL_BACKOFF_STEP_MS = 5000;

export function getClientIp(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}

export async function checkAuthRateLimit(env, key) {
  const rlKey = `rl:auth:${key}`;
  const now = Date.now();
  let data = await env.KV.get(rlKey, 'json');
  if (!data || now > data.resetTime) {
    data = { count: 0, resetTime: now + AUTH_RL_WINDOW_MS, failures: 0, blockedUntil: 0 };
  }
  if (data.blockedUntil && now < data.blockedUntil) {
    return { allowed: false, retryAfterMs: data.blockedUntil - now, data, rlKey };
  }
  if (data.count >= AUTH_RL_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMs: data.resetTime - now, data, rlKey };
  }
  data.count++;
  await env.KV.put(rlKey, JSON.stringify(data), { expirationTtl: Math.ceil(AUTH_RL_WINDOW_MS / 1000) + 60 });
  return { allowed: true, retryAfterMs: 0, data, rlKey };
}

export async function recordAuthFailure(env, rlKey, data) {
  data.failures = (data.failures || 0) + 1;
  if (data.failures >= AUTH_RL_BACKOFF_AFTER) {
    const extra = data.failures - AUTH_RL_BACKOFF_AFTER + 1;
    data.blockedUntil = Date.now() + extra * AUTH_RL_BACKOFF_STEP_MS;
  }
  await env.KV.put(rlKey, JSON.stringify(data), { expirationTtl: Math.ceil(AUTH_RL_WINDOW_MS / 1000) + 60 });
}

export async function recordAuthSuccess(env, rlKey) {
  await env.KV.delete(rlKey).catch(() => {});
}
