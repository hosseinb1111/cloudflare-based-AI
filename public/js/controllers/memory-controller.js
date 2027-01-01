async function addMemoryManually() {
  const text = memoryAddInput.value.trim(); if (!text) return;
  try { const res = await api('/api/memories', { method: 'POST', body: JSON.stringify({ text }) }); const data = await res.json(); memoriesCache.push(data.memory); memoryAddInput.value = ''; renderMemories(); toastMem('Memory added'); } catch (e) {}
}
