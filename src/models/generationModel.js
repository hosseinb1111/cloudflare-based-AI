export const GENERATION_STALE_MS = 120000;

export function generationKey(username, conversationId) {
  return `user:${username}:conv:${conversationId}:generation`;
}

export async function getActiveGeneration(env, username, conversationId) {
  const job = await env.KV.get(generationKey(username, conversationId), 'json');
  if (job && (job.status === 'queued' || job.status === 'running')) {
    const age = Date.now() - (job.startedAt || 0);
    if (age > GENERATION_STALE_MS) {
      // Treat as stale, mark failed, and let the new request proceed.
      job.status = 'failed';
      job.error = 'Generation timed out (stale).';
      job.completedAt = Date.now();
      await putGeneration(env, username, conversationId, job, 120).catch(() => {});
      return null;
    }
    return job;
  }
  return null;
}

export async function putGeneration(env, username, conversationId, job, ttlSeconds = 600) {
  await env.KV.put(generationKey(username, conversationId), JSON.stringify(job), { expirationTtl: ttlSeconds });
}

export function getGenerationJob(env, username, conversationId) {
  return env.KV.get(generationKey(username, conversationId), 'json');
}
