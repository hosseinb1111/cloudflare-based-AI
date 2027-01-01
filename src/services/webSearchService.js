export async function performWebSearch(env, query) {
  if (!env.TAVILY_API_KEY) {
    return { ok: false, results: [], error: 'Web search is not configured.' };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query,
        search_depth: 'basic',
        max_results: 5,
        include_answer: false,
        include_images: false,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (res.status === 429) return { ok: false, results: [], error: 'Web search rate limit reached.' };
    if (!res.ok) return { ok: false, results: [], error: `Web search failed (status ${res.status}).` };
    const data = await res.json();
    const rawResults = Array.isArray(data.results) ? data.results : [];
    const results = rawResults.slice(0, 5).map(r => ({
      title: (r.title || 'Untitled').toString().slice(0, 200),
      content: (r.content || '').toString().slice(0, 600),
      url: (r.url || '').toString(),
    }));
    return { ok: true, results, error: null };
  } catch (err) {
    clearTimeout(timeoutId);
    const message = err.name === 'AbortError' ? 'Web search timed out.' : 'Web search unavailable.';
    return { ok: false, results: [], error: message };
  }
}

export function buildWebSearchSystemMessage(results) {
  if (!results || results.length === 0) return null;
  const formatted = results
    .map((r, i) => `[${i + 1}] ${r.title}\n${r.content}\nSource: ${r.url}`)
    .join('\n\n');
  return (
    'The following information was retrieved from a web search. Use it to answer accurately. ' +
    'If the search results are insufficient, say so instead of making up information. ' +
    'Where helpful, reference sources inline using their bracketed number (e.g. [1]).\n\n' +
    formatted
  );
}
