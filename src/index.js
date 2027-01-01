import { handleRequest } from './router.js';
import { withResponseHardening } from './middleware/security.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    let response;
    if (pathname.startsWith('/api/') || request.method !== 'GET') {
      response = await handleRequest(request, env, ctx);
    } else {
      const assetUrl = new URL(request.url);
      if (pathname === '/chat') assetUrl.pathname = '/';
      response = await env.ASSETS.fetch(new Request(assetUrl, request));
    }
    return withResponseHardening(response, request, env);
  },
};
