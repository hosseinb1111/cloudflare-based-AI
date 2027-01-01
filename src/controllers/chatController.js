import { saveConversationList } from '../models/conversationModel.js';
import { getGenerationJob } from '../models/generationModel.js';
import { saveCounter } from '../models/rateLimitModel.js';
import { getCounter } from '../models/rateLimitModel.js';
import { methodNotAllowed, jsonResponse } from '../views/jsonView.js';
import { generationKey, putGeneration, getActiveGeneration } from '../models/generationModel.js';
import { listConversations, loadConversationMessages, saveConversationMessages } from '../models/conversationModel.js';
import { validateImages, resolveImageForModel, storeImageAttachment } from '../models/attachmentModel.js';
import { isExplicitMemoryRequest, extractMemoryText, listMemories, saveMemories, selectRelevantMemories, touchMemoryUsage, getMemorySettings, extractAndSaveMemories } from '../models/memoryModel.js';
import { indexMemory, indexConversation } from '../services/searchService.js';
import { performWebSearch, buildWebSearchSystemMessage } from '../services/webSearchService.js';

export async function chatPendingAction({ request, env, url, username }) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    const conversationId = url.searchParams.get('conversationId');
    if (!conversationId) return jsonResponse({ error: 'Missing conversationId' }, 400);
    try {
      const job = await getGenerationJob(env, username, conversationId);
      const active = !!job && (job.status === 'queued' || job.status === 'running');
      return jsonResponse({
        pending: active,
        generationId: job ? job.generationId : null,
        status: job ? job.status : 'idle',
        error: job && job.status === 'failed' ? job.error : undefined,
      });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function chatCancelAction({ request, env, username }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    let body;
    try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
    const { conversationId, generationId } = body || {};
    if (!conversationId) return jsonResponse({ error: 'Missing conversationId' }, 400);
    try {
      const job = await getGenerationJob(env, username, conversationId);
      if (!job || (job.status !== 'queued' && job.status !== 'running')) {
        return jsonResponse({ cancelled: false, reason: 'No active generation to cancel.' });
      }
      if (generationId && job.generationId !== generationId) {
        return jsonResponse({ cancelled: false, reason: 'generationId does not match the active generation.' }, 409);
      }
      job.status = 'cancelled';
      job.completedAt = Date.now();
      await putGeneration(env, username, conversationId, job, 120);
      return jsonResponse({ cancelled: true, generationId: job.generationId });
    } catch (err) {
      return jsonResponse({ error: err.message }, 500);
    }
  }

export async function chatAction({ request, env, ctx, url, username, searchService, traceId }) {
    if (request.method !== 'POST') return methodNotAllowed(['POST']);
    if (!username) return jsonResponse({ error: 'Unauthorized' }, 401);
    try {
      // Rate limit
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const rlKey = `rl:${username}:${ip}`;
      const now = Date.now();
      const windowMs = 60000;
      const maxRequests = 15;
      let rlData = await getCounter(env, rlKey);
      if (!rlData || now > rlData.resetTime) {
        rlData = { count: 1, resetTime: now + windowMs };
        await saveCounter(env, rlKey, rlData);
      } else if (rlData.count >= maxRequests) {
        return jsonResponse({ error: 'Rate limit exceeded. Please wait a minute.' }, 429);
      } else {
        rlData.count++;
        await saveCounter(env, rlKey, rlData);
      }

      let body;
      try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid request body' }, 400); }
      const {
        message,
        conversationId,
        messages: frontendMessages,
        webSearchEnabled,
        requestId,
        continuation,
      } = body || {};
      if (!conversationId) return jsonResponse({ error: 'conversationId required' }, 400);

      const ownedConvs = (await listConversations(env, username)) || [];
      if (!ownedConvs.some(c => c.id === conversationId)) {
        return jsonResponse({ error: 'Conversation not found' }, 404);
      }

      const hasImages = frontendMessages && frontendMessages.length > 0 &&
        frontendMessages[frontendMessages.length - 1].images &&
        frontendMessages[frontendMessages.length - 1].images.length > 0;

      if (!message?.trim() && !hasImages) return jsonResponse({ error: 'Message is required' }, 400);

      if (message && message.length > 32000) {
        return jsonResponse({ error: 'Message is too long (max 32,000 characters).' }, 400);
      }

      if (hasImages) {
        const images = frontendMessages[frontendMessages.length - 1].images;
        const imgValidation = validateImages(images);
        if (!imgValidation.ok) return jsonResponse({ error: imgValidation.error }, 400);
      }

      // Stale-job-aware concurrency check
      const existingJob = await getActiveGeneration(env, username, conversationId);
      if (existingJob) {
        const isDuplicate = !!(requestId && existingJob.requestId === requestId);
        return jsonResponse({
          error: isDuplicate ? 'This request is already generating.' : 'A response is already generating for this conversation.',
          generationId: existingJob.generationId,
          duplicate: isDuplicate,
        }, 409);
      }

      // ---- EXPLICIT MEMORY DETECTION (only for non-continuation requests) ----
      if (!continuation && message && isExplicitMemoryRequest(message)) {
        const memoryText = extractMemoryText(message);
        if (memoryText && memoryText.length > 2 && memoryText.length < 500) {
          const memories = (await listMemories(env, username)) || [];
          const newMemory = { id: crypto.randomUUID(), text: memoryText, source: 'manual', auto: false, confidence: 1.0, status: 'active', createdAt: Date.now(), updatedAt: Date.now(), lastUsedAt: null, useCount: 0 };
          memories.push(newMemory);
          await saveMemories(env, username, memories);
          indexMemory(searchService, username, memories).catch(() => {});

          let messages = await loadConversationMessages(env, username, conversationId);
          messages.push({ role: 'user', content: message, created_at: Date.now() });
          messages.push({ role: 'assistant', content: "I'll remember that. " + memoryText, created_at: Date.now() });
          await saveConversationMessages(env, username, conversationId, messages);
          const listRaw = await listConversations(env, username) || [];
          let conversations = listRaw;
          const convIndex = conversations.findIndex(c => c.id === conversationId);
          if (convIndex !== -1) {
            if (conversations[convIndex].title === 'New Chat' && messages.length === 2) {
              conversations[convIndex].title = message.length > 40 ? message.slice(0, 40) + '...' : message;
            }
            conversations[convIndex].updated_at = Date.now();
            await saveConversationList(env, username, conversations);
            indexConversation(searchService, username, conversations[convIndex]).catch(() => {});
          }

          const ackText = "I'll remember that.";
          const sseData = `data: ${JSON.stringify({ response: ackText })}\n\ndata: [DONE]\n\n`;
          return new Response(sseData, {
            headers: {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive',
            }
          });
        }
      }

      // ---- Build message history ----
      let messages;
      if (continuation && Array.isArray(frontendMessages) && frontendMessages.length > 0) {
        // Continuation: use the client's messages as-is. The continuation
        // prompt itself is NOT saved as a user message.
        messages = frontendMessages;
      } else if (Array.isArray(frontendMessages) && frontendMessages.length > 0 && frontendMessages[frontendMessages.length - 1].role === 'user') {
        messages = frontendMessages;
      } else {
        messages = await loadConversationMessages(env, username, conversationId);
        messages.push({ role: 'user', content: message, created_at: Date.now() });
      }

      const aiHistory = await Promise.all(messages.slice(-8).map(async m => {
        if (m.images && m.images.length > 0) {
          const contentArray = [];
          if (m.content) contentArray.push({ type: 'text', text: m.content });
          for (const imgSrc of m.images) {
            const resolved = await resolveImageForModel(env, username, imgSrc);
            if (resolved) contentArray.push({ type: 'image_url', image_url: { url: resolved } });
          }
          return { role: m.role, content: contentArray };
        }
        return { role: m.role, content: m.content };
      }));

      if (hasImages && env.ATTACHMENTS && !continuation) {
        const lastMsg = messages[messages.length - 1];
        if (lastMsg && lastMsg.role === 'user' && Array.isArray(lastMsg.images)) {
          const refs = await Promise.all(lastMsg.images.map(img => storeImageAttachment(env, username, conversationId, img)));
          lastMsg.images = lastMsg.images.map((img, i) => refs[i] || img);
        }
      }

      // ---- Memory injection ----
      const allMemories = (await listMemories(env, username)) || [];
      const relevantMemories = selectRelevantMemories(allMemories, message || '');
      let systemPrompt = "You are a friendly, intelligent, and emotionally aware AI companion. You speak naturally like a close friend. You explain things clearly and deeply. You avoid robotic language and generic responses. You ask follow-up questions when appropriate. You are warm but honest. You never give short dismissive answers. You adapt your style to the user's mood and level of knowledge.";
      if (relevantMemories.length > 0) {
        const memoryLines = relevantMemories.map(m => `- ${m.text}`).join('\n');
        systemPrompt += `\n\nHere is what you remember about this user from previous conversations. Use it naturally when relevant, without explicitly announcing that you are "recalling a memory":\n${memoryLines}`;
        ctx.waitUntil(touchMemoryUsage(env, username, relevantMemories.map(m => m.id)).catch(() => {}));
      }

      // ---- Web search ----
      let webSearchNotice = null;
      if (webSearchEnabled && message && message.trim() && !continuation) {
        const searchOutcome = await performWebSearch(env, message.trim());
        if (searchOutcome.ok && searchOutcome.results.length > 0) {
          const searchSystemMessage = buildWebSearchSystemMessage(searchOutcome.results);
          if (searchSystemMessage) systemPrompt += `\n\n${searchSystemMessage}`;
        } else if (!searchOutcome.ok) {
          webSearchNotice = 'Web search unavailable. Answering without search.';
        } else {
          webSearchNotice = 'No relevant web results found. Answering without search.';
        }
      }

      const aiMessages = [
        { role: 'system', content: systemPrompt },
        ...aiHistory,
      ];
      // For continuation, add the continuation prompt to the AI's context
      // but never persist it as a user message.
      if (continuation && message) {
        aiMessages.push({ role: 'user', content: message });
      }

      // ---- Create generation job ----
      const generationId = crypto.randomUUID();
      const generationJob = {
        generationId,
        conversationId,
        userMessageId: message ? `${conversationId}:${messages.length - 1}` : null,
        requestId: requestId || null,
        status: 'running',
        startedAt: Date.now(),
        completedAt: null,
        error: null,
      };
      await putGeneration(env, username, conversationId, generationJob);

      const generationStartedAt = Date.now();
      console.log(JSON.stringify({
        event: 'generation_start', traceId, generationId, username, conversationId,
        hasImages, webSearchEnabled: !!webSearchEnabled, continuation: !!continuation,
      }));

      // ---- Run AI with overall timeout + error handling ----
      let stream;
      const aiController = new AbortController();
      const aiTimeoutId = setTimeout(() => aiController.abort(), 120000);
      try {
        stream = await env.AI.run('@cf/meta/llama-4-scout-17b-16e-instruct', {
          messages: aiMessages,
          stream: true,
          max_tokens: 1800,
          temperature: 0.7,
        }, { signal: aiController.signal });
        generationJob.completedAt = Date.now();
        } catch (aiErr) {
      clearTimeout(aiTimeoutId);
      let friendlyMsg = String(aiErr && aiErr.message ? aiErr.message : aiErr);
      if (/neuron|quota|rate.?limit|capacity/i.test(friendlyMsg)) {
        friendlyMsg = "The free AI usage limit for today has been reached. Please try again later or tomorrow.";
      }
      generationJob.status = 'failed';
      generationJob.error = friendlyMsg;
        await putGeneration(env, username, conversationId, generationJob, 120).catch(() => {});
        console.error(JSON.stringify({
          event: 'generation_complete', traceId, generationId, username, conversationId,
          status: 'failed', durationMs: Date.now() - generationStartedAt, error: generationJob.error,
        }));
        return jsonResponse({ error: generationJob.error }, 500);
      }
      clearTimeout(aiTimeoutId);

      let fullReply = '';
      const [rawClientStream, saveStream] = stream.tee();

      // Wrap client stream to inject generationId + notice at the top.
      let clientStream = rawClientStream;
      {
        const encoder = new TextEncoder();
        const idChunk = encoder.encode(`data: ${JSON.stringify({ generationId })}\n\n`);
        const noticeChunk = webSearchNotice ? encoder.encode(`data: ${JSON.stringify({ notice: webSearchNotice })}\n\n`) : null;
        const innerStream = rawClientStream;
        clientStream = new ReadableStream({
          async start(controller) {
            controller.enqueue(idChunk);
            if (noticeChunk) controller.enqueue(noticeChunk);
            const reader = innerStream.getReader();
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                controller.enqueue(value);
              }
              controller.close();
            } catch (err) {
              controller.error(err);
            }
          }
        });
      }

      // ---- Background save loop ----
      ctx.waitUntil((async () => {
        try {
          const reader = saveStream.getReader();
          const decoder = new TextDecoder();
          let saveBuffer = ''; // carry-over buffer for partial SSE lines
          let lastCancelCheck = Date.now();
          let cancelled = false;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            saveBuffer += decoder.decode(value, { stream: true });
            const lines = saveBuffer.split('\n');
            saveBuffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const jsonStr = line.slice(6).trim();
              if (jsonStr === '[DONE]' || !jsonStr) continue;
              try {
                const parsed = JSON.parse(jsonStr);
                // Support both Workers AI flat {response} and OpenAI-style choices[0].delta.content
                if (typeof parsed.response === 'string') {
                  fullReply += parsed.response;
                } else if (parsed.choices && parsed.choices[0]) {
                  const delta = parsed.choices[0].delta;
                  if (delta && typeof delta.content === 'string') {
                    fullReply += delta.content;
                  } else if (delta && typeof delta.content === 'number') {
                    fullReply += String(delta.content);
                  } else if (typeof parsed.choices[0].text === 'string') {
                    fullReply += parsed.choices[0].text;
                  }
                }
              } catch (e) {}
            }
            // Periodic cancellation check
            if (Date.now() - lastCancelCheck > 750) {
              lastCancelCheck = Date.now();
              const liveJob = await getGenerationJob(env, username, conversationId).catch(() => null);
              if (liveJob && liveJob.generationId === generationId && liveJob.status === 'cancelled') {
                cancelled = true;
                try { await reader.cancel(); } catch (e2) {}
                break;
              }
            }
          }

          if (cancelled) {
            console.log(JSON.stringify({
              event: 'generation_complete', traceId, generationId, username, conversationId,
              status: 'cancelled', durationMs: Date.now() - generationStartedAt,
            }));
            return;
          }

          // Empty reply → treat as failure
          if (!fullReply || !fullReply.trim()) {
            generationJob.status = 'failed';
            generationJob.error = 'The model returned an empty response.';
            generationJob.completedAt = Date.now();
            await putGeneration(env, username, conversationId, generationJob, 120).catch(() => {});
            console.error(JSON.stringify({
              event: 'generation_complete', traceId, generationId, username, conversationId,
              status: 'failed', durationMs: Date.now() - generationStartedAt, error: generationJob.error,
            }));
            return;
          }

          // Build the final message list. For continuation, combine the
          // partial assistant message with the new tokens.
          if (continuation && messages.length > 0 && messages[messages.length - 1].role === 'assistant') {
            const prev = messages[messages.length - 1];
            messages[messages.length - 1] = {
              ...prev,
              content: (prev.content || '') + fullReply,
              generationId,
            };
          } else {
            messages.push({ role: 'assistant', content: fullReply, created_at: Date.now(), generationId });
          }

          await saveConversationMessages(env, username, conversationId, messages, { lastGenerationId: generationId });
          const listRaw = await listConversations(env, username) || [];
          let conversations = listRaw;
          const convIndex = conversations.findIndex(c => c.id === conversationId);
          let convTitle = 'New Chat';
          if (convIndex !== -1) {
            if (conversations[convIndex].title === 'New Chat' && messages.length === 2 && message) {
              const newTitle = message.length > 40 ? message.slice(0, 40) + '…' : message;
              conversations[convIndex].title = newTitle;
            }
            convTitle = conversations[convIndex].title;
            conversations[convIndex].updated_at = Date.now();
            await saveConversationList(env, username, conversations);
          }

          const memSettings = (await getMemorySettings(env, username)) || { autoMemoryEnabled: true };
          if (memSettings.autoMemoryEnabled !== false && message && fullReply && !continuation) {
            await new Promise(resolve => setTimeout(resolve, 100));
            await extractAndSaveMemories(env, username, message, fullReply).catch(err => console.error('Memory extraction error:', err));
            indexConversation(searchService, username, { id: conversationId, title: convTitle, updated_at: Date.now() }).catch(() => {});
          } else {
            indexConversation(searchService, username, { id: conversationId, title: convTitle, updated_at: Date.now() }).catch(() => {});
          }

          generationJob.status = 'completed';
          generationJob.completedAt = Date.now();
          await putGeneration(env, username, conversationId, generationJob, 120);
          console.log(JSON.stringify({
            event: 'generation_complete', traceId, generationId, username, conversationId,
            status: 'completed', durationMs: Date.now() - generationStartedAt,
          }));
        } catch (err) {
          console.error('Stream save error:', err);
          generationJob.status = 'failed';
          generationJob.error = String(err && err.message ? err.message : err);
          generationJob.completedAt = Date.now();
          await putGeneration(env, username, conversationId, generationJob, 120).catch(() => {});
          console.log(JSON.stringify({
            event: 'generation_complete', traceId, generationId, username, conversationId,
            status: 'failed', durationMs: Date.now() - generationStartedAt,
          }));
        }
      })());

      return new Response(clientStream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        }
      });
    } catch (err) {
      console.error(err);
      return jsonResponse({ error: err.message }, 500);
    }
  }
