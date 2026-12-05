import { handleRelay } from '../src/relay.mjs';

/**
 * 서버리스 함수 진입점. GET /api/tago?op=...&...
 * Node 형식(req, res)으로 작성해 Vercel 등에서 그대로 쓸 수 있게 했다. 배포 설정은 다음 단계에서 확정한다.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET');
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const result = await handleRelay(url, { serviceKey: process.env.DATA_GO_KR_SERVICE_KEY });
  res.statusCode = result.status;
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
  res.end(result.body);
}
