import test from 'node:test';
import assert from 'node:assert/strict';
import { bindView } from './controls.mjs';

const capture = v => typeof v === 'boolean' ? v : !!v?.capture;
class EventTargetMock {
  listeners = new Map();

  addEventListener(type, listener, options) {
    const entries = this.listeners.get(type) ?? [];
    entries.push({ listener, options });
    this.listeners.set(type, entries);
  }

  removeEventListener(type, listener, options) {
    const entries = this.listeners.get(type) ?? [];
    this.listeners.set(type, entries.filter(entry =>
      entry.listener !== listener || capture(entry.options) !== capture(options)));
  }

  dispatch(type, properties = {}) {
    const event = {
      type,
      button: 0,
      clientX: 0,
      clientY: 0,
      deltaY: 0,
      deltaMode: 0,
      shiftKey: false,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      ...properties,
    };
    for (const { listener } of [...(this.listeners.get(type) ?? [])]) {
      listener(event);
    }
    return event;
  }

  listenerCount(type) {
    return (this.listeners.get(type) ?? []).length;
  }
}

function makeHarness({ mode = 'orbit', touchAction = '', priority = '' } = {}) {
  const win = new EventTargetMock();
  const styleValues = new Map();
  const stylePriorities = new Map();
  const style = {
    getPropertyValue(name) { return styleValues.get(name) ?? ''; },
    getPropertyPriority(name) { return stylePriorities.get(name) ?? ''; },
    setProperty(name, value, valuePriority = '') {
      styleValues.set(name, String(value));
      stylePriorities.set(name, valuePriority);
    },
    removeProperty(name) {
      const previous = styleValues.get(name) ?? '';
      styleValues.delete(name);
      stylePriorities.delete(name);
      return previous;
    },
  };
  if (touchAction) style.setProperty('touch-action', touchAction, priority);

  const el = Object.assign(new EventTargetMock(), {
    ownerDocument: { defaultView: win },
    style,
    clientHeight: 240,
  });
  const calls = [];
  const api = {
    mode: () => mode,
    busy: value => calls.push(['busy', value]),
    pick: (x, y) => calls.push(['pick', x, y]),
    orbit: (dx, dy) => calls.push(['orbit', dx, dy]),
    pan: (dx, dy) => calls.push(['pan', dx, dy]),
    zoom: (scale, x, y) => calls.push(['zoom', scale, x, y]),
  };
  return { el, win, style, calls, bind: () => bindView(el, api) };
}

function pointer(target, type, pointerId, x, y, button = 0, extra = {}) {
  return target.dispatch(type, { pointerId, clientX: x, clientY: y, button, ...extra });
}

test('mouse and touch taps pick once when movement stays within click slop', () => {
  const { el, win, calls, bind } = makeHarness();
  bind();

  pointer(el, 'pointerdown', 1, 10, 20);
  pointer(win, 'pointerup', 1, 13, 23);
  pointer(el, 'pointerdown', 2, 30, 40);
  pointer(win, 'pointerup', 2, 30, 40);

  assert.deepEqual(calls, [['pick', 13, 23], ['pick', 30, 40]]);
});

test('mouse drag orbits; secondary-button drag pans and keeps busy state balanced', () => {
  const { el, win, calls, bind } = makeHarness();
  bind();

  pointer(el, 'pointerdown', 1, 0, 0);
  pointer(win, 'pointermove', 1, 8, -3);
  pointer(win, 'pointerup', 1, 8, -3);
  pointer(el, 'pointerdown', 2, 10, 10, 2);
  pointer(win, 'pointermove', 2, 14, 16);
  pointer(win, 'pointerup', 2, 14, 16);

  assert.deepEqual(calls, [
    ['busy', true], ['orbit', 8, -3], ['busy', false],
    ['busy', true], ['pan', 4, 6], ['busy', false],
  ]);
});

test('two touch pointers pan and zoom; lifting one cannot turn the remaining touch into a pick', () => {
  const { el, win, calls, bind } = makeHarness();
  bind();

  pointer(el, 'pointerdown', 11, 0, 0);
  pointer(el, 'pointerdown', 12, 20, 0);
  pointer(win, 'pointermove', 12, 30, 4);
  pointer(win, 'pointerup', 12, 30, 4);
  pointer(win, 'pointermove', 11, 5, 7);
  pointer(win, 'pointerup', 11, 5, 7);

  assert.deepEqual(calls, [
    ['busy', true], ['pan', 5, 2], ['zoom', Math.hypot(30, 4) / 20, 15, 2],
    ['busy', false],
  ]);
});

test('wheel zoom honors delta units, pointer position, and exponent clamp', () => {
  const { el, calls, bind } = makeHarness();
  bind();

  const pixel = el.dispatch('wheel', { deltaY: -100, clientX: 7, clientY: 9 });
  const line = el.dispatch('wheel', { deltaY: 2, deltaMode: 1, clientX: 3, clientY: 4 });
  el.dispatch('wheel', { deltaY: -10000, clientX: 1, clientY: 2 });

  assert.equal(pixel.defaultPrevented, true);
  assert.equal(line.defaultPrevented, true);
  assert.deepEqual(calls, [
    ['zoom', Math.exp(0.2), 7, 9],
    ['zoom', Math.exp(-0.064), 3, 4],
    ['zoom', Math.exp(4), 1, 2],
  ]);
});

test('blur cancels active pointers and clears busy without picking', () => {
  const { el, win, calls, bind } = makeHarness();
  bind();

  pointer(el, 'pointerdown', 1, 0, 0);
  pointer(win, 'pointermove', 1, 6, 0);
  win.dispatch('blur');
  pointer(win, 'pointerup', 1, 6, 0);

  assert.deepEqual(calls, [['busy', true], ['orbit', 6, 0], ['busy', false]]);
});

test('cleanup removes listeners, restores touch-action including priority, and resets busy', () => {
  const { el, win, style, calls, bind } = makeHarness({ touchAction: 'pan-y', priority: 'important' });
  const cleanup = bind();
  assert.equal(style.getPropertyValue('touch-action'), 'none');

  pointer(el, 'pointerdown', 1, 0, 0);
  pointer(el, 'pointerdown', 2, 10, 0);
  cleanup();
  cleanup();

  assert.deepEqual(calls, [['busy', true], ['busy', false]]);
  assert.equal(style.getPropertyValue('touch-action'), 'pan-y');
  assert.equal(style.getPropertyPriority('touch-action'), 'important');
  assert.equal(el.listenerCount('pointerdown'), 0);
  assert.equal(el.listenerCount('wheel'), 0);
  assert.equal(el.listenerCount('contextmenu'), 0);
  for (const type of ['pointermove', 'pointerup', 'pointercancel', 'blur']) {
    assert.equal(win.listenerCount(type), 0);
  }

  pointer(el, 'pointerdown', 3, 0, 0);
  assert.deepEqual(calls, [['busy', true], ['busy', false]]);
});

test('cleanup removes touch-action when it was initially unset', () => {
  const { style, bind } = makeHarness();
  const cleanup = bind();
  assert.equal(style.getPropertyValue('touch-action'), 'none');
  cleanup();
  assert.equal(style.getPropertyValue('touch-action'), '');
});
