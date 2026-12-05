import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, extractFirstSnippet, fetchFacts } from '../../src/main/travelFacts.js';

/** 维基的假实现：一段摘要。 */
function wikiFetch() {
  return async (url) => {
    if (String(url).includes('rest_v1/page/summary')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ title: '张家界', extract: '石英砂岩峰林。' }),
      };
    }
    throw new Error('没网');
  };
}

/** 必应的假实现：一页搜索结果。 */
const BING_HTML = `
<html><body><ol>
<li class="b_algo"><h2>张家界市_百度百科</h2><p>张家界市，中国湖南省辖地级市，位于湖南省西北部、武陵山脉腹地&#0183;</p></li>
<li class="b_algo"><h2>别的一条</h2><p>短</p></li>
</ol></body></html>`;

function bingFetch() {
  return async (url) => {
    if (String(url).includes('cn.bing.com')) {
      return { ok: true, status: 200, text: async () => BING_HTML };
    }
    throw new Error('没网');
  };
}

test('HTML 实体还原', () => {
  assert.equal(decodeEntities('a&#0183;b&nbsp;c&amp;d'), 'a b c&d');
  assert.equal(decodeEntities('&quot;x&quot;'), '"x"');
});

test('从搜索结果里取出第一条摘要', () => {
  const text = extractFirstSnippet(BING_HTML);
  assert.ok(text.includes('张家界市'));
  assert.ok(text.includes('武陵山脉'));
});

test('维基通的时候用维基', async () => {
  const facts = await fetchFacts(wikiFetch(), { name: '张家界' });
  assert.equal(facts.source, '维基百科');
  assert.equal(facts.extract, '石英砂岩峰林。');
});

test('维基不通就降级到必应搜索', async () => {
  const facts = await fetchFacts(bingFetch(), { name: '张家界' });
  assert.equal(facts.source, '必应搜索');
  assert.ok(facts.extract.includes('张家界市'));
});

test('两个源都不通就没有资料', async () => {
  const facts = await fetchFacts(
    async () => {
      throw new Error('没网');
    },
    { name: '张家界' },
  );
  assert.equal(facts, null);
});
