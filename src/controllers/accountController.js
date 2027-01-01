import { deleteUserRecords } from '../models/userModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { listConversations, deleteConversationMessages } from '../models/conversationModel.js';

export async function accountAction({ request, env, username, searchService }) {
    if (request.method !== 'DELETE') return methodNotAllowed(['DELETE']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    try {
      const conversations = (await listConversations(env, username)) || [];
      for (const conv of conversations) {
        await deleteConversationMessages(env, username, conv.id);
        searchService.deleteIndex(`conv:${username}:${conv.id}`).catch(() => {});
      }
      await Promise.all([
        deleteUserRecords(env, username),
      ]);
      searchService.deleteIndex(`mem:${username}`).catch(() => {});
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
}
