import { checkKvWrite } from '../models/healthModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';

export async function healthAction({ request, env, url, searchService, traceId }) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    const checks = { worker: true, kv: !!env.KV, ai: !!env.AI };
    checks.search = !!(searchService && searchService.enabled);
    // Deep check (actually exercises KV read/write) only runs when a secret
    // is supplied, so casual/automated pings never cost a write.
    const deepKey = url.searchParams.get('deep');
    if (deepKey && env.HEALTH_CHECK_SECRET && deepKey === env.HEALTH_CHECK_SECRET) {
      try {
        checks.kvWrite = await checkKvWrite(env, traceId);
      } catch { checks.kvWrite = false; }
    }
    const healthy = checks.worker && checks.kv && checks.ai && checks.kvWrite !== false;
    return jsonResponse({ status: healthy ? 'ok' : 'degraded', checks, traceId }, healthy ? 200 : 503);
}
