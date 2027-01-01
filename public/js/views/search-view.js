function syncWebSearchBtn() { webSearchBtn.classList.toggle('active', webSearchEnabled); }

function showWebSearchToast(msg) {
  webSearchToastText.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#f59e0b"></i> ' + msg;
  webSearchToast.classList.add('on');
  clearTimeout(webSearchToastTimer);
  webSearchToastTimer = setTimeout(() => { webSearchToast.classList.remove('on'); }, 4500);
}

function highlightMatch(text, query) {
  const safeText = escapeHtml(text || '');
  const q = (query || '').trim();
  if (!q) return safeText;
  const safeQuery = escapeHtml(q);
  const lowerText = safeText.toLowerCase();
  const lowerQuery = safeQuery.toLowerCase();
  let result = '';
  let cursor = 0;
  let idx = lowerText.indexOf(lowerQuery, cursor);
  while (idx !== -1) {
    result += safeText.slice(cursor, idx);
    result += '<mark>' + safeText.slice(idx, idx + safeQuery.length) + '</mark>';
    cursor = idx + safeQuery.length;
    idx = lowerText.indexOf(lowerQuery, cursor);
  }
  result += safeText.slice(cursor);
  return result;
}

function renderSearchResults(results, query) {
  searchResultsPanel.innerHTML = '';
  if (!results || !results.length) {
    const empty = document.createElement('div'); empty.className = 'search-result-empty'; empty.textContent = t('searchNoResults');
    searchResultsPanel.appendChild(empty);
  } else {
    results.forEach(r => {
      const item = document.createElement('div'); item.className = 'search-result-item';
      const title = document.createElement('div'); title.className = 'search-result-title'; title.textContent = r.title || 'Session';
      const snippet = document.createElement('div'); snippet.className = 'search-result-snippet'; snippet.innerHTML = highlightMatch(r.snippet || '', query);
      item.append(title, snippet);
      item.addEventListener('click', () => { loadConversation(r.conversationId); closeSearchPanel(); searchInput.value = ''; searchClearBtn.classList.remove('show'); if (window.innerWidth <= 768) closeSidebar(); });
      searchResultsPanel.appendChild(item);
    });
  }
  openSearchPanel();
}

function openSearchPanel() { searchResultsPanel.classList.add('open'); }

function closeSearchPanel() { searchResultsPanel.classList.remove('open'); }
