function showEmptyState() { messagesContainer.innerHTML = ''; const empty = document.createElement('div'); empty.className = 'empty-state'; const h2 = document.createElement('h2'); h2.textContent = t('emptyTitle'); const p = document.createElement('p'); p.textContent = t('emptyBody'); empty.append(h2, p); messagesContainer.appendChild(empty); }

function appendActions(msgDiv, content, messageIndex) {
  const actionsDiv = document.createElement('div'); actionsDiv.className = 'message-actions';
  const msgData = currentMessages[messageIndex];
  if (msgData && msgData.variants && msgData.variants.length > 1) {
    actionsDiv.appendChild(buildResponseNav(messageIndex));
  }
  const copyBtn = document.createElement('button'); copyBtn.innerHTML = '📋'; copyBtn.title = t('copy');
  copyBtn.addEventListener('click', async () => { try { await navigator.clipboard.writeText(content); copyBtn.innerHTML = '✅'; setTimeout(() => { copyBtn.innerHTML = '📋'; }, 1500); } catch (err) {} });
  const regenBtn = document.createElement('button'); regenBtn.innerHTML = '🔄'; regenBtn.title = t('retry');
  regenBtn.addEventListener('click', async () => { if (!confirm(t('confirmRetry'))) return; await regenerateMessage(messageIndex); });
  const deleteBtn = document.createElement('button'); deleteBtn.innerHTML = '🗑️'; deleteBtn.title = t('delete');
  deleteBtn.addEventListener('click', async () => { if (!confirm(t('confirmDelete'))) return; await deleteMessagePair(messageIndex); });
  actionsDiv.append(copyBtn, regenBtn, deleteBtn); msgDiv.appendChild(actionsDiv);
  setTimeout(() => actionsDiv.classList.add('visible'), 50);
}

function buildResponseNav(messageIndex) {
  const nav = document.createElement('span'); nav.className = 'response-nav';
  const prevBtn = document.createElement('button'); prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>'; prevBtn.title = 'Previous response';
  const label = document.createElement('span'); label.className = 'response-nav-label';
  const nextBtn = document.createElement('button'); nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>'; nextBtn.title = 'Next response';
  const msg = currentMessages[messageIndex];
  const total = msg.variants.length;
  const active = msg.activeVariant ?? (total - 1);
  label.textContent = (active + 1) + '/' + total;
  prevBtn.disabled = active <= 0;
  nextBtn.disabled = active >= total - 1;
  prevBtn.addEventListener('click', async (e) => { e.stopPropagation(); await switchVariant(messageIndex, -1); });
  nextBtn.addEventListener('click', async (e) => { e.stopPropagation(); await switchVariant(messageIndex, 1); });
  nav.append(prevBtn, label, nextBtn);
  return nav;
}

function buildAssistantMsg(text, opts) {
  const msg = { role: 'assistant', content: text, created_at: Date.now() };
  if (opts && opts.regenerateVariants) {
    msg.variants = [...opts.regenerateVariants, text];
    msg.activeVariant = msg.variants.length - 1;
  }
  return msg;
}

function appendUserActions(msgDiv, content, messageIndex) {
  const actionsDiv = document.createElement('div'); actionsDiv.className = 'message-actions';
  const copyBtn = document.createElement('button'); copyBtn.innerHTML = '📋'; copyBtn.title = t('copy');
  copyBtn.addEventListener('click', async () => { try { await navigator.clipboard.writeText(content); copyBtn.innerHTML = '✅'; setTimeout(() => { copyBtn.innerHTML = '📋'; }, 1500); } catch (err) {} });
  const editBtn = document.createElement('button'); editBtn.innerHTML = '✏️'; editBtn.title = t('edit');
  editBtn.addEventListener('click', () => { startEditMessage(msgDiv, content, messageIndex); });
  actionsDiv.append(copyBtn, editBtn); msgDiv.appendChild(actionsDiv);
  setTimeout(() => actionsDiv.classList.add('visible'), 50);
}

function attachCodeCopyButtons(container) {
  const pres = container.querySelectorAll('pre');
  pres.forEach((pre) => {
    if (pre.parentElement && pre.parentElement.classList.contains('code-block-wrapper')) return;
    const wrapper = document.createElement('div'); wrapper.className = 'code-block-wrapper';
    pre.parentNode.insertBefore(wrapper, pre); wrapper.appendChild(pre);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'copy-code-btn';
    btn.innerHTML = '<i class="fas fa-copy"></i><span>Copy</span>';
    btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const codeEl = pre.querySelector('code'); const code = codeEl ? codeEl.innerText : pre.innerText;
      let ok = false;
      try { await navigator.clipboard.writeText(code); ok = true; }
      catch (err) {
        try { const ta = document.createElement('textarea'); ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta); } catch (e2) {}
      }
      if (ok) { btn.classList.add('copied'); btn.innerHTML = '<i class="fas fa-check"></i><span>Copied</span>'; setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = '<i class="fas fa-copy"></i><span>Copy</span>'; }, 1500); }
    });
    wrapper.appendChild(btn);
  });
}

function ensureJumpBottomBtn() {
  if (jumpBottomBtn && jumpBottomBtn.isConnected) return jumpBottomBtn;
  jumpBottomBtn = document.createElement('button'); jumpBottomBtn.type = 'button'; jumpBottomBtn.className = 'jump-bottom-btn';
  jumpBottomBtn.title = 'Jump to latest'; jumpBottomBtn.setAttribute('aria-label', 'Jump to latest message');
  jumpBottomBtn.innerHTML = '<i class="fas fa-arrow-down"></i>';
  jumpBottomBtn.addEventListener('click', () => { messagesContainer.scrollTo({ top: messagesContainer.scrollHeight, behavior: 'smooth' }); userNearBottom = true; hideJumpBottom(); });
  messagesContainer.appendChild(jumpBottomBtn);
  return jumpBottomBtn;
}

function showJumpBottom() { const btn = ensureJumpBottomBtn(); btn.classList.add('show'); }

function hideJumpBottom() { if (jumpBottomBtn) jumpBottomBtn.classList.remove('show'); }

// Safe markdown rendering: if marked or DOMPurify failed to load, return
// null so callers fall back to plain text (never trigger reconnect polling).
function safeRenderMarkdown(text) {
  try {
    if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') return null;
    return DOMPurify.sanitize(marked.parse(text));
  } catch (e) {
    console.error('Markdown render error:', e);
    return null;
  }
}

function addMessageToUI(role, content, isMarkdown = false, messageIndex = null, skipActions = false, images = []) {
  const msgDiv = document.createElement('div'); msgDiv.className = 'message ' + role;
  if (messageIndex !== null) msgDiv.dataset.index = messageIndex;
  if (isRTLText(content)) { msgDiv.classList.add('rtl'); }
  if (role === 'user') {
    msgDiv.textContent = content;
    if (images && images.length > 0) {
      const imgContainer = document.createElement('div');
      imgContainer.style.display = 'flex'; imgContainer.style.flexWrap = 'wrap'; imgContainer.style.gap = '8px'; imgContainer.style.marginTop = '10px';
      images.forEach(src => { const img = document.createElement('img'); img.style.maxWidth = '200px'; img.style.maxHeight = '200px'; img.style.borderRadius = 'var(--radius-sm)'; img.style.border = '1px solid var(--border)'; setImageSrc(img, src); imgContainer.appendChild(img); });
      msgDiv.appendChild(imgContainer);
    }
    if (!skipActions) appendUserActions(msgDiv, content, messageIndex);
  } else {
    if (content) {
      const html = safeRenderMarkdown(content);
      if (html !== null) {
        msgDiv.innerHTML = html;
        attachCodeCopyButtons(msgDiv);
      } else {
        msgDiv.textContent = content;
      }
    }
    if (!skipActions && content) appendActions(msgDiv, content, messageIndex);
  }
  const emptyState = messagesContainer.querySelector('.empty-state'); if (emptyState) emptyState.remove();
  messagesContainer.appendChild(msgDiv);
  setTimeout(() => { messagesContainer.scrollTop = messagesContainer.scrollHeight; }, 10);
  return msgDiv;
}

function renderAllMessages() {
  try {
    messagesContainer.innerHTML = ''; hideJumpBottom();
    if (!currentMessages.length) { showEmptyState(); return; }
    currentMessages.forEach((msg, idx) => { addMessageToUI(msg.role, msg.content, msg.role === 'assistant', idx, false, msg.images || []); });
  } catch (err) {
    console.error('renderAllMessages error, falling back to plain text:', err);
    messagesContainer.innerHTML = '';
    currentMessages.forEach((msg) => {
      const div = document.createElement('div');
      div.className = 'message ' + (msg.role || 'assistant');
      div.textContent = msg.content || '';
      messagesContainer.appendChild(div);
    });
  }
}

function removeGenControls() { if (genControlsEl && genControlsEl.parentNode) genControlsEl.parentNode.removeChild(genControlsEl); genControlsEl = null; }

function showStopControl() {
  removeGenControls();
  genControlsEl = document.createElement('div'); genControlsEl.className = 'gen-controls-wrap';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gen-control-btn stop-btn';
  btn.innerHTML = '<span class="stop-icon"></span><span>' + t('stopGenerating') + '</span>';
  btn.addEventListener('click', () => {
    if (currentGenerationId && currentConversationId) {
      api('/api/chat/cancel', { method: 'POST', body: JSON.stringify({ conversationId: currentConversationId, generationId: currentGenerationId }) }).catch(() => {});
    }
    if (activeAbortController) activeAbortController.abort();
    if (reconnectAbortController) reconnectAbortController.abort();
  });
  genControlsEl.appendChild(btn);
  messagesContainer.parentNode.insertBefore(genControlsEl, messagesContainer.nextSibling);
}

function showContinueControl() {
  removeGenControls();
  genControlsEl = document.createElement('div'); genControlsEl.className = 'gen-controls-wrap';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gen-control-btn continue-btn';
  btn.innerHTML = '<i class="fas fa-play"></i><span>' + t('continueGenerating') + '</span>';
  btn.addEventListener('click', async () => { removeGenControls(); await continueGeneration(); });
  genControlsEl.appendChild(btn);
  messagesContainer.parentNode.insertBefore(genControlsEl, messagesContainer.nextSibling);
}
