import { saveConversationList } from '../models/conversationModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { listConversations, saveConversationMessages, deleteConversationMessages } from '../models/conversationModel.js';
import { indexConversation } from '../services/searchService.js';

export async function conversationsAction({ request, env, username, searchService }) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return methodNotAllowed(['GET', 'POST']);
    }
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    if (request.method === 'GET') {
      try {
        const listRaw = await listConversations(env, username);
        return jsonResponse({ conversations: listRaw || [] });
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }
    try {
      const id = crypto.randomUUID();
      const title = 'New Chat';
      const listRaw = await listConversations(env, username);
      const conversations = listRaw || [];
      conversations.unshift({ id, title, updated_at: Date.now() });
      await saveConversationList(env, username, conversations);
      await saveConversationMessages(env, username, id, [], { title });
      indexConversation(searchService, username, { id, title, updated_at: Date.now() }).catch(() => {});
      return jsonResponse({ id, title });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function conversationsByIdAction({ request, env, p, username, searchService }) {
    if (request.method !== 'DELETE') return methodNotAllowed(['DELETE']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    const id = p.split('/').pop();
    try {
      const listRaw = await listConversations(env, username);
      let conversations = listRaw || [];
      conversations = conversations.filter(c => c.id !== id);
      await saveConversationList(env, username, conversations);
      await deleteConversationMessages(env, username, id);
      searchService.deleteIndex(`conv:${username}:${id}`).catch(() => {});
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }
