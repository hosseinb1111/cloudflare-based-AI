async function exportConversation(format) {
  if (!currentConversationId) return;
  try {
    const res = await api('/api/export?conversationId=' + encodeURIComponent(currentConversationId) + '&format=' + format);
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/);
    const filename = match ? match[1] : ('chat-export.' + (format === 'markdown' ? 'md' : format));
    const urlObj = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = urlObj; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(urlObj);
  } catch (err) { alert(t('errNetwork')); }
}

async function loadConversations() {
  const res = await api('/api/conversations');
  const data = await res.json();
  conversationsCache = (data.conversations || []).slice().sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
  renderConversationList();
  return conversationsCache;
}

async function deleteConversation(id) {
  if (!confirm(t('confirmDeleteConv'))) return;
  await api('/api/conversations/' + id, { method: 'DELETE' });
  if (currentConversationId === id) setCurrentConversationId(null);
  const refreshed = await loadConversations();
  if (currentConversationId && refreshed.some(c => c.id === currentConversationId)) await loadConversation(currentConversationId);
  else if (refreshed.length) await loadConversation(refreshed[0].id);
  else await createNewConversation();
}

async function loadConversation(convId) {
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  setCurrentConversationId(convId);
  try {
    const res = await api('/api/messages?conversationId=' + encodeURIComponent(convId));
    const data = await res.json();
    currentMessages = data.messages || [];
    renderAllMessages();
  } catch (err) {
    console.error('loadConversation error:', err);
    currentMessages = [];
    showEmptyState();
  }
  await loadConversations();
  resumeIfStillGenerating(convId);
}

async function resumeIfStillGenerating(convId) {
  if (isGenerating) return;
  if (!currentMessages.length || currentMessages[currentMessages.length - 1].role !== 'user') return;
  let pendingData;
  try {
    const pendingRes = await api('/api/chat/pending?conversationId=' + encodeURIComponent(convId));
    pendingData = pendingRes.ok ? await pendingRes.json() : { pending: false };
  } catch (e) { return; }
  if (!pendingData.pending) return;

  isGenerating = true; sendBtn.disabled = true;
  const aiIndex = currentMessages.length;
  const msgDiv = document.createElement('div'); msgDiv.className = 'message ai'; msgDiv.dataset.index = aiIndex;
  msgDiv.innerHTML = '<span class="loading-dots">' + t('reconnecting') + '</span>';
  messagesContainer.appendChild(msgDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  try {
    const result = await waitForBackgroundReply(convId);
    if (currentConversationId !== convId) return;
    if (result.messages) { currentMessages = result.messages; renderAllMessages(); await loadConversations(); }
    else { msgDiv.remove(); }
  } finally {
    isGenerating = false; sendBtn.disabled = false;
  }
}

async function createNewConversation() {
  removeGenControls();
  lastPartialReply = ""; lastPartialAiIndex = null; lastPartialUserMessage = null; currentGenerationId = null;
  const res = await api('/api/conversations', { method: 'POST', body: JSON.stringify({}) });
  const data = await res.json();
  setCurrentConversationId(data.id);
  currentMessages = [];
  renderAllMessages();
  await loadConversations();
  if(window.innerWidth <= 768) closeSidebar();
}
