import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { listMemories, getMemorySettings, memoryLifecycleStatus, saveMemories, saveMemorySettings } from '../models/memoryModel.js';
import { indexMemory } from '../services/searchService.js';

export async function memoriesAction({ request, env, username, searchService }) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return methodNotAllowed(['GET', 'POST']);
    }
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);

    if (request.method === 'GET') {
      try {
        const memories = (await listMemories(env, username)) || [];
        const settings = (await getMemorySettings(env, username)) || { autoMemoryEnabled: true };
        const withStatus = memories
          .filter(m => m.status !== 'deleted')
          .map(m => ({ ...m, status: memoryLifecycleStatus(m) }));
        return jsonResponse({ memories: withStatus, autoMemoryEnabled: settings.autoMemoryEnabled !== false });
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }

    // POST
    try {
      const { text } = await request.json();
      if (!text || !text.trim()) return jsonResponse({ error: 'Memory text is required' }, 400);
      const memories = (await listMemories(env, username)) || [];
      const memory = { id: crypto.randomUUID(), text: text.trim(), source: 'manual', auto: false, confidence: 1.0, status: 'active', createdAt: Date.now(), updatedAt: Date.now(), lastUsedAt: null, useCount: 0 };
      memories.push(memory);
      await saveMemories(env, username, memories);
      indexMemory(searchService, username, memories).catch(() => {});
      return jsonResponse({ memory });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function memoriesSettingsAction({ request, env, username }) {
    if (request.method !== 'PUT') return methodNotAllowed(['PUT']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    try {
      const { autoMemoryEnabled } = await request.json();
      await saveMemorySettings(env, username, { autoMemoryEnabled: !!autoMemoryEnabled });
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function memoriesByIdAction({ request, env, p, username, searchService }) {
    if (request.method !== 'PUT' && request.method !== 'DELETE') {
      return methodNotAllowed(['PUT', 'DELETE']);
    }
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    const id = p.split('/').pop();

    if (request.method === 'PUT') {
      let body;
      try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
      const { text } = body || {};
      if (!text || !text.trim()) return jsonResponse({ error: 'Memory text is required' }, 400);
      try {
        const memories = (await listMemories(env, username)) || [];
        const idx = memories.findIndex(m => m.id === id);
        if (idx === -1) return jsonResponse({ error: 'Memory not found' }, 404);
        memories[idx].text = text.trim();
        memories[idx].updatedAt = Date.now();
        memories[idx].status = 'active';
        await saveMemories(env, username, memories);
        indexMemory(searchService, username, memories).catch(() => {});
        return jsonResponse({ success: true, memory: memories[idx] });
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }

    // DELETE
    try {
      let memories = (await listMemories(env, username)) || [];
      memories = memories.filter(m => m.id !== id);
      await saveMemories(env, username, memories);
      indexMemory(searchService, username, memories).catch(() => {});
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }
