export async function extractAndSaveMemories(env, username, userMessage, assistantReply) {
  const extractionPrompt = [
    { role: 'system', content: 'You extract durable, long-term facts worth remembering about a user from a single chat exchange (e.g. their name, preferred language, favorite programming languages, coding preferences, personal preferences, ongoing projects, frequently used technologies). Ignore anything trivial, one-off, or purely about this single message. Respond with ONLY a JSON array of objects, each shaped as {"text": "<short standalone fact in third person>", "confidence": <number 0-1, how certain you are this is a durable, correctly-understood fact rather than a guess>}. Example: [{"text": "Prefers TypeScript over JavaScript", "confidence": 0.9}]. If there is nothing worth remembering, respond with an empty array: []. Do not include any text besides the JSON array.' },
    { role: 'user', content: `User message: ${userMessage.slice(0, 1000)}\n\nAssistant reply: ${assistantReply.slice(0, 1000)}` },
  ];

  let extracted = [];
  try {
    const result = await env.AI.run('@cf/meta/llama-4-scout-17b-16e-instruct', {
      messages: extractionPrompt,
      max_tokens: 300,
      temperature: 0.1,
    });
    // Support both flat and OpenAI-style response shapes
    let raw = '';
    if (result && typeof result.response === 'string') {
      raw = result.response;
    } else if (result && result.choices && result.choices[0]) {
      raw = result.choices[0].message?.content || result.choices[0].text || '';
    }
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    extracted = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    if (!Array.isArray(extracted)) extracted = [];
  } catch (err) {
    console.error('Memory extraction model call failed:', err);
    return;
  }

  extracted = extracted
    .map(f => {
      if (typeof f === 'string') return { text: f.trim(), confidence: 0.6 };
      if (f && typeof f.text === 'string') {
        const conf = typeof f.confidence === 'number' && f.confidence >= 0 && f.confidence <= 1 ? f.confidence : 0.6;
        return { text: f.text.trim(), confidence: conf };
      }
      return null;
    })
    .filter(f => f && f.text.length > 0 && f.text.length < 200)
    .slice(0, 5);
  if (extracted.length === 0) return;

  const MIN_CONFIDENCE_TO_STORE = 0.35;
  extracted = extracted.filter(f => f.confidence >= MIN_CONFIDENCE_TO_STORE);
  if (extracted.length === 0) return;

  const memories = (await listMemories(env, username)) || [];
  let changed = false;
  const now = Date.now();
  for (const fact of extracted) {
    const dup = findDuplicateMemory(memories, fact.text);
    if (dup) {
      dup.confidence = Math.min(1, Math.max(dup.confidence ?? 0.6, fact.confidence));
      dup.updatedAt = now;
      dup.status = 'active';
      changed = true;
      continue;
    }
    memories.push({
      id: crypto.randomUUID(),
      text: fact.text,
      source: 'auto',
      auto: true,
      confidence: fact.confidence,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastUsedAt: null,
      useCount: 0,
    });
    changed = true;
  }
  if (!changed) return;

  const MAX_MEMORIES = 60;
  let final = memories;
  if (final.length > MAX_MEMORIES) {
    final = [...final]
      .sort((a, b) => memoryValueScore(b, now) - memoryValueScore(a, now))
      .slice(0, MAX_MEMORIES);
  }
  await saveMemories(env, username, final);
}

export function normalizeMemoryText(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function tokenSet(text) {
  return new Set(normalizeMemoryText(text).split(' ').filter(w => w.length > 2));
}

export function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) if (setB.has(t)) intersection++;
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export const MEMORY_DUPLICATE_THRESHOLD = 0.6;

export function findDuplicateMemory(memories, candidateText) {
  const normCandidate = normalizeMemoryText(candidateText);
  const candidateTokens = tokenSet(candidateText);
  for (const m of memories) {
    if (m.status === 'deleted') continue;
    if (normalizeMemoryText(m.text) === normCandidate) return m;
    if (jaccardSimilarity(candidateTokens, tokenSet(m.text)) >= MEMORY_DUPLICATE_THRESHOLD) return m;
  }
  return null;
}

export const MEMORY_STALE_AFTER_MS = 120 * 24 * 60 * 60 * 1000;

export function memoryLifecycleStatus(memory, now = Date.now()) {
  if (memory.status === 'deleted') return 'deleted';
  const lastTouched = memory.lastUsedAt || memory.updatedAt || memory.createdAt || 0;
  if (now - lastTouched > MEMORY_STALE_AFTER_MS) return 'stale';
  return memory.status === 'stale' ? 'active' : (memory.status || 'active');
}

export function memoryValueScore(memory, now = Date.now()) {
  const confidence = typeof memory.confidence === 'number' ? memory.confidence : (memory.auto ? 0.6 : 1.0);
  const stale = memoryLifecycleStatus(memory, now) === 'stale';
  const recencyBoost = memory.lastUsedAt ? 0.15 : 0;
  const manualBoost = memory.source === 'manual' || memory.auto === false ? 0.2 : 0;
  return confidence + recencyBoost + manualBoost - (stale ? 0.3 : 0);
}

export const MAX_MEMORIES_PER_PROMPT = 8;

export const MEMORY_RELEVANCE_FLOOR = 0.08;

export function selectRelevantMemories(memories, userMessage) {
  const now = Date.now();
  const active = memories.filter(m => m.status !== 'deleted');
  if (active.length === 0) return [];
  const queryTokens = tokenSet(userMessage || '');
  const scored = active.map(m => {
    const relevance = queryTokens.size > 0 ? jaccardSimilarity(queryTokens, tokenSet(m.text)) : 0;
    const value = memoryValueScore(m, now);
    return { memory: m, score: relevance * 2 + value * 0.5, relevance };
  });
  scored.sort((a, b) => b.score - a.score);
  if (queryTokens.size > 0) {
    const relevant = scored.filter(s => s.relevance >= MEMORY_RELEVANCE_FLOOR);
    if (relevant.length > 0) return relevant.slice(0, MAX_MEMORIES_PER_PROMPT).map(s => s.memory);
  }
  return scored.slice(0, Math.min(4, MAX_MEMORIES_PER_PROMPT)).map(s => s.memory);
}

export async function touchMemoryUsage(env, username, memoryIds) {
  if (!memoryIds || memoryIds.length === 0) return;
  const key = `user:${username}:memories`;
  const memories = (await env.KV.get(key, 'json')) || [];
  const idSet = new Set(memoryIds);
  let changed = false;
  const now = Date.now();
  for (const m of memories) {
    if (idSet.has(m.id)) {
      m.lastUsedAt = now;
      m.useCount = (m.useCount || 0) + 1;
      if (m.status === 'stale') m.status = 'active';
      changed = true;
    }
  }
  if (changed) await env.KV.put(key, JSON.stringify(memories));
}

export const EXPLICIT_MEMORY_PATTERNS = [
  /^(remember|memorize|don'?t forget|never forget)\s+(that\s+)?/i,
  /^please\s+(remember|memorize|don'?t forget|never forget)\s+(that\s+)?/i,
  /^(can you|could you|pls|plz)\s+(remember|memorize|don'?t forget|never forget)\s+(that\s+)?/i,
  /^hey\s+(remember|memorize|don'?t forget|never forget)\s+(that\s+)?/i,
  /^(save|keep|store)\s+(that|this|the following|these)\b/i,
  /^please\s+(save|keep|store)\s+(that|this|the following|these)\b/i,
];

export function isExplicitMemoryRequest(message) {
  if (!message || typeof message !== 'string') return false;
  const trimmed = message.trim();
  return EXPLICIT_MEMORY_PATTERNS.some(p => p.test(trimmed));
}

export function extractMemoryText(message) {
  if (!message || typeof message !== 'string') return '';
  let text = message.trim();
  for (const pattern of EXPLICIT_MEMORY_PATTERNS) {
    text = text.replace(pattern, '');
  }
  return text.trim();
}

export function listMemories(env, username) {
  return env.KV.get(`user:${username}:memories`, 'json');
}

export function saveMemories(env, username, value) {
  return env.KV.put(`user:${username}:memories`, JSON.stringify(value));
}

export function getMemorySettings(env, username) {
  return env.KV.get(`user:${username}:memory_settings`, 'json');
}

export function saveMemorySettings(env, username, value) {
  return env.KV.put(`user:${username}:memory_settings`, JSON.stringify(value));
}
