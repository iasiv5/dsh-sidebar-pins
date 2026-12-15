/**
 * Behavioural tests for dsh-sidebar-pins/client.js.
 *
 * The client script is a classic browser script touching only `window` and
 * `localStorage`, so every test evaluates it through `new Function` with
 * hand-rolled doubles — no DOM, no jsdom (dsh-skins smoke-test precedent).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CLIENT_CODE = readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8');

const TARGET_ID = '@deepseek-ai/dsh-client-ui-sidebar';
const STORE_ID = '@deepseek-ai/dsh-client-store';
const STORAGE_KEY = 'dsh-sidebar-pins:unpinned';
const OUR_ID = '@iasiv5/dsh-sidebar-pins';

/** A minimal snapshot-store double matching the createSnapshotStore surface. */
function makeStoreDouble(initial) {
  return {
    _state: Array.isArray(initial) ? initial : { ...initial },
    getSnapshot() { return this._state; },
    subscribe() { return () => {}; },
    set(partial) { this._state = { ...this._state, ...partial }; },
  };
}

/** The web shell inlines the store module as a staticLinked, frozen module. */
function makeFrozenStoreModule(creationLog = []) {
  const module = Object.freeze(Object.defineProperty({
    createSnapshotStore(initial) {
      creationLog.push(initial);
      return makeStoreDouble(initial);
    },
    defineStore() { return null; },
    shallowEqual() { return false; },
  }, Symbol.toStringTag, { value: 'Module' }));
  return module;
}

/** Queue-mode facade, the shape the page HTML installs before system boot. */
function makeQueueFacade() {
  return {
    mode: 'queue',
    pendingQueue: [],
    load(registration) { this.pendingQueue.push(registration); },
  };
}

/** Live-mode facade, the shape after ClientModuleSystem switched it over. */
function makeLiveFacade() {
  const facade = {
    mode: 'live',
    pendingQueue: [],
    registered: [],
    load(registration) { facade.registered.push(registration); },
  };
  return facade;
}

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    map,
  };
}

/** Evaluate the client script against the given doubles. */
function boot({ facade, storage }) {
  const window = { __ModuleLoader__: facade };
  new Function('window', 'localStorage', CLIENT_CODE)(window, storage ?? makeStorage());
  return window.__ModuleLoader__;
}

function findRegistration(facade, id) {
  return facade.pendingQueue.find((entry) => entry.id === id)
    ?? facade.registered.find((entry) => entry.id === id);
}

/** Materialize a registration the way ClientModuleSystem.materialize would. */
function materialize(registration, storeModule) {
  const moduleRequire = (spec) => {
    if (spec === STORE_ID || spec === `${STORE_ID}/client`) return storeModule;
    throw new Error(`require("${spec}") missed the module table`);
  };
  moduleRequire.asset = (reference) => `asset:${reference}`;
  moduleRequire.async = async (spec) => ({ spec });
  return registration.factory(moduleRequire);
}

/** A stand-in for the sidebar bundle's top level: requires the store module
 * and creates the stores the real sidebar creates (panels list + pins). */
function sidebarLikeFactory(require) {
  const storeModule = require(STORE_ID);
  return {
    storeModule,
    panelsStore: storeModule.createSnapshotStore([]),
    pinsStore: storeModule.createSnapshotStore({ unpinned: [] }),
    foreignStore: storeModule.createSnapshotStore({ unpinned: [], extra: 1 }),
    assetResult: require.asset('icon.svg'),
  };
}

test('queue facade: only the sidebar registration is wrapped', () => {
  const facade = boot({ facade: makeQueueFacade() });
  const chatFactory = () => ({});
  const sidebarFactory = sidebarLikeFactory;
  facade.load({ id: '@deepseek-ai/dsh-client-ui-chat', factory: chatFactory });
  facade.load({ id: TARGET_ID, factory: sidebarFactory });
  assert.equal(facade.pendingQueue.length, 3, 'our row + two registrations');
  const chat = findRegistration(facade, '@deepseek-ai/dsh-client-ui-chat');
  assert.equal(chat.factory, chatFactory, 'other packages untouched');
  const sidebar = findRegistration(facade, TARGET_ID);
  assert.notEqual(sidebar.factory, sidebarFactory, 'sidebar factory wrapped');
  assert.equal(sidebar.__dshSidebarPinsWrapped, true);
  assert.ok(findRegistration(facade, OUR_ID), 'our no-op plugin registered');
});

test('live facade: wrapped registration still reaches the original register', () => {
  const facade = boot({ facade: makeLiveFacade() });
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  assert.equal(facade.registered.length, 2, 'our row + the sidebar row both forwarded');
  const sidebar = findRegistration(facade, TARGET_ID);
  assert.equal(sidebar.__dshSidebarPinsWrapped, true);
});

test('pins store: hydrates saved ids, persists every set; other stores stay raw', () => {
  const creationLog = [];
  const storeModule = makeFrozenStoreModule(creationLog);
  const storage = makeStorage({ [STORAGE_KEY]: '["finance","schedules"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  const sidebar = materialize(findRegistration(facade, TARGET_ID), storeModule);

  assert.equal(Object.isFrozen(storeModule), true, 'original module still frozen');
  assert.notEqual(sidebar.storeModule, storeModule, 'sidebar received the private view');
  assert.notEqual(sidebar.storeModule.createSnapshotStore, storeModule.createSnapshotStore,
    'view wraps createSnapshotStore');
  assert.equal(sidebar.storeModule.defineStore, storeModule.defineStore, 'other members shared');
  assert.equal(sidebar.storeModule.shallowEqual, storeModule.shallowEqual, 'other members shared');
  assert.deepEqual(creationLog, [[], { unpinned: [] }, { unpinned: [], extra: 1 }],
    'original createSnapshotStore served every creation');

  // pins store hydrated from storage
  assert.deepEqual(sidebar.pinsStore.getSnapshot().unpinned, ['finance', 'schedules']);
  // panels list store (bare array initial) untouched by hydration
  assert.deepEqual(sidebar.panelsStore.getSnapshot(), []);
  // foreign-shaped store untouched
  assert.deepEqual(sidebar.foreignStore.getSnapshot(), { unpinned: [], extra: 1 });

  // persistence rides on set()
  sidebar.pinsStore.set({ unpinned: ['finance'] });
  assert.equal(storage.getItem(STORAGE_KEY), '["finance"]');
  // raw stores never write storage
  sidebar.panelsStore.set(['x']);
  sidebar.foreignStore.set({ unpinned: ['x'] });
  assert.equal(storage.getItem(STORAGE_KEY), '["finance"]', 'raw stores leave storage alone');
});

test('foreign consumer on the same facade gets the frozen original, not the view', () => {
  const storeModule = makeFrozenStoreModule();
  const storage = makeStorage({ [STORAGE_KEY]: '["a"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  const chatFactory = (require) => ({ storeModule: require(STORE_ID) });
  facade.load({ id: '@deepseek-ai/dsh-client-ui-chat', factory: chatFactory });
  const chat = materialize(findRegistration(facade, '@deepseek-ai/dsh-client-ui-chat'), storeModule);
  assert.equal(chat.storeModule, storeModule, 'no view for non-sidebar packages');
  const pins = chat.storeModule.createSnapshotStore({ unpinned: [] });
  pins.set({ unpinned: ['b'] });
  assert.equal(storage.getItem(STORAGE_KEY), '["a"]', 'foreign stores never persist');
});

test('hydrate skips unusable storage but persistence keeps working', () => {
  const storeModule = makeFrozenStoreModule();
  const storage = makeStorage({ [STORAGE_KEY]: 'not-json' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  const sidebar = materialize(findRegistration(facade, TARGET_ID), storeModule);
  assert.deepEqual(sidebar.pinsStore.getSnapshot().unpinned, [], 'garbage seed ignored');
  sidebar.pinsStore.set({ unpinned: ['x'] });
  assert.equal(storage.getItem(STORAGE_KEY), '["x"]', 'valid sets still persist');
});

test('storage failures degrade to stock in-memory behaviour', () => {
  const storeModule = makeFrozenStoreModule();
  const throwingStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
  };
  const facade = boot({ facade: makeQueueFacade(), storage: throwingStorage });
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  const sidebar = materialize(findRegistration(facade, TARGET_ID), storeModule);
  sidebar.pinsStore.set({ unpinned: ['x'] });
  assert.deepEqual(sidebar.pinsStore.getSnapshot().unpinned, ['x'], 'store still functional');
});

test('frozen registration object is forwarded unwrapped, without throwing', () => {
  const facade = boot({ facade: makeQueueFacade() });
  const factory = () => ({});
  const registration = Object.freeze({ id: TARGET_ID, factory });
  assert.doesNotThrow(() => facade.load(registration));
  const forwarded = findRegistration(facade, TARGET_ID);
  assert.equal(forwarded.factory, factory, 'unmodifiable registration passes through');
});

test('require surface (asset/async) is forwarded to the wrapped factory', () => {
  const storeModule = makeFrozenStoreModule();
  const facade = boot({ facade: makeQueueFacade() });
  let seen = null;
  const factory = (require) => {
    seen = { asset: require.asset('x'), hasAsync: typeof require.async === 'function' };
    return sidebarLikeFactory(require);
  };
  facade.load({ id: TARGET_ID, factory });
  materialize(findRegistration(facade, TARGET_ID), storeModule);
  assert.deepEqual(seen, { asset: 'asset:x', hasAsync: true });
});

test('install is idempotent: second boot does not re-wrap the facade', () => {
  const facade = makeQueueFacade();
  boot({ facade });
  const firstLoad = facade.load;
  assert.equal(facade.__dshSidebarPins, true);
  boot({ facade });
  assert.equal(facade.load, firstLoad, 'no double wrap');
  assert.ok(facade.pendingQueue.some((entry) => entry.id === OUR_ID), 'our row still (re)registered');
});

test('alt specifier ./client resolves to the same view', () => {
  const storeModule = makeFrozenStoreModule();
  const storage = makeStorage({ [STORAGE_KEY]: '["a"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  const factory = (require) => ({ pins: require(`${STORE_ID}/client`).createSnapshotStore({ unpinned: [] }) });
  facade.load({ id: TARGET_ID, factory });
  const result = materialize(findRegistration(facade, TARGET_ID), storeModule);
  assert.deepEqual(result.pins.getSnapshot().unpinned, ['a'], 'alt specifier still gets the pins view');
});

// ---------------------------------------------------------------------------
// Strategy A — public slot face (rzcdz-style), plus dual-strategy convergence.
// ---------------------------------------------------------------------------

const LEGACY_KEY = 'dsh.sidebar.panel-pins.unpinned.v1';

/** A pins double that records subscribers and notifies on set (real store semantics). */
function makeObservablePins(initial) {
  const store = makeStoreDouble(initial);
  store.listeners = [];
  const baseSet = store.set;
  store.set = function (partial) {
    baseSet.call(this, partial);
    for (const listener of [...store.listeners]) listener();
  };
  store.subscribe = (listener) => { store.listeners.push(listener); return () => {}; };
  return store;
}

/** A client-context double: runs effects immediately, serves a slot registry.
 * `entryPins` is modeled as the sidebar's ObservableSnapshot WRAPPER: its
 * getSnapshot() returns the unpinned-id array directly (panel-pins.ts). */
function makeClientContext({ getEntries, pins }) {
  const entryPins = {
    getSnapshot: () => pins.getSnapshot().unpinned,
    subscribe: pins.subscribe,
  };
  const face = {
    setPinned: (id, pinned) => {
      const current = pins.getSnapshot().unpinned;
      if (pinned !== current.includes(id)) return;
      pins.set({ unpinned: pinned ? current.filter((entry) => entry !== id) : [...current, id] });
    },
    hooks: { entryPins },
  };
  return {
    slots: {
      entriesOfSlot: (slot) => (slot === 'sidebar' ? getEntries() : []),
      subscribe: (slot, listener) => {
        listener(); // a registration change triggers reconcile
        return () => {};
      },
    },
    effect: (fn) => { fn(); return () => {}; },
    _face: face,
  };
}

function applyPlugin(facade, ctx) {
  const registration = findRegistration(facade, OUR_ID);
  assert.ok(registration, 'our plugin registered');
  const exports = registration.factory((spec) => { throw new Error(`unexpected require ${spec}`); });
  assert.equal(typeof exports.apply, 'function');
  exports.apply(ctx);
}

test('strategy A: binds the slot face, replays saved ids, mirrors changes', () => {
  const storage = makeStorage({ [STORAGE_KEY]: '["a","b"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  const pins = makeObservablePins({ unpinned: [] });
  const holder = {};
  const ctx = makeClientContext({ getEntries: () => holder.entries ?? [], pins });
  holder.entries = [{ inject: () => ctx._face }];
  applyPlugin(facade, ctx);

  assert.deepEqual(pins.getSnapshot().unpinned, ['a', 'b'], 'replayed through official setPinned');
  assert.equal(storage.getItem(STORAGE_KEY), '["a","b"]', 'initial mirror written');
  pins.set({ unpinned: ['b'] });
  assert.equal(storage.getItem(STORAGE_KEY), '["b"]', 'later changes mirrored');
  assert.equal(pins.listeners.length, 1, 'subscribed exactly once');
});

test('strategy A: absent or unusable slot face is a silent no-op', () => {
  const facade = boot({ facade: makeQueueFacade() });
  const pins = makeObservablePins({ unpinned: [] });
  for (const entries of [[], [{ inject: 'not-a-function' }], [{ inject: () => undefined }]]) {
    const ctx = makeClientContext({ getEntries: () => entries, pins });
    assert.doesNotThrow(() => applyPlugin(facade, ctx));
  }
  assert.equal(pins.listeners.length, 0, 'nothing bound');
});

test('legacy key migrates into the canonical key on hydration', () => {
  const storeModule = makeFrozenStoreModule();
  const storage = makeStorage({ [LEGACY_KEY]: '["old-1","old-2"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  const sidebar = materialize(findRegistration(facade, TARGET_ID), storeModule);
  assert.deepEqual(sidebar.pinsStore.getSnapshot().unpinned, ['old-1', 'old-2'], 'hydrated from legacy key');
  assert.equal(storage.getItem(STORAGE_KEY), '["old-1","old-2"]', 'canonical key written by hydration');
});

test('dual strategy: A replay after B hydration is an idempotent no-op', () => {
  const storeModule = makeFrozenStoreModule();
  const storage = makeStorage({ [STORAGE_KEY]: '["schedules"]' });
  const facade = boot({ facade: makeQueueFacade(), storage });

  // Strategy B: materialize the sidebar bundle — pins store hydrated from storage.
  facade.load({ id: TARGET_ID, factory: sidebarLikeFactory });
  const sidebar = materialize(findRegistration(facade, TARGET_ID), storeModule);
  assert.deepEqual(sidebar.pinsStore.getSnapshot().unpinned, ['schedules']);

  // Strategy A: a slot face over the SAME (hijacked) store instance, like the
  // real sidebar's injectProps closure. Replay must not fight the hydration.
  const pins = sidebar.pinsStore;
  const entryPins = { getSnapshot: () => pins.getSnapshot().unpinned, subscribe: pins.subscribe };
  const face = {
    setPinned: (id, pinned) => {
      const current = pins.getSnapshot().unpinned;
      if (pinned !== current.includes(id)) return;
      pins.set({ unpinned: pinned ? current.filter((entry) => entry !== id) : [...current, id] });
    },
    hooks: { entryPins },
  };
  const ctx = makeClientContext({ entries: [{ inject: () => face }], pins });
  applyPlugin(facade, ctx);

  assert.deepEqual(pins.getSnapshot().unpinned, ['schedules'], 'no duplicate or lost ids');
  assert.equal(storage.getItem(STORAGE_KEY), '["schedules"]');

  // One user unpin through the face keeps storage converged.
  face.setPinned('schedules', true);
  assert.deepEqual(pins.getSnapshot().unpinned, [], 're-pin flows through the official guard');
  assert.equal(storage.getItem(STORAGE_KEY), '[]');
});
