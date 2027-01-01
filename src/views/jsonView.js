export function methodNotAllowed(allow) {
  return new Response(JSON.stringify({ error: 'Method not allowed', allow }), {
    status: 405,
    headers: { 'Content-Type': 'application/json', 'Allow': allow.join(', ') },
  });
}

export function jsonNotFound() {
  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
