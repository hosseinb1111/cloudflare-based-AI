function logout() {
  localStorage.removeItem('token'); localStorage.removeItem('username');
  token = null; username = null;
  authScreen.style.display = 'flex'; appContainer.style.display = 'none';
  currentConversationId = null; currentMessages = []; conversationsCache = [];
  renderConversationList(); renderAllMessages();
}

function setMode(m) {
  if (authBusy || m === authMode) return;
  authMode = m; authError.textContent = '';
  touched.user = touched.pass = touched.confirm = false; authConfirm.value = '';
  renderAuthMode();
}

async function initApp() {
  currentConversationId = localStorage.getItem('currentConversationId') || null;
  conversationsCache = [];
  currentMessages = [];
  const conversations = await loadConversations();
  if (currentConversationId && conversations.some(c => c.id === currentConversationId)) { await loadConversation(currentConversationId); }
  else if (conversations.length) { await loadConversation(conversations[0].id); }
  else { await createNewConversation(); }
}
