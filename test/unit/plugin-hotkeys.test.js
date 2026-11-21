// test/unit/plugin-hotkeys.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHotkeyManager } from '../../src/main/plugins/hotkeys.js';

/** 假的 globalShortcut：记下注册了什么。 */
function fakeElectron() {
  const registered = new Map();
  return {
    registered,
    register(accel, cb) {
      if (registered.has(accel)) return false;
      registered.set(accel, cb);
      return true;
    },
    unregister(accel) {
      return registered.delete(accel);
    },
  };
}

test('注册一组键：都注册上了', () => {
  const electron = fakeElectron();
  const hotkeys = createHotkeyManager({ electron });
  const result = hotkeys.register('clipboard', [
    { accel: 'Control+Shift+V', onTrigger: () => {} },
    { accel: 'Control+Shift+B', onTrigger: () => {} },
  ]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.failed, []);
  assert.equal(electron.registered.size, 2);
  assert.deepEqual(hotkeys.current('clipboard'), ['Control+Shift+V', 'Control+Shift+B']);
});

test('空 accel 跳过，不算失败', () => {
  const hotkeys = createHotkeyManager({ electron: fakeElectron() });
  const result = hotkeys.register('x', [{ accel: '  ', onTrigger: () => {} }]);
  assert.equal(result.ok, true);
  assert.deepEqual(hotkeys.current('x'), []);
});

test('同一个键注册两次会失败（Electron 的键是全局的）', () => {
  const hotkeys = createHotkeyManager({ electron: fakeElectron() });
  hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  const result = hotkeys.register('b', [{ accel: 'Control+K', onTrigger: () => {} }]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.failed, ['Control+K']);
});

test('重新注册：先把旧的撤掉（否则同一个键注册不上）', () => {
  const electron = fakeElectron();
  const hotkeys = createHotkeyManager({ electron });
  hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  const result = hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  assert.equal(result.ok, true);
  assert.equal(electron.registered.size, 1);
});

test('插件被关掉：它的键跟着注销', () => {
  const electron = fakeElectron();
  const hotkeys = createHotkeyManager({ electron });
  hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  hotkeys.register('b', [{ accel: 'Control+J', onTrigger: () => {} }]);
  hotkeys.clear('a');
  assert.equal(electron.registered.has('Control+K'), false);
  // 别的插件的键不该被动到
  assert.equal(electron.registered.has('Control+J'), true);
  assert.deepEqual(hotkeys.current('a'), []);
});

test('键归谁：ownerOf', () => {
  const hotkeys = createHotkeyManager({ electron: fakeElectron() });
  hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  assert.equal(hotkeys.ownerOf('Control+K'), 'a');
  assert.equal(hotkeys.ownerOf('Control+Nope'), null);
});

test('clearAll：全部注销', () => {
  const electron = fakeElectron();
  const hotkeys = createHotkeyManager({ electron });
  hotkeys.register('a', [{ accel: 'Control+K', onTrigger: () => {} }]);
  hotkeys.register('b', [{ accel: 'Control+J', onTrigger: () => {} }]);
  hotkeys.clearAll();
  assert.equal(electron.registered.size, 0);
});
