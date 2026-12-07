import test from 'node:test';
import assert from 'node:assert/strict';
import { findPhotos, photoScore, rankPhotos } from '../../src/main/travelPhoto.js';
import { photoQueries } from '../../src/shared/travel.js';

const candidate = (title) => ({ title, url: `https://x/${encodeURIComponent(title)}`, thumb: '' });

test('标题里没有这个地方的名字，一律不要', () => {
  assert.equal(photoScore(candidate('QQ炫舞壁纸'), '凤凰古城'), 0);
  assert.equal(photoScore(candidate('汉字字典大全'), '凤凰古城'), 0);
  assert.equal(photoScore(candidate(''), '凤凰古城'), 0);
});

test('名字出现了才算沾边，风景类的加分，攻略票务类的扣分', () => {
  assert.ok(photoScore(candidate('凤凰古城高清图片下载'), '凤凰古城') > 0);
  assert.ok(
    photoScore(candidate('凤凰古城实景风景摄影'), '凤凰古城') >
      photoScore(candidate('凤凰古城'), '凤凰古城'),
  );
  assert.ok(
    photoScore(candidate('凤凰古城一日游团购优惠'), '凤凰古城') <= 0,
  );
});

test('排序把最像照片的放前面', () => {
  const ranked = rankPhotos(
    [
      candidate('凤凰古城门票预订'),
      candidate('凤凰古城夜景全景摄影'),
      candidate('别的景点的照片'),
    ],
    '凤凰古城',
  );
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].title, '凤凰古城夜景全景摄影');
});

test('搜图的词围着地方名转，不带别的景点', () => {
  const qs = photoQueries({ name: '五大道', province: '天津' });
  assert.equal(qs[0], '五大道');
  assert.ok(qs.includes('五大道 风景'));
  assert.ok(qs.includes('天津五大道'));
  for (const q of qs) assert.ok(q.includes('五大道'));
});

test('省名已经在名字里就不重复加', () => {
  const qs = photoQueries({ name: '福建土楼', province: '福建' });
  assert.equal(qs.includes('福建福建土楼'), false);
});

test('没名字就没什么可搜的', () => {
  assert.deepEqual(photoQueries({ province: '湖南' }), []);
});

test('找到照片时用第一个能下下来的', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('/images/async')) {
      return {
        ok: true,
        status: 200,
        async text() {
          return 'm="{&quot;t&quot;:&quot;五大道街景摄影&quot;,&quot;murl&quot;:&quot;https://img/a.jpg&quot;,&quot;turl&quot;:&quot;https://img/a.jpg&quot;}"';
        },
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'image/jpeg' },
      async arrayBuffer() {
        return new Uint8Array(1024 * 16).buffer;
      },
    };
  };
  const found = await findPhotos(fetchImpl, ['五大道 风景'], '五大道');
  assert.equal(found.length, 1);
  assert.equal(found[0].title, '五大道街景摄影');
  assert.equal(found[0].buf.length, 1024 * 16);
  assert.ok(calls.some((u) => u.includes('a.jpg')));
});

test('搜不到就一张也不给', async () => {
  const fetchImpl = async (url) => {
    if (url.includes('/images/async')) {
      return { ok: true, status: 200, async text() { return 'm="{&quot;t&quot;:&quot;QQ炫舞&quot;,&quot;murl&quot;:&quot;https://img/a.jpg&quot;}"'; } };
    }
    return { ok: true, status: 200, headers: { get: () => 'image/jpeg' }, async arrayBuffer() { return new Uint8Array(1024).buffer; } };
  };
  assert.deepEqual(await findPhotos(fetchImpl, ['五大道 风景'], '五大道'), []);
});

const multiFetch = (titles) => async (url) => {
  if (url.includes('/images/async')) {
    const html = titles
      .map((t, i) => `m="{&quot;t&quot;:&quot;${t}&quot;,&quot;murl&quot;:&quot;https://img/${i}.jpg&quot;,&quot;turl&quot;:&quot;https://img/${i}.jpg&quot;}"`)
      .join('');
    return { ok: true, status: 200, async text() { return html; } };
  }
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'image/jpeg' },
    async arrayBuffer() { return new Uint8Array(1024 * 16).buffer; },
  };
};

test('已经拍过的图不再拍第二遍', async () => {
  const fetchImpl = multiFetch(['五大道实景摄影', '五大道夜景摄影']);
  const found = await findPhotos(fetchImpl, ['五大道 风景'], '五大道', {
    count: 2,
    exclude: ['https://img/0.jpg'],
  });
  assert.equal(found.length, 1);
  assert.equal(found[0].url, 'https://img/1.jpg');
});

test('候选有好几张时随机挑，不会次次都挑第一张', async () => {
  const fetchImpl = multiFetch(['五大道实景摄影', '五大道夜景摄影', '五大道全景摄影']);
  const first = await findPhotos(fetchImpl, ['五大道 风景'], '五大道', { rng: () => 0 });
  const second = await findPhotos(fetchImpl, ['五大道 风景'], '五大道', { rng: () => 0.9 });
  assert.equal(first[0].url, 'https://img/0.jpg');
  assert.equal(second[0].url, 'https://img/2.jpg');
});

test('要几张就给几张', async () => {
  const fetchImpl = multiFetch(['五大道实景摄影', '五大道夜景摄影', '五大道全景摄影']);
  const found = await findPhotos(fetchImpl, ['五大道 风景'], '五大道', { count: 2, rng: () => 0 });
  assert.equal(found.length, 2);
  assert.deepEqual(found.map((f) => f.url), ['https://img/0.jpg', 'https://img/1.jpg']);
});
