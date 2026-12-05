import { handleRelay } from '../src/relay.mjs';

/**
 * 서버리스 함수 진입점. GET /api/tago?op=...&...
 * 웹 표준 형식(Request를 받아 Response를 돌려준다)이라 Vercel과 로컬 서버에서 같은 코드를 쓴다.
 */
export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { allow: 'GET' } });
    }
    const result = await handleRelay(new URL(request.url), {
      serviceKey: process.env.DATA_GO_KR_SERVICE_KEY,
    });
    return new Response(result.body, { status: result.status, headers: result.headers });
  },
};
