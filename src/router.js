import { SearchService } from './services/searchService.js';
import { authenticate } from './services/authService.js';
import { healthAction } from './controllers/healthController.js';
import { signupAction, loginAction } from './controllers/authController.js';
import { methodNotAllowed, jsonNotFound } from './views/jsonView.js';
import { reindexAction, searchAction, searchAiAction } from './controllers/searchController.js';
import { attachmentsByIdAction } from './controllers/attachmentsController.js';
import { conversationsAction, conversationsByIdAction } from './controllers/conversationController.js';
import { messagesAction } from './controllers/messageController.js';
import { chatPendingAction, chatCancelAction, chatAction } from './controllers/chatController.js';
import { memoriesAction, memoriesSettingsAction, memoriesByIdAction } from './controllers/memoryController.js';
import { accountAction } from './controllers/accountController.js';
import { exportAction } from './controllers/exportController.js';

export async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const searchService = new SearchService(env);
  const traceId = crypto.randomUUID();
  const p = url.pathname;
  const username = await authenticate(request, env);
  const c = { request, env, ctx, url, p, username, searchService, traceId };
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (p === '/api/health') return healthAction(c);
  if (p === '/api/signup') return signupAction(c);
  if (p === '/api/login') return loginAction(c);
  if (p === '/api/reindex') return reindexAction(c);
  if (p.startsWith('/api/attachments/')) return attachmentsByIdAction(c);
  if (p === '/api/conversations') return conversationsAction(c);
  if (p.startsWith('/api/conversations/')) return conversationsByIdAction(c);
  if (p === '/api/messages') return messagesAction(c);
  if (p === '/api/chat/pending') return chatPendingAction(c);
  if (p === '/api/chat/cancel') return chatCancelAction(c);
  if (p === '/api/memories') return memoriesAction(c);
  if (p === '/api/memories/settings') return memoriesSettingsAction(c);
  if (p === '/api/account') return accountAction(c);
  if (p.startsWith('/api/memories/')) return memoriesByIdAction(c);
  if (p === '/api/search') return searchAction(c);
  if (p === '/api/export') return exportAction(c);
  if (p === '/api/chat') return chatAction(c);
  if (p === '/api/search-ai') return searchAiAction(c);
  return jsonNotFound();
}
