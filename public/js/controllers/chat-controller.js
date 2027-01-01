function setLanguage(lang) { if (lang !== 'en' && lang !== 'fa') lang = 'en'; currentLang = lang; localStorage.setItem('language', lang); applyTranslations(); }

function authErrorText(status, data) {
  if (status === 401) return t('errBadCreds');
  if (status === 409) return t('errTaken');
  if (status === 429) return (data && data.error) || t('errRate');
  return (data && data.error) || t('errAuthFailed');
}

function containsFiles(e) { return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'); }

async function switchVariant(messageIndex, direction) {
  const msg = currentMessages[messageIndex];
  if (!msg || !msg.variants) return;
  const total = msg.variants.length;
  let active = msg.activeVariant ?? (total - 1);
  active = Math.min(total - 1, Math.max(0, active + direction));
  msg.activeVariant = active;
  msg.content = msg.variants[active];
  renderAllMessages();
  await updateMessagesOnServer(currentMessages);
}

function startEditMessage(msgDiv, content, messageIndex) {
  if (isGenerating) return;
  const originalHTML = msgDiv.innerHTML;
  msgDiv.innerHTML = '';
  const box = document.createElement('div'); box.className = 'edit-message-box';
  const textarea = document.createElement('textarea'); textarea.value = content;
  const actions = document.createElement('div'); actions.className = 'edit-message-actions';
  const cancelBtn = document.createElement('button'); cancelBtn.textContent = t('cancel');
  cancelBtn.addEventListener('click', () => { msgDiv.innerHTML = originalHTML; });
  const saveBtn = document.createElement('button'); saveBtn.className = 'save-edit-btn'; saveBtn.textContent = t('save');
  saveBtn.addEventListener('click', async () => { const newContent = textarea.value.trim(); if (!newContent) return; await commitMessageEdit(messageIndex, newContent); });
  actions.append(cancelBtn, saveBtn); box.append(textarea, actions); msgDiv.appendChild(box);
  textarea.focus(); textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  autoGrowEditTextarea(textarea);
  textarea.addEventListener('input', () => autoGrowEditTextarea(textarea));
}

async function commitMessageEdit(messageIndex, newContent) {
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  const images = currentMessages[messageIndex] ? currentMessages[messageIndex].images : [];
  currentMessages = currentMessages.slice(0, messageIndex);
  currentMessages.push({ role: 'user', content: newContent, created_at: Date.now(), images: images || [] });
  renderAllMessages();
  await updateMessagesOnServer(currentMessages);
  await sendMessageProgrammatically(newContent);
}

async function deleteMessagePair(aiIndex) {
  if (aiIndex >= currentMessages.length || currentMessages[aiIndex].role !== 'assistant') return;
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  if (aiIndex - 1 >= 0 && currentMessages[aiIndex - 1].role === 'user') {
    userInput.value = currentMessages[aiIndex - 1].content; autoResizeTextarea();
    currentMessages = currentMessages.slice(0, aiIndex - 1);
  } else { currentMessages.splice(aiIndex, 1); }
  renderAllMessages();
  await updateMessagesOnServer(currentMessages);
}

async function regenerateMessage(aiIndex) {
  if (isGenerating) return;
  if (aiIndex >= currentMessages.length || currentMessages[aiIndex].role !== 'assistant' || aiIndex - 1 < 0) return;
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  const userMessage = currentMessages[aiIndex - 1].content;
  const oldMsg = currentMessages[aiIndex];
  const priorVariants = (oldMsg.variants && oldMsg.variants.length) ? oldMsg.variants : [oldMsg.content];
  currentMessages = currentMessages.slice(0, aiIndex);
  renderAllMessages();
  await updateMessagesOnServer(currentMessages);
  await sendMessageProgrammatically(userMessage, { regenerateVariants: priorVariants });
}

async function continueGeneration() {
  if (lastPartialAiIndex === null || lastPartialUserMessage === null) return;
  const continuationPrompt = "Continue your previous answer exactly where it left off. Do not repeat what you already said. Previous partial answer:\n\n" + lastPartialReply;
  await sendMessageProgrammatically(continuationPrompt, { continuation: true, aiIndex: lastPartialAiIndex });
}

async function waitForBackgroundReply(conversationId, { timeoutMs = 120000, intervalMs = 2500 } = {}) {
  reconnectAbortController = new AbortController();
  const signal = reconnectAbortController.signal;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (signal.aborted) return { messages: null, aborted: true };
    await new Promise(r => setTimeout(r, intervalMs));
    if (signal.aborted) return { messages: null, aborted: true };
    try {
      const pendingRes = await api('/api/chat/pending?conversationId=' + encodeURIComponent(conversationId));
      const pendingData = pendingRes.ok ? await pendingRes.json() : { pending: false };
      if (!pendingData.pending) {
        if (pendingData.status === 'failed') {
          return { messages: null, error: pendingData.error || 'Generation failed on the server.' };
        }
        if (pendingData.status === 'cancelled') {
          return { messages: null, cancelled: true };
        }
        const msgRes = await api('/api/messages?conversationId=' + encodeURIComponent(conversationId));
        if (msgRes.ok) { const msgData = await msgRes.json(); return { messages: msgData.messages || [] }; }
        return { messages: null, error: 'Could not load messages after generation.' };
      }
    } catch (e) { /* keep retrying until timeout */ }
  }
  return { messages: null, error: 'Timed out waiting for the background reply.' };
}

async function sendMessageProgrammatically(message, opts = {}) {
  if (!currentConversationId || isGenerating) return;
  isGenerating = true; isStreamingActive = true; userNearBottom = true; sendBtn.disabled = true; hideJumpBottom();

  let msgDiv; let accumulatedText = ""; let aiIndex;
  if (opts.continuation && opts.aiIndex !== null && opts.aiIndex !== undefined) {
    aiIndex = opts.aiIndex;
    msgDiv = messagesContainer.querySelector('.message.ai[data-index="' + aiIndex + '"], .message.assistant[data-index="' + aiIndex + '"]');
    if (!msgDiv) { msgDiv = document.createElement('div'); msgDiv.className = 'message ai'; messagesContainer.appendChild(msgDiv); }
    msgDiv.dataset.index = aiIndex;
    accumulatedText = lastPartialReply;
  } else {
    msgDiv = document.createElement('div'); msgDiv.className = 'message ai';
    const emptyState = messagesContainer.querySelector('.empty-state'); if (emptyState) emptyState.remove();
    messagesContainer.appendChild(msgDiv);
    aiIndex = currentMessages.length;
    msgDiv.dataset.index = aiIndex;
  }
  const useWebSearch = webSearchEnabled && !opts.continuation;
  if (useWebSearch) {
    msgDiv.innerHTML = '<span class="search-indicator"><i class="fas fa-globe search-indicator-icon"></i><span class="loading-dots">' + t('searchingWeb') + '</span></span>';
  }
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  showStopControl();

  let renderScheduled = false;
  let renderFrameId = null;
  function renderMarkdownFrame() {
    const html = safeRenderMarkdown(accumulatedText);
    if (html !== null) {
      msgDiv.innerHTML = html;
    } else {
      msgDiv.textContent = accumulatedText;
    }
    if (isRTLText(accumulatedText) && !msgDiv.classList.contains('rtl')) { msgDiv.classList.add('rtl'); }
    try { attachCodeCopyButtons(msgDiv); } catch (e) {}
    if (userNearBottom) { messagesContainer.scrollTop = messagesContainer.scrollHeight; } else { showJumpBottom(); }
  }
  function scheduleRender() {
    if (renderScheduled) return;
    renderScheduled = true;
    renderFrameId = requestAnimationFrame(() => {
      renderScheduled = false;
      renderFrameId = null;
      renderMarkdownFrame();
    });
  }

  activeAbortController = new AbortController();
  currentGenerationId = null;
  let wasAborted = false;
  const thisRequestId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  let idleTimer = null;
  function resetIdleTimer() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (activeAbortController && !activeAbortController.signal.aborted) {
        activeAbortController.abort();
      }
    }, 45000);
  }

  try {
    resetIdleTimer();
    const res = await api('/api/chat', {
      method: 'POST',
      signal: activeAbortController.signal,
      body: JSON.stringify({
        message,
        conversationId: currentConversationId,
        messages: currentMessages,
        webSearchEnabled: useWebSearch,
        requestId: thisRequestId,
        continuation: !!opts.continuation,
      })
    });
    if (res.status === 409) {
      const conflictData = await res.json().catch(() => ({}));
      const result = await waitForBackgroundReply(currentConversationId);
      if (result.messages) { currentMessages = result.messages; renderAllMessages(); }
      else if (result.error) { throw new Error(result.error); }
      else { throw new Error(conflictData.error || "A response is already generating for this conversation."); }
      return;
    }
    if (!res.ok) { const errData = await res.json().catch(() => ({ error: "Server error" })); throw new Error(errData.error || "Network fault"); }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      let readResult;
      try { readResult = await reader.read(); }
      catch (readErr) { if (activeAbortController.signal.aborted) { wasAborted = true; break; } throw readErr; }
      const { done, value } = readResult;
      if (done) break;
      resetIdleTimer();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n'); buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]' || !jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.generationId) { currentGenerationId = parsed.generationId; }
            if (parsed.notice) { showWebSearchToast(parsed.notice); }
            if (typeof parsed.response === 'string') { accumulatedText += parsed.response; scheduleRender(); }
            else if (parsed.choices && parsed.choices[0]) {
              const delta = parsed.choices[0].delta;
              if (delta && typeof delta.content === 'string') { accumulatedText += delta.content; scheduleRender(); }
              else if (delta && typeof delta.content === 'number') { accumulatedText += String(delta.content); scheduleRender(); }
              else if (typeof parsed.choices[0].text === 'string') { accumulatedText += parsed.choices[0].text; scheduleRender(); }
            }
          } catch (e) {}
        }
      }
      if (activeAbortController.signal.aborted) { wasAborted = true; try { await reader.cancel(); } catch (e2) {} break; }
    }

    clearTimeout(idleTimer);
    renderScheduled = false;
    if (renderFrameId) { cancelAnimationFrame(renderFrameId); renderFrameId = null; }
    renderMarkdownFrame();

    if (wasAborted) {
      lastPartialReply = accumulatedText; lastPartialAiIndex = aiIndex; lastPartialUserMessage = message;
      if (accumulatedText) {
        if (opts.continuation) { currentMessages[aiIndex] = { role: 'assistant', content: accumulatedText, created_at: Date.now() }; }
        else { currentMessages.push(buildAssistantMsg(accumulatedText, opts)); }
        await updateMessagesOnServer(currentMessages);
      }
      removeGenControls(); showContinueControl();
    } else {
      removeGenControls();

      if (opts.continuation) {
        currentMessages[aiIndex] = { role: 'assistant', content: accumulatedText, created_at: Date.now() };
        await updateMessagesOnServer(currentMessages);
        appendActions(msgDiv, accumulatedText, aiIndex);
      } else {
        const newMsg = buildAssistantMsg(accumulatedText, opts);
        currentMessages.push(newMsg);
        if (newMsg.variants) {
          renderAllMessages();
          await updateMessagesOnServer(currentMessages);
        } else {
          appendActions(msgDiv, accumulatedText, aiIndex);
        }
      }
      lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
      await loadConversations();
    }

  } catch (err) {
    clearTimeout(idleTimer);
    if (err.name === 'AbortError' || activeAbortController.signal.aborted) {
      lastPartialReply = accumulatedText; lastPartialAiIndex = aiIndex; lastPartialUserMessage = message;
      if (accumulatedText) {
        if (opts.continuation) { currentMessages[aiIndex] = { role: 'assistant', content: accumulatedText, created_at: Date.now() }; }
        else { currentMessages.push({ role: 'assistant', content: accumulatedText, created_at: Date.now() }); }
        await updateMessagesOnServer(currentMessages);
      }
      removeGenControls(); showContinueControl();
    } else {
      removeGenControls();
      msgDiv.innerHTML = '<span class="loading-dots">' + t('reconnecting') + '</span>';
      const convIdAtError = currentConversationId;
      const result = await waitForBackgroundReply(convIdAtError);
      if (currentConversationId === convIdAtError) {
        if (result.aborted) {
          msgDiv.textContent = accumulatedText || '';
        } else if (result.messages) {
          currentMessages = result.messages;
          renderAllMessages();
          await loadConversations();
        } else if (result.cancelled) {
          msgDiv.innerHTML = '';
          addMessageToUI('assistant', '⏹️ Generation was cancelled.', false, null, true);
        } else {
          msgDiv.innerHTML = '';
          const errDiv = document.createElement('div');
          errDiv.className = 'message ai';
          errDiv.textContent = '❌ ' + (result.error || err.message) + ' ';
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'gen-control-btn';
          retryBtn.style.marginLeft = '10px';
          retryBtn.style.padding = '6px 14px';
          retryBtn.style.fontSize = '12px';
          retryBtn.textContent = t('retry');
          retryBtn.addEventListener('click', () => { errDiv.remove(); sendMessageProgrammatically(lastPartialUserMessage || message, opts); });
          errDiv.appendChild(retryBtn);
          messagesContainer.appendChild(errDiv);
        }
      }
    }
  } finally {
    clearTimeout(idleTimer);
    isGenerating = false; isStreamingActive = false; sendBtn.disabled = false; hideJumpBottom(); activeAbortController = null; reconnectAbortController = null;
  }
}

async function runSemanticSearch(query) {
  searchResultsPanel.innerHTML = '<div class="search-result-loading">…</div>'; openSearchPanel();
  try {
    const aiRes = await api('/api/search-ai', { method: 'POST', body: JSON.stringify({ query }) });
    if (aiRes.ok) {
      const aiData = await aiRes.json();
      if (aiData.sources && aiData.sources.length > 0) {
        const results = aiData.sources.map(s => ({
          conversationId: s.conversationId,
          title: s.title || 'Session',
          snippet: s.snippet || s.title || '',
        }));
        renderSearchResults(results, query);
        return;
      }
    }
  } catch (e) {}
  try {
    const res = await api('/api/search?query=' + encodeURIComponent(query));
    if (!res.ok) { renderSearchResults([], query); return; }
    const data = await res.json();
    renderSearchResults(data.results || [], query);
  }
  catch (err) { renderSearchResults([], query); }
}

async function sendMessage() {
  let message = userInput.value.trim();
  const hasImages = attachedImages.length > 0;
  if (!message && !hasImages) return;
  if (isGenerating) return;
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  if (!currentConversationId) await createNewConversation();
  const imagesToSave = attachedImages.map(i => i.base64);
  if (hasImages) {
    const imageNames = attachedImages.map(img => img.name).join(', ');
    message = message ? `${message}\n[Attached: ${imageNames}]` : `[Attached: ${imageNames}]`;
  }
  userInput.value = ''; autoResizeTextarea();
  attachedImages = []; renderImagePreviews();
  currentMessages.push({ role: 'user', content: message, created_at: Date.now(), images: imagesToSave });
  addMessageToUI('user', message, false, currentMessages.length - 1, false, imagesToSave);
  await sendMessageProgrammatically(message);
}
