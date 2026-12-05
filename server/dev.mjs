import { createServer } from 'node:http';

import handler from './api/tago.js';

/** 로컬 확인용 서버. `npm run dev` 로 띄운다. */
const port = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (url.pathname !== '/api/tago') {
    res.statusCode = 404;
    res.end();
    return;
  }
  try {
    const response = await handler.fetch(new Request(url, { method: req.method }));
    res.statusCode = response.status;
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(await response.text());
  } catch {
    res.statusCode = 500;
    res.end();
  }
}).listen(port, () => {
  console.log(`중계 서버: http://localhost:${port}/api/tago`);
  if (!process.env.DATA_GO_KR_SERVICE_KEY) {
    console.log('주의: DATA_GO_KR_SERVICE_KEY 가 없습니다. server/.env 를 만들어 주세요.');
  }
});
