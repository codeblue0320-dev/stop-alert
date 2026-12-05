import { createServer } from 'node:http';

import handler from './api/tago.mjs';

/** 로컬 확인용 서버. `npm run dev` 로 띄운다. */
const port = Number(process.env.PORT ?? 8787);

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  if (pathname !== '/api/tago') {
    res.statusCode = 404;
    res.end();
    return;
  }
  handler(req, res).catch(() => {
    res.statusCode = 500;
    res.end();
  });
}).listen(port, () => {
  console.log(`중계 서버: http://localhost:${port}/api/tago`);
  if (!process.env.DATA_GO_KR_SERVICE_KEY) {
    console.log('주의: DATA_GO_KR_SERVICE_KEY 가 없습니다. server/.env 를 만들어 주세요.');
  }
});
