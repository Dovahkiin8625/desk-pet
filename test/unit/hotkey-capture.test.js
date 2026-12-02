import test from 'node:test';
import assert from 'node:assert/strict';

import { makeHotkeyCapture } from '../../src/main/hotkeyCapture.js';
import { createSystemController } from '../../src/main/system.js';

/** 造一个替身：录到的按键都记下来。 */
function makeController({ recording = true } = {}) {
  const seen = [];
  return {
    seen,
    isRecording: () => recording,
    handleInput: (input) => { seen.push(input); },
  };
}

/** 造一个 before-input-event 的事件替身。 */
function makeEvent() {
  const prevented = { count: 0 };
  return {
    prevented,
    preventDefault() { prevented.count += 1; },
  };
}

const down = (key, extra = {}) => ({ type: 'keyDown', key, control: false, alt: false, shift: false, meta: false, ...extra });
const up = (key, extra = {}) => ({ type: 'keyUp', key, control: false, alt: false, shift: false, meta: false, ...extra });

test('没在录制时：不拦按键，也不记录', () => {
  const controller = makeController({ recording: false });
  const event = makeEvent();
  makeHotkeyCapture(controller)(event, down('k', { alt: true }));
  assert.equal(controller.seen.length, 0);
  assert.equal(event.prevented.count, 0);
});

test('录制时：按键被拦下来，不漏进输入框', () => {
  const controller = makeController();
  const event = makeEvent();
  makeHotkeyCapture(controller)(event, down('k'));
  assert.equal(event.prevented.count, 1);
});

test('Alt+K：修饰键由 input 自带，原样送出去', () => {
  const controller = makeController();
  makeHotkeyCapture(controller)(makeEvent(), down('k', { alt: true }));
  assert.equal(controller.seen.length, 1);
  assert.equal(controller.seen[0].alt, true);
  assert.equal(controller.seen[0].key, 'k');
});

test('Alt+Space：Windows 吃掉 keyDown，只剩 keyUp——修饰键自己记着', () => {
  const controller = makeController();
  const capture = makeHotkeyCapture(controller);
  // Alt 按下去：input 自带 alt 标记。
  capture(makeEvent(), down('Alt', { alt: true }));
  assert.equal(controller.seen.length, 0);
  // 空格：keyDown 被系统吃掉，只剩 keyUp，而且 alt 标记也丢了。
  capture(makeEvent(), up(' ', { alt: false }));
  assert.equal(controller.seen.length, 1);
  assert.equal(controller.seen[0].alt, true);
  assert.equal(controller.seen[0].key, ' ');
});

test('Alt+Space：keyDown 收得到时也一样带上了 Alt', () => {
  const controller = makeController();
  const capture = makeHotkeyCapture(controller);
  capture(makeEvent(), down('Alt', { alt: true }));
  capture(makeEvent(), down(' ', { alt: false }));
  assert.equal(controller.seen.length, 1);
  assert.equal(controller.seen[0].alt, true);
  assert.equal(controller.seen[0].key, ' ');
});

test('松手之后修饰键不残留：下一个裸键不会被算成组合', () => {
  const controller = makeController();
  const capture = makeHotkeyCapture(controller);
  capture(makeEvent(), down('Alt', { alt: true }));
  capture(makeEvent(), up('Alt', { alt: false }));
  capture(makeEvent(), down('k'));
  assert.equal(controller.seen.length, 1);
  assert.equal(controller.seen[0].alt, false);
});

test('同一个键的 keyUp 不重复记录', () => {
  const controller = makeController();
  const capture = makeHotkeyCapture(controller);
  capture(makeEvent(), down('k', { alt: true }));
  capture(makeEvent(), up('k', { alt: true }));
  assert.equal(controller.seen.length, 1);
});

test('char 事件不参与录制', () => {
  const controller = makeController();
  makeHotkeyCapture(controller)(makeEvent(), { type: 'char', key: 'k' });
  assert.equal(controller.seen.length, 0);
});

test('端到端：Alt+Space 录成 Alt+Space，动作挂在宿主握着的那个组合上', () => {
  const settings = {
    hotkey: '',
    panelHotkey: '',
    autoLaunch: false,
    clickThrough: false,
    edgeSnap: true,
    dockEnabled: false,
    dock: null,
  };
  const registered = new Set();
  let toggled = 0;
  const controller = createSystemController({
    getWindow: () => null,
    getDisplays: () => [],
    getSettings: () => settings,
    applySettings: (patch) => Object.assign(settings, patch),
    hotkeyActions: { hotkey: () => { toggled += 1; }, panelHotkey: () => {} },
    onStateChanged: () => {},
    onHotkeyStatus: () => {},
    loginItem: { set: () => {}, get: () => ({ openAtLogin: false }) },
    shortcuts: {
      register: (acc) => { registered.add(acc); return true; },
      unregister: (acc) => { registered.delete(acc); },
      unregisterAll: () => registered.clear(),
      isRegistered: (acc) => registered.has(acc),
    },
    getAppPath: () => '',
  });

  controller.startRecording('hotkey');
  const capture = makeHotkeyCapture(controller);
  // Alt 按下去；空格只来了 keyUp（Windows 把它当系统键处理）。
  capture(makeEvent(), down('Alt', { alt: true }));
  capture(makeEvent(), up(' ', { alt: false }));

  assert.equal(settings.hotkey, 'Alt+Space');
  // 系统键由宿主握着：这里不再注册给 Windows（注册会失败）。
  assert.equal(registered.has('Alt+Space'), false);
  // 宿主把组合转回来时，动作照做。
  controller.triggerSystemAccel('Alt+Space');
  assert.equal(toggled, 1);
});
