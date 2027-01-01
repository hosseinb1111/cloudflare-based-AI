function applyTranslations() {
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'fa' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.getAttribute('data-i18n')); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.getAttribute('data-i18n-placeholder')); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.getAttribute('data-i18n-title')); });
  [authLangToggleEl, settingsLangToggleEl].forEach(toggle => {
    if (!toggle) return;
    toggle.dataset.lang = currentLang;
    toggle.querySelectorAll('[data-lang-btn]').forEach(btn => { btn.classList.toggle('active', btn.getAttribute('data-lang-btn') === currentLang); });
  });
  if (typeof conversationsCache !== 'undefined') renderConversationList();
  if (typeof currentMessages !== 'undefined') { if (!currentMessages.length && messagesContainer && !isGenerating) showEmptyState(); }
}

async function setImageSrc(imgEl, src) {
  if (!src || !src.startsWith('/api/attachments/')) { imgEl.src = src; return; }
  if (attachmentObjectUrlCache.has(src)) { imgEl.src = attachmentObjectUrlCache.get(src); return; }
  try {
    const res = await api(src);
    if (!res.ok) throw new Error('Failed to load image');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    attachmentObjectUrlCache.set(src, objectUrl);
    imgEl.src = objectUrl;
  } catch (err) {
    console.error('Image load error:', err);
    imgEl.alt = 'Image unavailable';
  }
}

function paintField(k, show) {
  const [box, hint] = fields[k]; const err = fieldError(k); const v = fieldValue(k);
  const showErr = (show || touched[k]) && err;
  let msg = '';
  if (showErr) msg = t(err);
  else if (authMode === 'signup' && k === 'user') msg = t('hintUser');
  else if (authMode === 'signup' && k === 'pass') msg = v ? t(['', 'pwWeak', 'pwOk', 'pwStrong'][pwScore(v)] || 'pwWeak') : t('hintPass');
  box.classList.toggle('invalid', !!showErr);
  box.classList.toggle('valid', !err && !!v && authMode === 'signup');
  hint.textContent = msg;
  if (k === 'pass') { pwMeter.dataset.level = String(v ? pwScore(v) : 0); }
  return err;
}

function renderAuthMode() {
  const login = authMode === 'login';
  [['tabLogin', 'login'], ['tabSignup', 'signup']].forEach(([id, m]) => { const b = $a(id); b.setAttribute('aria-selected', String(m === authMode)); b.tabIndex = m === authMode ? 0 : -1; });
  $a('authSubtitle').textContent = t(login ? 'subLogin' : 'subSignup');
  $a('authSubmitLabel').textContent = t(authBusy ? (login ? 'busyLogin' : 'busySignup') : (login ? 'btnLogin' : 'btnSignup'));
  $a('authSwitchText').textContent = t(login ? 'switchToSignupText' : 'switchToLoginText');
  $a('authSwitch').textContent = t(login ? 'switchToSignupBtn' : 'switchToLoginBtn');
  fields.confirm[0].hidden = login; pwMeter.hidden = login;
  authPassword.setAttribute('autocomplete', login ? 'current-password' : 'new-password');
  const shown = authPassword.type === 'text';
  pwToggle.setAttribute('aria-label', t(shown ? 'hidePw' : 'showPw'));
  Object.keys(fields).forEach((k) => paintField(k, false));
}

function setBusy(b) {
  authBusy = b; authSubmit.disabled = b; authSubmit.classList.toggle('busy', b);
  authSubmit.setAttribute('aria-busy', String(b));
  Object.values(fields).forEach((f) => { f[2].disabled = b; });
  renderAuthMode();
}

function setTheme(newTheme) { html.dataset.theme = newTheme; localStorage.setItem('theme', newTheme); syncThemeButtons(); }

function syncThemeButtons() { const active = html.dataset.theme === 'light' ? 'light' : 'dark'; themeDarkBtn.classList.toggle('active', active === 'dark'); themeLightBtn.classList.toggle('active', active === 'light'); }

function isMobileViewport() { return window.innerWidth <= 768; }

function openSidebar() { if (isMobileViewport()) { sidebar.classList.add('open'); overlay.classList.add('show'); } else { sidebar.classList.remove('collapsed'); } }

function closeSidebar() { if (isMobileViewport()) { sidebar.classList.remove('open'); overlay.classList.remove('show'); } else { sidebar.classList.add('collapsed'); } }

function isSidebarOpen() { return isMobileViewport() ? sidebar.classList.contains('open') : !sidebar.classList.contains('collapsed'); }

function renderImagePreviews() {
  imagePreviewContainer.innerHTML = '';
  attachedImages.forEach((img, index) => {
    const item = document.createElement('div'); item.className = 'image-preview-item';
    const imgEl = document.createElement('img'); imgEl.src = img.base64;
    const removeBtn = document.createElement('button'); removeBtn.className = 'remove-image-btn'; removeBtn.innerHTML = '<i class="fas fa-times"></i>';
    removeBtn.onclick = () => { attachedImages.splice(index, 1); renderImagePreviews(); };
    item.append(imgEl, removeBtn); imagePreviewContainer.appendChild(item);
  });
}

function autoResizeTextarea() { userInput.style.height = 'auto'; userInput.style.height = Math.min(userInput.scrollHeight, 200) + 'px'; }

function isRTLText(text) { const rtlRegex = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/; return rtlRegex.test(text); }

function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str; return div.innerHTML; }

function autoGrowEditTextarea(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }

function isNearBottom() { const threshold = 100; return (messagesContainer.scrollHeight - messagesContainer.scrollTop - messagesContainer.clientHeight) < threshold; }

function renderConversationList() {
  conversationListEl.innerHTML = '';
  if (conversationsCache.length) {
    conversationsCache.forEach((conv) => {
      const item = document.createElement('div'); item.className = 'history-item' + (currentConversationId === conv.id ? ' active-conv' : '');
      const title = document.createElement('span'); title.className = 'history-title'; title.textContent = conv.title || 'Session';
      const del = document.createElement('span'); del.className = 'delete-chat'; del.innerHTML = '<i class="fas fa-times"></i>';
      del.onclick = (e) => { e.stopPropagation(); deleteConversation(conv.id); };
      item.append(title, del);
      item.onclick = () => { loadConversation(conv.id); if(window.innerWidth <= 768) closeSidebar(); };
      conversationListEl.appendChild(item);
    });
  } else {
    const empty = document.createElement('div'); empty.style.color = 'var(--text-muted)'; empty.style.fontSize = '12px'; empty.textContent = t('noSessions');
    conversationListEl.appendChild(empty);
  }
}
