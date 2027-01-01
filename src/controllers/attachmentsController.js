import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { listConversations } from '../models/conversationModel.js';
import { attachmentR2Key } from '../models/attachmentModel.js';

export async function attachmentsByIdAction({ request, env, url, p, username }) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    if (!env.ATTACHMENTS) return jsonResponse({ error: 'Attachment storage is not configured.' }, 501);
    const attachmentId = p.slice('/api/attachments/'.length);
    const conversationId = url.searchParams.get('conversationId');
    if (!attachmentId || !conversationId) return jsonResponse({ error: 'Missing attachment id or conversationId' }, 400);
    const ownedConvs = (await listConversations(env, username)) || [];
    if (!ownedConvs.some(c => c.id === conversationId)) return jsonResponse({ error: 'Not found' }, 404);
    try {
      const obj = await env.ATTACHMENTS.get(attachmentR2Key(username, conversationId, attachmentId));
      if (!obj) return jsonResponse({ error: 'Not found' }, 404);
      return new Response(obj.body, {
        headers: {
          'Content-Type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream',
          'Cache-Control': 'private, max-age=31536000, immutable',
        },
      });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }
