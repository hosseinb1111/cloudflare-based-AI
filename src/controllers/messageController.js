import { saveConversationList } from '../models/conversationModel.js';
import { listConversations } from '../models/conversationModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { loadConversationMessages, saveConversationMessages } from '../models/conversationModel.js';
import { indexConversation } from '../services/searchService.js';

export async function messagesAction({ request, env, url, username, searchService }) {
    if (request.method !== 'GET' && request.method !== 'PUT') {
      return methodNotAllowed(['GET', 'PUT']);
    }
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);

    if (request.method === 'GET') {
      const conversationId = url.searchParams.get('conversationId');
      if (!conversationId) return jsonResponse({ error: 'Missing conversationId' }, 400);
      try {
        const messages = await loadConversationMessages(env, username, conversationId);
        return jsonResponse({ messages: messages || [] });
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }

    // PUT
    let body;
    try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
    const { conversationId, messages } = body || {};
    if (!conversationId || !Array.isArray(messages)) return jsonResponse({ error: 'Invalid payload' }, 400);
    try {
      await saveConversationMessages(env, username, conversationId, messages);
      const listRaw = await listConversations(env, username);
      let conversations = listRaw || [];
      const convIndex = conversations.findIndex(c => c.id === conversationId);
      if (convIndex !== -1) {
        conversations[convIndex].updated_at = Date.now();
        await saveConversationList(env, username, conversations);
        indexConversation(searchService, username, conversations[convIndex]).catch(() => {});
      }
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }
