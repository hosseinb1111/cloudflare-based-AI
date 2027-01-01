logoutBtn.addEventListener('click', logout);

if (!token || !username) { authScreen.style.display = 'flex'; appContainer.style.display = 'none'; }
else { authScreen.style.display = 'none'; appContainer.style.display = 'flex'; usernameDisplay.textContent = username; initApp(); }

document.querySelectorAll('.auth-tab').forEach((b) => {
  b.addEventListener('click', () => setMode(b.dataset.mode));
  b.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); const next = authMode === 'login' ? 'signup' : 'login'; setMode(next); $a(next === 'login' ? 'tabLogin' : 'tabSignup').focus();
  });
});

$a('authSwitch').addEventListener('click', () => setMode(authMode === 'login' ? 'signup' : 'login'));

Object.keys(fields).forEach((k) => {
  const el = fields[k][2];
  el.addEventListener('blur', () => { if (el.value) touched[k] = true; paintField(k, false); });
  el.addEventListener('input', () => {
    authError.textContent = '';
    paintField(k, false);
    if (k === 'pass' && touched.confirm) paintField('confirm', false);
  });
});

pwToggle.addEventListener('click', () => {
  const show = authPassword.type === 'password';
  [authPassword, authConfirm].forEach((i) => { i.type = show ? 'text' : 'password'; });
  pwToggle.setAttribute('aria-pressed', String(show));
  pwToggle.firstElementChild.className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
  pwToggle.setAttribute('aria-label', t(show ? 'hidePw' : 'showPw'));
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (authBusy) return;
  const keys = authMode === 'signup' ? ['user', 'pass', 'confirm'] : ['user', 'pass'];
  keys.forEach((k) => { touched[k] = true; });
  const bad = keys.filter((k) => paintField(k, true));
  if (bad.length) { fields[bad[0]][2].focus(); return; }
  const u = fieldValue('user'), p = fieldValue('pass');
  authError.textContent = ''; setBusy(true);
  try {
    const res = await fetch(authMode === 'login' ? '/api/login' : '/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
    let data = {}; try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      authError.textContent = authErrorText(res.status, data);
      if (res.status === 409) authUsername.focus();
      return;
    }
    token = data.token; username = u;
    localStorage.setItem('token', token); localStorage.setItem('username', username);
    authPassword.value = ''; authConfirm.value = ''; touched.user = touched.pass = touched.confirm = false;
    authScreen.style.display = 'none'; appContainer.style.display = 'flex';
    usernameDisplay.textContent = username; initApp();
  } catch (err) { authError.textContent = t('errNetwork'); }
  finally { setBusy(false); }
});

applyTranslations = function () { _applyTranslationsBase(); renderAuthMode(); };

renderAuthMode();

if (storedTheme) html.dataset.theme = storedTheme;

themeDarkBtn.addEventListener('click', () => setTheme('dark'));

themeLightBtn.addEventListener('click', () => setTheme('light'));

syncThemeButtons();

settingsToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); settingsMenu.classList.toggle('open'); });

document.addEventListener('click', (e) => { if (settingsMenu.classList.contains('open') && !settingsMenu.contains(e.target) && e.target !== settingsToggleBtn) { settingsMenu.classList.remove('open'); } });

settingsLogoutBtn.addEventListener('click', () => { settingsMenu.classList.remove('open'); logout(); });

[authLangToggleEl, settingsLangToggleEl].forEach(toggle => {
  if (!toggle) return;
  toggle.querySelectorAll('[data-lang-btn]').forEach(btn => { btn.addEventListener('click', () => setLanguage(btn.getAttribute('data-lang-btn'))); });
});

sidebarToggle.addEventListener('click', () => isSidebarOpen() ? closeSidebar() : openSidebar());

overlay.addEventListener('click', closeSidebar);

window.addEventListener('resize', () => { sidebar.classList.remove('open'); sidebar.classList.remove('collapsed'); overlay.classList.remove('show'); });

applyTranslations();

webSearchBtn.addEventListener('click', () => { webSearchEnabled = !webSearchEnabled; localStorage.setItem('webSearchEnabled', String(webSearchEnabled)); syncWebSearchBtn(); });

syncWebSearchBtn();

uploadBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => { readImageFiles(e.target.files); fileInput.value = ''; });

window.addEventListener('dragenter', (e) => { if (!containsFiles(e) || appContainer.style.display === 'none') return; e.preventDefault(); dragCounter++; dropOverlay.classList.add('show'); });

window.addEventListener('dragover', (e) => { if (!containsFiles(e) || appContainer.style.display === 'none') return; e.preventDefault(); });

window.addEventListener('dragleave', (e) => { if (!containsFiles(e)) return; dragCounter = Math.max(0, dragCounter - 1); if (dragCounter === 0) dropOverlay.classList.remove('show'); });

window.addEventListener('drop', (e) => {
  if (!containsFiles(e) || appContainer.style.display === 'none') { return; }
  e.preventDefault(); dragCounter = 0; dropOverlay.classList.remove('show');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { readImageFiles(e.dataTransfer.files); }
});

userInput.addEventListener('input', autoResizeTextarea);

userInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });

messagesContainer.addEventListener('scroll', () => { const near = isNearBottom(); userNearBottom = near; if (near || !isStreamingActive) hideJumpBottom(); }, { passive: true });

searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim();
  searchClearBtn.classList.toggle('show', !!q);
  clearTimeout(searchDebounceTimer);
  if (!q) { closeSearchPanel(); return; }
  searchDebounceTimer = setTimeout(() => runSemanticSearch(q), 300);
});

searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) openSearchPanel(); });

document.addEventListener('click', (e) => { if (!searchResultsPanel.contains(e.target) && e.target !== searchInput) closeSearchPanel(); });

searchClearBtn.addEventListener('click', () => { searchInput.value = ''; searchClearBtn.classList.remove('show'); closeSearchPanel(); });

openMemoryBtn.addEventListener('click', () => { settingsMenu.classList.remove('open'); openMemoryModal(); });

document.getElementById('memoryCloseBtn').addEventListener('click', closeMemoryModal);

memoryModal.addEventListener('click', (e) => { if (e.target === memoryModal) closeMemoryModal(); });

memoryToastUndo.onclick = async () => {
  if (!lastDeletedMemories.length) return;
  for (const m of lastDeletedMemories) await api('/api/memories', { method: 'POST', body: JSON.stringify({ text: m.text }) });
  memoryToast.classList.remove('on'); clearTimeout(memoryUndoTimer); lastDeletedMemories = [];
  const data = await api('/api/memories').then(r => r.json());
  memoriesCache = data.memories || []; renderMemories(); toastMem('Memory restored');
};

memorySearchInput.addEventListener('input', renderMemories);

memorySortSelect.addEventListener('change', renderMemories);

memoryBulkSelectAll.onclick = () => {
  const f = getFilteredMemories();
  if (selectedMemoryIds.size === f.length) selectedMemoryIds.clear(); else f.forEach(m => selectedMemoryIds.add(m.id));
  renderMemories(); refreshBulkBar();
};

memoryBulkDelete.onclick = async () => {
  if (!selectedMemoryIds.size) return;
  if (!confirm('Delete ' + selectedMemoryIds.size + ' selected memories?')) return;
  const ids = [...selectedMemoryIds];
  lastDeletedMemories = memoriesCache.filter(m => ids.includes(m.id)).map(m => ({ ...m }));
  for (const id of ids) await api('/api/memories/' + id, { method: 'DELETE' });
  memoriesCache = memoriesCache.filter(m => !selectedMemoryIds.has(m.id));
  selectedMemoryIds.clear(); renderMemories(); refreshBulkBar(); toastMem(ids.length + ' memories deleted', true);
};

autoMemoryToggle.addEventListener('change', async () => { try { await api('/api/memories/settings', { method: 'PUT', body: JSON.stringify({ autoMemoryEnabled: autoMemoryToggle.checked }) }); } catch (e) {} });

document.getElementById('memoryAddBtn').addEventListener('click', addMemoryManually);

memoryAddInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addMemoryManually(); });

exportBtn.addEventListener('click', (e) => { e.stopPropagation(); exportMenu.classList.toggle('open'); });

document.addEventListener('click', (e) => { if (exportMenu.classList.contains('open') && !exportMenu.contains(e.target) && e.target !== exportBtn) { exportMenu.classList.remove('open'); } });

exportMenu.querySelectorAll('button[data-format]').forEach(btn => {
  btn.addEventListener('click', async () => { exportMenu.classList.remove('open'); await exportConversation(btn.getAttribute('data-format')); });
});

newChatBtn.onclick = createNewConversation;

sendBtn.onclick = sendMessage;
