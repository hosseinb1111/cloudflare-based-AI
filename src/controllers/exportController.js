import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { loadConversationMessages, listConversations } from '../models/conversationModel.js';
import { resolveImageForModel } from '../models/attachmentModel.js';
import { buildExportResponse } from '../views/exportView.js';

export async function exportAction({ request, env, url, username }) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    const conversationId = url.searchParams.get('conversationId');
    const format = (url.searchParams.get('format') || 'markdown').toLowerCase();
    if (!conversationId) return jsonResponse({ error: 'Missing conversationId' }, 400);
    try {
      const messages = await loadConversationMessages(env, username, conversationId);
      const listRaw = (await listConversations(env, username)) || [];
      const conv = listRaw.find(c => c.id === conversationId) || { id: conversationId, title: 'Chat Export', updated_at: Date.now() };
      const MAX_EXPORT_MESSAGES = 2000;
      let exportMessages = messages;
      if (messages.length > MAX_EXPORT_MESSAGES) {
        exportMessages = messages.slice(messages.length - MAX_EXPORT_MESSAGES);
        exportMessages = [
          { role: 'system', content: `[Export truncated: showing the most recent ${MAX_EXPORT_MESSAGES} of ${messages.length} messages]`, created_at: exportMessages[0]?.created_at },
          ...exportMessages,
        ];
      }
      exportMessages = await Promise.all(exportMessages.map(async m => {
        if (!m.images || m.images.length === 0) return m;
        const resolvedImages = (await Promise.all(
          m.images.map(src => resolveImageForModel(env, username, src))
        )).filter(Boolean);
        return { ...m, images: resolvedImages };
      }));
      return buildExportResponse(conv, exportMessages, format);
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }
