function detectBrowserLanguage() { const nav = (navigator.language || navigator.userLanguage || 'en').toLowerCase(); return nav.startsWith('fa') ? 'fa' : 'en'; }

function t(key) { return (translations[currentLang] && translations[currentLang][key]) || translations.en[key] || key; }

async function api(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) { logout(); throw new Error('Session expired'); }
  return res;
}

function pwScore(p) {
  const lo = /[a-z]/.test(p), up = /[A-Z]/.test(p), num = /[0-9]/.test(p);
  if (p.length >= 12 && lo && up && num) return 3;
  if (p.length >= 10 && lo && (up || num)) return 2;
  return p.length >= 6 ? 1 : 0;
}

function fieldValue(k) { return fields[k][2].value.trim(); }

function fieldError(k) {
  const v = fieldValue(k);
  if (k === 'user') return !v ? 'errUserEmpty' : (authMode === 'signup' && !USER_RE.test(v) ? 'errUserFormat' : '');
  if (k === 'pass') return !v ? 'errPassEmpty' : (authMode === 'signup' && v.length < 6 ? 'errPassShort' : '');
  return v !== fieldValue('pass') ? 'errMatch' : '';
}

function readImageFiles(fileList) {
  const files = Array.from(fileList).filter(f => ACCEPTED_IMAGE_TYPES.includes(f.type));
  const rejected = [];
  files.forEach(file => {
    if (attachedImages.length >= MAX_IMAGES_PER_MESSAGE_CLIENT) { rejected.push(file.name + ' (too many images)'); return; }
    if (file.size > MAX_IMAGE_BYTES_CLIENT) { rejected.push(file.name + ' (over 5MB)'); return; }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (attachedImages.length >= MAX_IMAGES_PER_MESSAGE_CLIENT) return;
      const base64 = event.target.result; attachedImages.push({ name: file.name, base64 }); renderImagePreviews();
    };
    reader.onerror = () => { rejected.push(file.name + ' (could not be read)'); };
    reader.readAsDataURL(file);
  });
  if (rejected.length) { showWebSearchToast('Skipped: ' + rejected.join(', ')); }
}

async function updateMessagesOnServer(messages) { await api('/api/messages', { method: 'PUT', body: JSON.stringify({ conversationId: currentConversationId, messages }) }); }

function setCurrentConversationId(id) { currentConversationId = id; if (id) localStorage.setItem('currentConversationId', id); else localStorage.removeItem('currentConversationId'); }

function getFilteredMemories() {
  let list = [...memoriesCache];
  const q = (memorySearchInput.value || '').trim().toLowerCase();
  if (q) list = list.filter(m => (m.text || '').toLowerCase().includes(q));
  const s = memorySortSelect.value;
  if (s === 'oldest') list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  else if (s === 'manual') list.sort((a, b) => ((b.auto ? 0 : 1) - (a.auto ? 0 : 1)) || ((b.createdAt || 0) - (a.createdAt || 0)));
  else if (s === 'auto') list.sort((a, b) => ((a.auto ? 0 : 1) - (b.auto ? 0 : 1)) || ((b.createdAt || 0) - (a.createdAt || 0)));
  else if (s === 'favorite') list.sort((a, b) => ((memoryFavorites[b.id] ? 1 : 0) - (memoryFavorites[a.id] ? 1 : 0)) || ((b.createdAt || 0) - (a.createdAt || 0)));
  else list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return list;
}
