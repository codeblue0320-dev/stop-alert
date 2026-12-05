import assert from 'node:assert/strict';
import { test } from 'node:test';

import handler from '../api/tago.js';

test('GET 이 아닌 요청은 405', async () => {
  const response = await handler.fetch(new Request('http://localhost/api/tago?op=cityCodes', { method: 'POST' }));
  assert.equal(response.status, 405);
});

test('잘못된 기능 이름은 400과 JSON 오류를 돌려준다', async () => {
  process.env.DATA_GO_KR_SERVICE_KEY = 'test-key';
  const response = await handler.fetch(new Request('http://localhost/api/tago?op=nope'));
  assert.equal(response.status, 400);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.match((await response.json()).error, /알 수 없는 기능/);
});
