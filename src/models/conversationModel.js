export const CONV_PAGE_SIZE = 40;

export function convMetaKey(username, conversationId) { return `user:${username}:conv:${conversationId}:meta`; }

export function convPageKey(username, conversationId, pageIndex) { return `user:${username}:conv:${conversationId}:page:${pageIndex}`; }

export function convLegacyKey(username, conversationId) { return `user:${username}:conv:${conversationId}`; }

export async function loadConversationMeta(env, username, conversationId) {
  return await env.KV.get(convMetaKey(username, conversationId), 'json');
}

export async function loadConversationMessages(env, username, conversationId) {
  const meta = await loadConversationMeta(env, username, conversationId);
  if (meta) {
    const pageCount = meta.pageCount || 0;
    if (pageCount === 0) return [];
    const pages = await Promise.all(
      Array.from({ length: pageCount }, (_, i) => env.KV.get(convPageKey(username, conversationId, i), 'json'))
    );
    return pages.flatMap(p => p || []);
  }
  const legacy = await env.KV.get(convLegacyKey(username, conversationId), 'json');
  return legacy || [];
}

export async function saveConversationMessages(env, username, conversationId, messages, extraMeta = {}) {
  const wasLegacy = !(await loadConversationMeta(env, username, conversationId));
  const stamped = messages.map((m, i) => {
    if (!m.messageId) m.messageId = `${conversationId}:${i}:${m.created_at || m.createdAt || Date.now()}`;
    if (!m.conversationId) m.conversationId = conversationId;
    return m;
  });
  const priorMeta = await loadConversationMeta(env, username, conversationId);
  const priorPageCount = priorMeta ? (priorMeta.pageCount || 0) : 0;
  const pages = [];
  for (let i = 0; i < stamped.length; i += CONV_PAGE_SIZE) pages.push(stamped.slice(i, i + CONV_PAGE_SIZE));
  const writes = pages.map((page, i) => env.KV.put(convPageKey(username, conversationId, i), JSON.stringify(page)));
  if (priorPageCount > pages.length) {
    for (let k = pages.length; k < priorPageCount; k++) {
      writes.push(env.KV.delete(convPageKey(username, conversationId, k)).catch(() => {}));
    }
  }
  await Promise.all(writes);
  const now = Date.now();
  const lastMsg = stamped[stamped.length - 1];
  const meta = {
    id: conversationId,
    title: extraMeta.title || (priorMeta && priorMeta.title) || 'New Chat',
    createdAt: (priorMeta && priorMeta.createdAt) || now,
    updatedAt: now,
    messageCount: stamped.length,
    lastMessageAt: lastMsg ? (lastMsg.createdAt || lastMsg.created_at || now) : ((priorMeta && priorMeta.lastMessageAt) || null),
    lastGenerationId: extraMeta.lastGenerationId || (priorMeta && priorMeta.lastGenerationId) || null,
    pageCount: pages.length,
  };
  await env.KV.put(convMetaKey(username, conversationId), JSON.stringify(meta));
  if (wasLegacy) env.KV.delete(convLegacyKey(username, conversationId)).catch(() => {});
  return stamped;
}

export async function appendConversationMessage(env, username, conversationId, message, extraMeta = {}) {
  const meta = await loadConversationMeta(env, username, conversationId);
  if (!meta) {
    const legacy = (await env.KV.get(convLegacyKey(username, conversationId), 'json')) || [];
    legacy.push(message);
    await saveConversationMessages(env, username, conversationId, legacy, extraMeta);
    return;
  }
  const pageCount = meta.pageCount || 0;
  let targetPageIndex = Math.max(0, pageCount - 1);
  let page = pageCount > 0 ? ((await env.KV.get(convPageKey(username, conversationId, targetPageIndex), 'json')) || []) : [];
  if (page.length >= CONV_PAGE_SIZE) {
    targetPageIndex = pageCount;
    page = [];
  }
  const index = meta.messageCount || 0;
  if (!message.messageId) message.messageId = `${conversationId}:${index}:${message.created_at || message.createdAt || Date.now()}`;
  if (!message.conversationId) message.conversationId = conversationId;
  page.push(message);
  await env.KV.put(convPageKey(username, conversationId, targetPageIndex), JSON.stringify(page));
  const now = Date.now();
  meta.updatedAt = now;
  meta.messageCount = index + 1;
  meta.lastMessageAt = message.createdAt || message.created_at || now;
  meta.pageCount = targetPageIndex + 1;
  if (extraMeta.lastGenerationId) meta.lastGenerationId = extraMeta.lastGenerationId;
  if (extraMeta.title) meta.title = extraMeta.title;
  await env.KV.put(convMetaKey(username, conversationId), JSON.stringify(meta));
}

export async function deleteConversationMessages(env, username, conversationId) {
  const meta = await loadConversationMeta(env, username, conversationId);
  const tasks = [
    env.KV.delete(convLegacyKey(username, conversationId)).catch(() => {}),
    env.KV.delete(convMetaKey(username, conversationId)).catch(() => {}),
  ];
  const pageCount = meta ? (meta.pageCount || 0) : 0;
  for (let i = 0; i < pageCount; i++) tasks.push(env.KV.delete(convPageKey(username, conversationId, i)).catch(() => {}));
  await Promise.all(tasks);
  if (env.ATTACHMENTS) {
    try {
      const listed = await env.ATTACHMENTS.list({ prefix: `${username}/${conversationId}/` });
      if (listed && listed.objects && listed.objects.length) {
        await Promise.all(listed.objects.map(o => env.ATTACHMENTS.delete(o.key).catch(() => {})));
      }
    } catch (err) {
      console.error('Attachment cleanup error:', err);
    }
  }
}

export function listConversations(env, username) {
  return env.KV.get(`user:${username}:convs`, 'json');
}

export function saveConversationList(env, username, value) {
  return env.KV.put(`user:${username}:convs`, JSON.stringify(value));
}
