function openMemoryModal() {
  memoryModal.style.display = 'flex';
  memoryList.innerHTML = '<div class="mem-empty"><i class="fas fa-spinner fa-spin mem-empty-ico"></i><p>Loading...</p></div>';
  memorySearchInput.value = '';
  memorySortSelect.value = 'newest';
  selectedMemoryIds.clear();
  refreshBulkBar();
  api('/api/memories').then(r => r.json()).then(data => {
    memoriesCache = data.memories || [];
    autoMemoryToggle.checked = data.autoMemoryEnabled !== false;
    renderMemories();
  }).catch(() => {
    memoryList.innerHTML = '<div class="mem-empty"><i class="fas fa-exclamation-triangle mem-empty-ico"></i><p>Network error</p></div>';
  });
}

function closeMemoryModal() { memoryModal.style.display = 'none'; selectedMemoryIds.clear(); refreshBulkBar(); }

function fmtMemDate(ts) {
  if (!ts) return '';
  const d = Date.now() - ts;
  if (d < 60000) return 'Just now';
  if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
  if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
  if (d < 604800000) return Math.floor(d / 86400000) + 'd ago';
  return new Date(ts).toLocaleDateString();
}

function renderMemories() {
  const filtered = getFilteredMemories();
  memoryList.innerHTML = '';
  memoryCountBadge.innerHTML = '<i class="fas fa-database"></i> ' + memoriesCache.length;
  if (!memoriesCache.length) {
    memoryList.innerHTML = '<div class="mem-empty"><i class="fas fa-brain mem-empty-ico"></i><p>No memories yet. Start chatting or add one below.</p></div>';
    return;
  }
  if (!filtered.length) {
    memoryList.innerHTML = '<div class="mem-empty"><i class="fas fa-search mem-empty-ico"></i><p>No memories match your search</p></div>';
    return;
  }
  filtered.forEach((mem, idx) => {
    const card = document.createElement('div');
    card.className = 'mem-card' + (selectedMemoryIds.has(mem.id) ? ' on' : '');
    card.dataset.id = mem.id;
    card.style.animationDelay = (idx * 25) + 'ms';

    const top = document.createElement('div'); top.className = 'mem-top';
    const chk = document.createElement('input'); chk.type = 'checkbox'; chk.className = 'mem-check';
    chk.checked = selectedMemoryIds.has(mem.id);
    chk.onchange = () => { if (chk.checked) selectedMemoryIds.add(mem.id); else selectedMemoryIds.delete(mem.id); card.classList.toggle('on', chk.checked); refreshBulkBar(); };
    const txt = document.createElement('div'); txt.className = 'mem-text'; txt.textContent = mem.text;
    top.append(chk, txt);

    const meta = document.createElement('div'); meta.className = 'mem-meta';
    const badge = document.createElement('span'); badge.className = 'mem-badge ' + (mem.auto ? 'auto' : 'manual'); badge.textContent = mem.auto ? 'Auto' : 'Manual';
    const date = document.createElement('span'); date.className = 'mem-date'; date.textContent = fmtMemDate(mem.createdAt);
    const star = document.createElement('span'); star.className = 'mem-star' + (memoryFavorites[mem.id] ? ' on' : '');
    star.innerHTML = memoryFavorites[mem.id] ? '<i class="fas fa-star"></i>' : '<i class="far fa-star"></i>';
    star.title = 'Favorite';
    star.onclick = () => {
      if (memoryFavorites[mem.id]) { delete memoryFavorites[mem.id]; star.innerHTML = '<i class="far fa-star"></i>'; star.classList.remove('on'); }
      else { memoryFavorites[mem.id] = true; star.innerHTML = '<i class="fas fa-star"></i>'; star.classList.add('on'); }
      localStorage.setItem('memoryFavorites', JSON.stringify(memoryFavorites));
    };
    meta.append(badge, date, star);

    const actions = document.createElement('div'); actions.className = 'mem-actions';
    const copyBtn = document.createElement('button'); copyBtn.className = 'mc';
    copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy';
    copyBtn.onclick = async () => { try { await navigator.clipboard.writeText(mem.text); copyBtn.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(() => copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy', 1500); } catch (e) {} };

    const editBtn = document.createElement('button'); editBtn.className = 'me';
    editBtn.innerHTML = '<i class="fas fa-pen"></i> Edit';
    editBtn.onclick = () => {
      txt.contentEditable = 'true'; txt.focus();
      editBtn.innerHTML = '<i class="fas fa-check"></i> Save';
      const cancelBtn = document.createElement('button'); cancelBtn.innerHTML = '<i class="fas fa-times"></i> Cancel';
      cancelBtn.onclick = () => { txt.contentEditable = 'false'; txt.textContent = mem.text; editBtn.innerHTML = '<i class="fas fa-pen"></i> Edit'; cancelBtn.remove(); };
      actions.insertBefore(cancelBtn, editBtn.nextSibling);
      editBtn.onclick = async () => {
        const newText = txt.textContent.trim();
        if (!newText || newText === mem.text) { txt.contentEditable = 'false'; editBtn.innerHTML = '<i class="fas fa-pen"></i> Edit'; cancelBtn.remove(); return; }
        try { await api('/api/memories/' + mem.id, { method: 'PUT', body: JSON.stringify({ text: newText }) }); mem.text = newText; txt.contentEditable = 'false'; editBtn.innerHTML = '<i class="fas fa-pen"></i> Edit'; cancelBtn.remove(); toastMem('Memory updated'); } catch (e) { toastMem('Failed to update'); }
      };
    };

    const delBtn = document.createElement('button'); delBtn.className = 'md';
    delBtn.innerHTML = '<i class="fas fa-trash"></i> Delete';
    delBtn.onclick = async () => {
      card.classList.add('out'); lastDeletedMemories = [{ ...mem }];
      setTimeout(async () => { await api('/api/memories/' + mem.id, { method: 'DELETE' }); memoriesCache = memoriesCache.filter(m => m.id !== mem.id); selectedMemoryIds.delete(mem.id); renderMemories(); refreshBulkBar(); toastMem('Memory deleted', true); }, 200);
    };

    actions.append(copyBtn, editBtn, delBtn);
    card.append(top, meta, actions);
    memoryList.appendChild(card);
  });
}

function refreshBulkBar() {
  memoryBulkBar.classList.toggle('on', selectedMemoryIds.size > 0);
  memoryBulkCount.textContent = selectedMemoryIds.size + ' selected';
}

function toastMem(msg, undo = false) {
  const ico = { 'Memory updated': 'fa-check-circle', 'Memory deleted': 'fa-trash', 'Memory added': 'fa-plus-circle', 'Memory restored': 'fa-undo', 'Failed to update': 'fa-exclamation-triangle' }[msg] || 'fa-check-circle';
  const clr = msg.includes('delete') ? 'var(--danger)' : msg.includes('Failed') ? '#f59e0b' : 'var(--accent)';
  memoryToastText.innerHTML = '<i class="fas ' + ico + '" style="color:' + clr + '"></i> ' + msg;
  memoryToastUndo.style.display = undo ? 'inline-block' : 'none';
  memoryToast.classList.add('on');
  clearTimeout(memoryUndoTimer);
  memoryUndoTimer = setTimeout(() => { memoryToast.classList.remove('on'); lastDeletedMemories = []; }, 5000);
}
