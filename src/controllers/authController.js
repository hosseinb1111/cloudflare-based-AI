import { saveUser } from '../models/userModel.js';
import { getUser } from '../models/userModel.js';
import { getClientIp, checkAuthRateLimit, recordAuthSuccess, recordAuthFailure } from '../middleware/rateLimit.js';
import { jsonResponse, methodNotAllowed } from '../views/jsonView.js';
import { generateSalt, hashPassword, createToken } from '../services/authService.js';

export async function handleSignup(request, env) {
  const ip = getClientIp(request);
  const ipLimit = await checkAuthRateLimit(env, `signup:ip:${ip}`);
  if (!ipLimit.allowed) return jsonResponse({ error: 'Too many signup attempts. Please try again later.' }, 429);

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
  const { username, password } = body || {};
  if (!username || !password || typeof username !== 'string' || typeof password !== 'string' ||
      username.length < 3 || username.length > 32 || password.length < 6 || password.length > 256 ||
      !/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return jsonResponse({ error: 'Invalid username or password (username: 3-32 alphanumeric chars, password: min 6 chars)' }, 400);
  }
  const existing = await getUser(env, username);
  if (existing) return jsonResponse({ error: 'Username already exists' }, 409);
  const salt = generateSalt();
  const hash = await hashPassword(password, salt, env);
  const record = { passwordHash: hash, salt, createdAt: Date.now() };
  await saveUser(env, username, record);
  // Best-effort race check: KV has no atomic compare-and-swap on the free
  // plan, so this can't be made fully safe without a Durable Object. This
  // re-read at least catches same-isolate races and logs a warning.
  const verify = await getUser(env, username, 'json');
  if (verify && verify.createdAt !== record.createdAt) {
    console.error(JSON.stringify({ event: 'signup_race_detected', username }));
  }
  await recordAuthSuccess(env, ipLimit.rlKey);
  const token = await createToken(username, env);
  return jsonResponse({ token });
}

export async function handleLogin(request, env) {
  const ip = getClientIp(request);
  const ipLimit = await checkAuthRateLimit(env, `login:ip:${ip}`);
  if (!ipLimit.allowed) return jsonResponse({ error: 'Too many login attempts from this network. Please try again later.' }, 429);

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
  const { username, password } = body || {};
  if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
    return jsonResponse({ error: 'Missing credentials' }, 400);
  }
  const userLimit = await checkAuthRateLimit(env, `login:user:${username}`);
  if (!userLimit.allowed) return jsonResponse({ error: 'Too many failed attempts for this account. Please try again later.' }, 429);
  const userData = await getUser(env, username, 'json');
  let salt;
  if (userData && userData.salt) salt = userData.salt;
  else if (userData) salt = username;
  else salt = generateSalt();
  const hash = await hashPassword(password, salt, env);

  if (!userData || hash !== userData.passwordHash) {
    await recordAuthFailure(env, ipLimit.rlKey, ipLimit.data);
    await recordAuthFailure(env, userLimit.rlKey, userLimit.data);
    return jsonResponse({ error: 'Invalid credentials' }, 401);
  }
  if (!userData.salt) {
    const newSalt = generateSalt();
    const newHash = await hashPassword(password, newSalt, env);
    await saveUser(env, username, { ...userData, passwordHash: newHash, salt: newSalt });
  }
  await recordAuthSuccess(env, ipLimit.rlKey);
  await recordAuthSuccess(env, userLimit.rlKey);
  const token = await createToken(username, env);
  return jsonResponse({ token });
}

export async function signupAction({ request, env }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    return handleSignup(request, env);
  }

export async function loginAction({ request, env }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    return handleLogin(request, env);
  }
