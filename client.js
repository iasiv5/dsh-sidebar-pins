/**
 * dsh-sidebar-pins — persist sidebar panel unpin choices across page reloads.
 *
 * v0.2.0: dual-strategy adapter. Two independent seams, one storage key, so a
 * DSH release that breaks either seam keeps the feature alive through the
 * other. Both degrade silently; if both fail the stock in-memory behaviour
 * remains and nothing breaks.
 *
 * Strategy A — public slot face (credited: rzcdz/dsh-sidebar-pins-persist,
 * whose 1.1.0 demonstrated this works on 0.3.0-rc.2):
 *   `inject: ['slots']` + the boot graph brings `@deepseek-ai/dsh-client-ui-sidebar`
 *   in first; on `sidebar` slot registration we call the entry's `inject()`
 *   factory to obtain the official face (`setPinned` + `hooks.entryPins`),
 *   replay the saved ids through `setPinned` (a no-op for panels already in
 *   the saved state), and mirror later changes to storage. Uses only the
 *   slots registry contract.
 *
 * Strategy B — loader seam (this repo's 0.1.0 mechanism, needed when the
 * slots face shape changes):
 *   `dsh.client.immediately: true` makes this script stage-one: it wraps
 *   `window.__ModuleLoader__.load` so the sidebar bundle's registration is
 *   intercepted; when the sidebar's factory materializes, its `require` is
 *   wrapped to serve a shallow COPY of the shared store module — the web
 *   shell inlines `@deepseek-ai/dsh-client-store` as a staticLinked,
 *   Object.freeze()d module, so patching that object is impossible — whose
 *   `createSnapshotStore` recognises the pins store (the only store created
 *   with initial state `{ unpinned: [...] }`) and hydrates it at creation.
 *
 * The strategies converge: both operate on the same store instance, replay is
 * idempotent through the official `setPinned` guard, and both mirror to the
 * same key, so arming both is redundancy rather than conflict.
 *
 * Storage: canonical key `dsh-sidebar-pins:unpinned`; on first hydration a
 * non-empty legacy key (`dsh.sidebar.panel-pins.unpinned.v1`, the rzcdz
 * plugin's) is migrated into the canonical key.
 *
 * Degradation contract: any missing piece (no facade, frozen facade, renamed
 * ids, changed shapes, absent slots face) leaves the page untouched; the
 * plugin becomes inert or falls back to the other strategy.
 */
'use strict';

/* eslint-disable no-undef */

const STORAGE_KEY = 'dsh-sidebar-pins:unpinned';
const LEGACY_KEYS = ['dsh.sidebar.panel-pins.unpinned.v1'];
const TARGET_ID = '@deepseek-ai/dsh-client-ui-sidebar';
const STORE_ID = '@deepseek-ai/dsh-client-store';
const STORE_ID_ALT = STORE_ID + '/client';
const FACADE_MARK = '__dshSidebarPins';
const REGISTRATION_MARK = '__dshSidebarPinsWrapped';
const PLUGIN_ID = '@iasiv5/dsh-sidebar-pins';

/** Tiny support surface: which strategies armed/bound. Read-only for users. */
function makeDebug() {
  const debug = { strategyB: false, applyRan: false, slotsSeen: false, entriesSeen: 0, bound: false, faceOk: false };
  try { window.__dshSidebarPinsDebug = debug; } catch { /* ignore */ }
  return debug;
}

/** Parse one storage value into a string-array list, or null when unusable. */
function parseList(raw) {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((entry) => typeof entry === 'string');
  } catch {
    return null;
  }
}

/**
 * Read the saved unpinned-id list: the canonical key first, then the first
 * non-empty legacy key (migration source). Null when nothing usable.
 */
function readSavedList() {
  try {
    const canonical = parseList(localStorage.getItem(STORAGE_KEY));
    if (canonical !== null) return canonical;
  } catch {
    return null;
  }
  for (const key of LEGACY_KEYS) {
    try {
      const legacy = parseList(localStorage.getItem(key));
      if (legacy !== null && legacy.length > 0) return legacy;
    } catch {
      /* unreadable legacy key — skip */
    }
  }
  return null;
}

/** Best-effort canonical write; storage failures degrade to stock behaviour. */
function writeSavedList(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* private mode / quota — persistence silently off */
  }
}

/** The panel pins store is the only store created with exactly `{ unpinned: array }`. */
function isPanelPinsInitial(initial) {
  return typeof initial === 'object' && initial !== null && !Array.isArray(initial)
    && Object.keys(initial).length === 1
    && Object.prototype.hasOwnProperty.call(initial, 'unpinned')
    && Array.isArray(initial.unpinned);
}

/**
 * Strategy B, store half: hydrate one snapshot store from storage now, then
 * mirror every later `set()` back. The store object returned by
 * createSnapshotStore is a plain per-call object (never frozen — the freeze
 * only covers the shared module exports), so both mutations are safe.
 */
function makePersistingStore(store) {
  try {
    const saved = readSavedList();
    if (saved !== null && saved.length > 0
      && Array.isArray(store.getSnapshot().unpinned)) {
      store.set({ unpinned: saved });
      writeSavedList(saved); // migrate a legacy key into the canonical one
    }
  } catch {
    /* hydration is best-effort */
  }
  try {
    const originalSet = store.set;
    if (typeof originalSet === 'function') {
      store.set = function persistingSet() {
        const result = originalSet.apply(this, arguments);
        try {
          const list = store.getSnapshot().unpinned;
          if (Array.isArray(list)) writeSavedList(list);
        } catch {
          /* persistence is best-effort */
        }
        return result;
      };
    }
  } catch {
    /* an exotic store shape keeps stock behaviour */
  }
  return store;
}

/**
 * Strategy B, module half: the sidebar-private view of the shared (frozen)
 * store module — a shallow copy whose createSnapshotStore filters for the
 * pins store. The original frozen module is never mutated, so consumers
 * outside the sidebar are untouched by construction.
 */
function makePinsAwareStoreView(exports) {
  const originalCreate = exports.createSnapshotStore;
  if (typeof originalCreate !== 'function') return exports;
  const view = { ...exports };
  view.createSnapshotStore = function createSnapshotStore(initial) {
    const store = originalCreate.apply(this, arguments);
    try {
      if (isPanelPinsInitial(initial)) return makePersistingStore(store);
    } catch {
      /* fingerprinting never breaks store creation */
    }
    return store;
  };
  return view;
}

/**
 * Strategy B, registration half: wrap the sidebar bundle factory so its
 * module-table `require` serves the pins-aware view for the store specifier.
 * Every other specifier — and the require surface itself (asset/async
 * properties) — passes through unchanged.
 */
function wrapSidebarFactory(factory) {
  return function patchedFactory(require) {
    let view = null;
    let viewMissing = false;
    const isStoreSpec = (spec) => spec === STORE_ID || spec === STORE_ID_ALT;
    const patchedRequire = (spec) => {
      const exports = require(spec);
      if (isStoreSpec(spec) && view === null && !viewMissing) {
        if (exports !== null && typeof exports === 'object') {
          view = makePinsAwareStoreView(exports);
        } else {
          viewMissing = true;
        }
        return view !== null ? view : exports;
      }
      return isStoreSpec(spec) && view !== null ? view : exports;
    };
    // Carry the require surface (require.asset, require.async, …) forward.
    for (const key of Object.keys(require)) {
      try { patchedRequire[key] = require[key]; } catch { /* non-critical */ }
    }
    return factory(patchedRequire);
  };
}

/** Strategy B, install the registration interceptor. True when armed. */
function installFacadePatch(loader) {
  if (!loader || typeof loader !== 'object') return false;
  if (loader[FACADE_MARK] === true) return true;
  if (typeof loader.load !== 'function') return false;
  const originalLoad = loader.load;
  const patchedLoad = function load(registration) {
    try {
      if (registration && typeof registration === 'object'
        && registration.id === TARGET_ID
        && typeof registration.factory === 'function'
        && registration[REGISTRATION_MARK] !== true) {
        registration[REGISTRATION_MARK] = true;
        registration.factory = wrapSidebarFactory(registration.factory);
      }
    } catch {
      /* forward every registration even when one cannot be wrapped */
    }
    return originalLoad.call(this, registration);
  };
  try {
    loader.load = patchedLoad;
    loader[FACADE_MARK] = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Strategy A, bind one sidebar registration: replay the saved choices into
 * its pin store through the official `setPinned`, then mirror every later
 * change back to the canonical key.
 * @returns the teardown that stops mirroring, or undefined when the entry
 * carries no usable pin face.
 */
function bindSidebarEntry(entry) {
  const face = typeof entry.inject === 'function' ? entry.inject() : undefined;
  const setPinned = face === null || face === undefined ? undefined : face.setPinned;
  const pins = face === null || face === undefined || face.hooks === undefined
    ? undefined
    : face.hooks.entryPins;
  if (typeof setPinned !== 'function' || pins === undefined
    || typeof pins.getSnapshot !== 'function'
    || typeof pins.subscribe !== 'function') return undefined;
  // `pins` is the sidebar's ObservableSnapshot wrapper: getSnapshot() returns
  // the unpinned-id ARRAY directly (panel-pins.ts), not the full state object.
  const mirror = () => {
    try {
      const list = pins.getSnapshot();
      if (Array.isArray(list)) writeSavedList(list);
    } catch {
      /* mirroring is best-effort */
    }
  };
  const saved = readSavedList();
  if (saved !== null) {
    for (const id of saved) {
      try {
        setPinned(id, false); // official guard makes an already-saved id a no-op
      } catch {
        /* a stale id is harmless */
      }
    }
  }
  mirror();
  return pins.subscribe(mirror);
}

/** Strategy A, find the sidebar shell's slot entry (callable inject face). */
function findSidebarEntry(ctx) {
  const entries = ctx.slots.entriesOfSlot('sidebar');
  if (!Array.isArray(entries)) return undefined;
  for (const entry of entries) {
    if (entry !== null && entry !== undefined && typeof entry.inject === 'function') return entry;
  }
  return undefined;
}

/**
 * Strategy A, plugin half. The boot graph's `dsh.client.inject` brings the
 * sidebar package in before this module is imported, so the entry usually
 * exists by the time this apply runs; the subscription covers any order.
 */
function applyStrategyA(ctx, debug) {
  ctx.effect(() => {
    debug.applyRan = true;
    if (!ctx.slots || typeof ctx.slots.entriesOfSlot !== 'function'
      || typeof ctx.slots.subscribe !== 'function') return undefined;
    debug.slotsSeen = true;
    let bound;
    let disposePins;
    const reconcile = () => {
      let entry;
      try { entry = findSidebarEntry(ctx); } catch { entry = undefined; }
      try { debug.entriesSeen = Math.max(debug.entriesSeen, (ctx.slots.entriesOfSlot('sidebar') ?? []).length); } catch { /* ignore */ }
      if (entry === undefined || entry === bound) return;
      if (disposePins !== undefined) {
        try { disposePins(); } catch { /* teardown is best-effort */ }
        disposePins = undefined;
      }
      bound = entry;
      try {
        disposePins = bindSidebarEntry(entry);
        debug.faceOk = disposePins !== undefined;
        debug.bound = true;
      } catch {
        /* a changed face shape leaves strategy B in charge */
      }
    };
    let unsubscribe;
    try {
      unsubscribe = ctx.slots.subscribe('sidebar', reconcile);
    } catch {
      unsubscribe = undefined;
    }
    reconcile();
    return () => {
      try { if (typeof unsubscribe === 'function') unsubscribe(); } catch { /* ignore */ }
      try { if (disposePins !== undefined) disposePins(); } catch { /* ignore */ }
    };
  }, 'sidebar-pins: mirror the panel pin choices (slot face)');
}

(function main() {
  const debug = makeDebug();
  let armedB = false;
  try {
    armedB = installFacadePatch(window && window.__ModuleLoader__);
  } catch {
    armedB = false;
  }
  debug.strategyB = armedB;
  try {
    window.__ModuleLoader__.load({
      id: PLUGIN_ID,
      factory() {
        return {
          inject: ['slots'],
          apply(ctx) {
            try {
              applyStrategyA(ctx, window.__dshSidebarPinsDebug ?? makeDebug());
            } catch {
              /* strategy A failure leaves strategy B in charge */
            }
          },
        };
      },
    });
  } catch {
    /* the facade disappeared between patch attempt and registration */
  }
  if (!armedB) {
    // Strategy B unavailable; strategy A may still bind. One quiet note.
    try { console.info('[dsh-sidebar-pins] loader seam unavailable; slot-face strategy only.'); } catch { /* ignore */ }
  }
})();
