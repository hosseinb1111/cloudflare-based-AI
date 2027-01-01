import { loadConversationMessages } from '../models/conversationModel.js';

export class SearchService {
  constructor(env) {
    this.env = env;
    this.instance = this._resolveBinding();
    this.enabled = !!this.instance;
  }
  _resolveBinding() {
    if (this.env.AI_SEARCH && typeof this.env.AI_SEARCH.get === 'function') {
      try { return this.env.AI_SEARCH.get('default'); } catch (e) {}
    }
    const directKeys = ['MY_SEARCH', 'SEARCH', 'AI_SEARCH_INSTANCE'];
    for (const key of directKeys) {
      if (this.env[key] && typeof this.env[key].search === 'function') return this.env[key];
    }
    return null;
  }
  async search(query, options = {}) {
    if (!this.enabled || !this.instance) return { results: [] };
    try {
      const result = await this.instance.search(query, options);
      return result || { results: [] };
    } catch (err) {
      console.error('AI Search error:', err);
      return { results: [] };
    }
  }
  async chat(messages, options = {}) {
    if (!this.enabled || !this.instance) return null;
    try {
      if (typeof this.instance.chatCompletions === 'function') {
        return await this.instance.chatCompletions(messages, options);
      }
      return null;
    } catch (err) {
      console.error('AI Search chat error:', err);
      return null;
    }
  }
  async index(id, data) {
    if (!this.enabled || !this.instance) return;
    const statusKey = `index_status:${id}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        if (typeof this.instance.put === 'function') await this.instance.put(id, data);
        else if (typeof this.instance.index === 'function') await this.instance.index(id, data);
        await this.env.KV.put(statusKey, JSON.stringify({ status: 'ok', lastIndexedAt: Date.now() }), { expirationTtl: 60 * 60 * 24 * 30 }).catch(() => {});
        return;
      } catch (err) {
        console.error(`AI Search index error (attempt ${attempt}):`, err);
        if (attempt === 2) {
          await this.env.KV.put(statusKey, JSON.stringify({ status: 'failed', lastAttemptAt: Date.now(), error: String(err && err.message ? err.message : err) }), { expirationTtl: 60 * 60 * 24 * 30 }).catch(() => {});
        } else {
          await new Promise(r => setTimeout(r, 300));
        }
      }
    }
  }
  async deleteIndex(id) {
    if (!this.enabled || !this.instance) return;
    try {
      if (typeof this.instance.delete === 'function') await this.instance.delete(id);
    } catch (err) {
      console.error('AI Search delete index error:', err);
    }
  }
}

export async function indexConversation(searchService, username, conv) {
  if (!searchService || !searchService.enabled) return;
  try {
    const messages = await loadConversationMessages(searchService.env, username, conv.id);
    const userMsgs = messages.filter(m => m.role === 'user').map(m => m.content).join('\n');
    const assistantMsgs = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n');
    await searchService.index(`conv:${username}:${conv.id}`, {
      conversationId: conv.id,
      username,
      title: conv.title || 'Session',
      userMessages: userMsgs.slice(0, 5000),
      assistantMessages: assistantMsgs.slice(0, 5000),
      updatedAt: conv.updated_at || Date.now(),
    });
  } catch (err) {
    console.error('Index conversation error:', err);
  }
}

export async function indexMemory(searchService, username, memories) {
  if (!searchService || !searchService.enabled) return;
  try {
    const memoryTexts = memories.filter(m => m.status !== 'deleted').map(m => m.text).join('\n');
    await searchService.index(`mem:${username}`, {
      username,
      type: 'memory',
      memories: memoryTexts.slice(0, 4000),
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.error('Index memory error:', err);
  }
}
