import { getIndexStatus } from '../models/indexStatusModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { listConversations, loadConversationMessages } from '../models/conversationModel.js';
import { indexConversation, indexMemory } from '../services/searchService.js';
import { listMemories, selectRelevantMemories } from '../models/memoryModel.js';

export async function reindexAction({ request, env, username, searchService }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    if (!searchService || !searchService.enabled) {
      return jsonResponse({ error: 'AI Search is not configured.' }, 501);
    }
    try {
      const conversations = (await listConversations(env, username)) || [];
      let indexed = 0;
      let failed = 0;
      for (const conv of conversations) {
        await indexConversation(searchService, username, conv);
        const status = await getIndexStatus(env, `conv:${username}:${conv.id}`);
        if (status && status.status === 'failed') failed++; else indexed++;
      }
      const memories = (await listMemories(env, username)) || [];
      await indexMemory(searchService, username, memories);
      const memStatus = await getIndexStatus(env, `mem:${username}`);
      return jsonResponse({
        reindexed: indexed,
        failed,
        memoriesReindexed: !memStatus || memStatus.status !== 'failed',
        total: conversations.length,
      });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function searchAction({ request, env, url, username }) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    const query = (url.searchParams.get('query') || '').trim();
    if (!query) return jsonResponse({ results: [] });
    if (query.length > 200) return jsonResponse({ error: 'Search query is too long (max 200 characters).' }, 400);
    try {
      const conversations = (await listConversations(env, username)) || [];
      const needle = query.toLowerCase();
      const results = [];
      for (const conv of conversations) {
        const title = conv.title || 'Session';
        const titleMatch = title.toLowerCase().includes(needle);
        let snippet = '';
        let messageMatch = false;
        const messages = await loadConversationMessages(env, username, conv.id);
        for (const m of messages) {
          const content = m.content || '';
          const idx = content.toLowerCase().indexOf(needle);
          if (idx !== -1) {
            messageMatch = true;
            const start = Math.max(0, idx - 40);
            const end = Math.min(content.length, idx + needle.length + 60);
            snippet = (start > 0 ? '…' : '') + content.slice(start, end) + (end < content.length ? '…' : '');
            break;
          }
        }
        if (titleMatch || messageMatch) {
          results.push({ conversationId: conv.id, title, snippet: snippet || title, titleMatch, updatedAt: conv.updated_at || 0 });
        }
      }
      results.sort((a, b) => (b.titleMatch - a.titleMatch) || (b.updatedAt - a.updatedAt));
      return jsonResponse({ results: results.slice(0, 15).map(({ conversationId, title, snippet }) => ({ conversationId, title, snippet })) });
    } catch (err) {
      console.error('Search error:', err);
      return jsonResponse({ results: [], error: err.message });
    }
  }

export async function searchAiAction({ request, env, username, searchService }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    if (!searchService || !searchService.enabled) {
      return jsonResponse({ error: 'AI Search is not configured. Add AI_SEARCH or MY_SEARCH binding.' }, 501);
    }
    try {
      const { query } = await request.json();
      if (!query || !query.trim()) return jsonResponse({ error: 'Query is required' }, 400);
      if (query.length > 200) return jsonResponse({ error: 'Search query is too long (max 200 characters).' }, 400);

      const searchResults = await searchService.search(query, {
        limit: 10,
        filter: { username },
        idPrefix: `conv:${username}:`,
      });
      let results = searchResults.results || searchResults.hits || [];
      results = results.filter(r => {
        const data = r.data || r;
        return data && data.username === username;
      });

      const allMemories = (await listMemories(env, username)) || [];
      const relevantMemories = selectRelevantMemories(allMemories, query);

      let context = "Based on the user's conversation history, here are relevant excerpts:\n\n";
      if (results.length > 0) {
        results.forEach((r, i) => {
          const data = r.data || r;
          context += `[Conversation ${i + 1}: ${data.title || 'Untitled'}]\n`;
          if (data.userMessages) context += `User: ${data.userMessages.slice(0, 1000)}\n`;
          if (data.assistantMessages) context += `Assistant: ${data.assistantMessages.slice(0, 1000)}\n`;
          context += '\n';
        });
      } else {
        context += "No relevant conversations found.\n";
      }
      if (relevantMemories.length > 0) {
        context += `\nWhat's remembered about this user:\n${relevantMemories.map(m => `- ${m.text}`).join('\n')}\n`;
      }

      const chatResult = await searchService.chat([
        { role: 'system', content: 'You are a helpful assistant that answers questions about the user\'s past conversations. Use the provided context to give accurate, helpful answers. Be concise and natural.' },
        { role: 'user', content: `Context from conversations:\n${context}\n\nUser question: ${query}` }
      ]);

      if (chatResult && chatResult.choices && chatResult.choices[0]) {
        return jsonResponse({
          answer: chatResult.choices[0].message?.content || chatResult.choices[0].text || '',
          sources: results.map(r => {
            const data = r.data || r;
            return { conversationId: data.conversationId, title: data.title, snippet: (data.userMessages || '').slice(0, 200) };
          })
        });
      }

      return jsonResponse({
        answer: null,
        sources: results.map(r => {
          const data = r.data || r;
          return { conversationId: data.conversationId, title: data.title, snippet: (data.userMessages || '').slice(0, 200) };
        })
      });
    } catch (err) {
      console.error('AI Search chat error:', err);
      return jsonResponse({ error: err.message }, 500);
    }
  }
