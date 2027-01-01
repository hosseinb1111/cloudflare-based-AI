export function formatTimestamp(ts) {
  try { return new Date(ts || Date.now()).toISOString(); } catch { return new Date().toISOString(); }
}

export function buildExportMarkdown(conv, messages) {
  let out = `# ${conv.title || 'Conversation'}\n\n`;
  out += `_Exported ${formatTimestamp(Date.now())}_\n\n---\n\n`;
  for (const m of messages) {
    const speaker = m.role === 'user' ? '**You**' : '**Assistant**';
    out += `${speaker} _(${formatTimestamp(m.created_at)})_\n\n${m.content || ''}\n\n`;
    if (m.images && m.images.length) {
      m.images.forEach((img, i) => { out += `![attached image ${i + 1}](${img})\n\n`; });
    }
    out += `---\n\n`;
  }
  return out;
}

export function buildExportTxt(conv, messages) {
  let out = `${conv.title || 'Conversation'}\n`;
  out += `Exported ${formatTimestamp(Date.now())}\n`;
  out += `${'='.repeat(40)}\n\n`;
  for (const m of messages) {
    const speaker = m.role === 'user' ? 'You' : 'Assistant';
    out += `[${formatTimestamp(m.created_at)}] ${speaker}:\n${(m.content || '').replace(/[#*`_>]/g, '')}\n\n`;
    if (m.images && m.images.length) out += `(${m.images.length} image attachment${m.images.length > 1 ? 's' : ''})\n\n`;
  }
  return out;
}

export function escapeHtmlServer(str) {
  return (str || '').toString()
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function simpleMarkdownToHtml(md) {
  let html = escapeHtmlServer(md);
  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.*)$/gm, '<h1>$1</h1>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\n{2,}/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');
  return `<p>${html}</p>`;
}

export function buildExportHtml(conv, messages) {
  const title = escapeHtmlServer(conv.title || 'Conversation');
  const rows = messages.map(m => {
    const speaker = m.role === 'user' ? 'You' : 'Assistant';
    const imgs = (m.images || []).map(src => `<img src="${src}" style="max-width:240px;border-radius:6px;margin:6px 6px 0 0;">`).join('');
    return `
      <div class="msg ${m.role === 'user' ? 'user' : 'assistant'}">
        <div class="meta">${speaker} · ${escapeHtmlServer(formatTimestamp(m.created_at))}</div>
        <div class="content">${simpleMarkdownToHtml(m.content || '')}</div>
        ${imgs ? `<div class="imgs">${imgs}</div>` : ''}
      </div>`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
  body { font-family: -apple-system, system-ui, sans-serif; background:#09090b; color:#fafafa; max-width:820px; margin:0 auto; padding:32px 20px; line-height:1.6; }
  h1 { font-size:22px; border-bottom:1px solid #27272a; padding-bottom:12px; }
  .msg { margin-bottom:20px; padding:14px 18px; border-radius:8px; border:1px solid #27272a; }
  .msg.user { background:#18181b; margin-left:15%; }
  .msg.assistant { background:#121214; margin-right:15%; }
  .meta { font-size:11px; text-transform:uppercase; letter-spacing:0.5px; color:#a1a1aa; margin-bottom:8px; }
  pre { background:#18181b; padding:12px; border-radius:6px; overflow-x:auto; }
  code { background:#18181b; padding:2px 4px; border-radius:3px; }
  img { display:block; }
</style>
</head>
<body>
<h1>${title}</h1>
${rows}
</body>
</html>`;
}

export function buildExportJson(conv, messages) {
  return JSON.stringify({
    conversationId: conv.id,
    title: conv.title,
    exportedAt: formatTimestamp(Date.now()),
    updatedAt: conv.updated_at ? formatTimestamp(conv.updated_at) : null,
    messages: messages.map(m => ({
      role: m.role,
      content: m.content || '',
      images: m.images || [],
      timestamp: formatTimestamp(m.created_at),
    })),
  }, null, 2);
}

export function buildExportResponse(conv, messages, format) {
  const safeTitle = (conv.title || 'chat').replace(/[^a-z0-9\-_]+/gi, '_').slice(0, 60) || 'chat';
  let body, contentType, ext;
  switch (format) {
    case 'txt': body = buildExportTxt(conv, messages); contentType = 'text/plain; charset=utf-8'; ext = 'txt'; break;
    case 'html': body = buildExportHtml(conv, messages); contentType = 'text/html; charset=utf-8'; ext = 'html'; break;
    case 'json': body = buildExportJson(conv, messages); contentType = 'application/json; charset=utf-8'; ext = 'json'; break;
    case 'markdown':
    default: body = buildExportMarkdown(conv, messages); contentType = 'text/markdown; charset=utf-8'; ext = 'md'; break;
  }
  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${safeTitle}.${ext}"`,
    },
  });
}
