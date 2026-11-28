import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyFields,
  bindFields,
  getPath,
  patchFromFields,
  setPath,
} from '../../src/settings/fields.js';

/** 假控件：只带设置页真正用到的那几个属性。 */
function fakeControl(props = {}) {
  return {
    value: '',
    checked: false,
    addEventListener(type, fn) {
      this.listener = fn;
      this.listenerType = type;
    },
    ...props,
  };
}

test('位置：取与写嵌套对象', () => {
  const root = { llm: { temperature: 0.7, persona: { name: 'Miya' } } };
  assert.equal(getPath(root, 'llm.temperature'), 0.7);
  assert.equal(getPath(root, 'llm.persona.name'), 'Miya');
  assert.equal(getPath(root, 'llm.缺字段'), undefined);
  assert.equal(getPath(root, 'llm.persona.name.再深一层'), undefined);

  const out = {};
  setPath(out, 'llm.persona.name', '别的名字');
  assert.deepEqual(out, { llm: { persona: { name: '别的名字' } } });
});

test('收补丁：按表把控件上的值收成一份补丁', () => {
  const box = fakeControl({ checked: true });
  const input = fakeControl({ value: '  hello  ' });
  const select = fakeControl({ value: '800' });
  const patch = patchFromFields([
    { el: box, path: 'chime.enabled', type: 'bool' },
    { el: input, path: 'llm.baseUrl', type: 'text' },
    { el: select, path: 'llm.maxTokens', type: 'number' },
  ]);
  assert.deepEqual(patch, {
    chime: { enabled: true },
    llm: { baseUrl: 'hello', maxTokens: 800 },
  });
});

test('收补丁：没写位置的控件不收，标了 patch:false 的也不收', () => {
  const a = fakeControl({ value: 'x' });
  const b = fakeControl({ value: 'y' });
  const patch = patchFromFields([
    { el: a, type: 'text' },
    { el: b, path: 'llm.model', type: 'text', patch: false },
  ]);
  assert.deepEqual(patch, {});
});

test('收补丁：一个控件管好几个位置时用 readMany', () => {
  const select = fakeControl({ value: 'off' });
  const patch = patchFromFields([
    {
      el: select,
      readMany: () => ({ 'llm.ackEnabled': false, 'llm.ackDelayMs': 300 }),
    },
  ]);
  assert.deepEqual(patch, { llm: { ackEnabled: false, ackDelayMs: 300 } });
});

test('回填：按表把状态写回控件', () => {
  const box = fakeControl();
  const input = fakeControl();
  const select = fakeControl();
  applyFields(
    [
      { el: box, path: 'chime.enabled', type: 'bool' },
      { el: input, path: 'llm.baseUrl', type: 'text' },
      { el: select, path: 'llm.maxTokens', type: 'number', fallback: 800 },
    ],
    { chime: { enabled: true }, llm: { baseUrl: 'http://x', maxTokens: 400 } },
  );
  assert.equal(box.checked, true);
  assert.equal(input.value, 'http://x');
  assert.equal(select.value, '400');
});

test('回填：状态里没有的字段退回默认值', () => {
  const select = fakeControl();
  applyFields([{ el: select, path: 'llm.maxTokens', type: 'number', fallback: 800 }], {});
  assert.equal(select.value, '800');
});

test('回填：自定义写优先于按类型写', () => {
  const input = fakeControl();
  applyFields(
    [
      {
        el: input,
        path: 'llm.voiceId',
        write: (root) => {
          input.value = root.llm.voiceId;
        },
      },
    ],
    { llm: { voiceId: 'my-own-voice' } },
  );
  assert.equal(input.value, 'my-own-voice');
});

test('挂监听：默认 change，各自的事先做，然后一起落盘', () => {
  const box = fakeControl();
  const order = [];
  bindFields(
    [
      {
        el: box,
        path: 'chime.enabled',
        type: 'bool',
        onChange: () => order.push('onChange'),
      },
    ],
    () => order.push('persist'),
  );
  box.listener();
  assert.deepEqual(order, ['onChange', 'persist']);
  assert.equal(box.listenerType, 'change');
});

test('挂监听：persist:false 的控件不落盘', () => {
  const box = fakeControl();
  let persisted = 0;
  bindFields([{ el: box, path: 'x', type: 'bool', persist: false }], () => {
    persisted += 1;
  });
  box.listener();
  assert.equal(persisted, 0);
});
