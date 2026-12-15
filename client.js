/**
 * dsh-sidebar-pins — persist sidebar panel unpin choices across page reloads.
 *
 * Why this exists (DSH 0.3.0-rc.2, verified from installed sources):
 *   The official sidebar keeps "unpinned panel launcher ids" in a plain
 *   in-memory snapshot store (@deepseek-ai/dsh-client-ui-sidebar
 *   src/client/panel-pins.ts, header comment: "In-memory pin choices"); the
 *   contract doc says "held in memory until plugin reload". Clicking the pin
 *   button on a plugin row therefore resets on every page load.
 *
 * How this persists it, without touching the host's code on disk:
 *   1. This package declares `dsh.client.immediately: true`, so its script is
 *      part of the stage-one tier: the web shell prefetches it before the app
 *      imports any other bundle (dsh-app-boot `prefetchImmediateTier` awaits
 *      before the app entry imports the sidebar).
 *   2. At script-eval time we wrap `window.__ModuleLoader__.load` (a plain
 *      queue/live facade object, mutable in 0.3.0-rc.2) so the sidebar
 *      bundle's own registration passes through us.
 *   3. When the sidebar's factory is later materialized by the module table,
 *      we hand it a wrapped `require`. The sidebar requires the shared store
 *      module (`@deepseek-ai/dsh-client-store`), which the web shell inlines
 *      as a staticLinked, Object.freeze()d module — patching that object is
 *      impossible — so instead we return a shallow COPY of it whose
 *      `createSnapshotStore` is our wrapper. Only the sidebar sees the copy;
 *      every other consumer keeps receiving the frozen original untouched.
 *   4. Inside the sidebar, exactly one store is created with an initial state
 *      shaped `{ unpinned: [...] }` (the panel pins; the panels list store is
 *      created with a bare array). Our wrapper hijacks only that store:
 *      hydrated from localStorage at creation, and every `set()` is mirrored
 *      back to localStorage.
 *
 * Degradation contract: any missing piece (no facade, frozen facade, renamed
 * ids, changed shapes) leaves the page untouched and this plugin inert. The
 * stock in-memory behaviour remains available either way, so a failure here
 * can never break the sidebar.
 */
'use strict';

/* eslint-disable no-undef */

const STORAGE_KEY = 'dsh-sidebar-pins:unpinned';
const TARGET_ID = '@deepseek-ai/dsh-client-ui-sidebar';
const STORE_ID = '@deepseek-ai/dsh-client-store';
const STORE_ID_ALT = STORE_ID + '/client';
const FACADE_MARK = '__dshSidebarPins';
const REGISTRATION_MARK = '__dshSidebarPinsWrapped';

/** Read the persisted unpinned-id list; null when absent or unusable. */
function readSavedUnpinned() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (typeof raw !== 'string' || raw === '') return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((entry) => typeof entry === 'string');
  } catch {
    return null;
  }
}

/** Best-effort write; storage failures degrade to stock in-memory behaviour. */
function writeSavedUnpinned(list) {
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
 * Augment one snapshot store: replay saved ids now, mirror every later set().
 * The store object returned by createSnapshotStore is a plain per-call object
 * (never frozen — the freeze only covers the shared module exports), so both
 * mutations are safe.
 */
function makePersistingStore(store) {
  try {
    const saved = readSavedUnpinned();
    if (saved !== null && saved.length > 0
      && Array.isArray(store.getSnapshot().unpinned)) {
      store.set({ unpinned: saved });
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
          if (Array.isArray(list)) writeSavedUnpinned(list);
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
 * Build the sidebar-private view of the shared (frozen) store module: a
 * shallow copy whose createSnapshotStore filters for the pins store. The
 * original frozen module is never mutated, so consumers outside the sidebar
 * are untouched by construction.
 */
function makePinsAwareStoreView(exports) {
  const view = { ...exports };
  const originalCreate = exports.createSnapshotStore;
  if (typeof originalCreate !== 'function') return exports;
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
 * Wrap the sidebar bundle factory so its module-table `require` serves the
 * pins-aware view for the store specifier. Every other specifier — and the
 * require surface itself (asset/async properties) — passes through unchanged.
 */
function wrapSidebarFactory(factory) {
  return function patchedFactory(require) {
    let view = null;
    let viewMissing = false;
    const patchedRequire = (spec) => {
      const exports = require(spec);
      if ((spec === STORE_ID || spec === STORE_ID_ALT) && view === null && !viewMissing) {
        if (exports !== null && typeof exports === 'object') {
          view = makePinsAwareStoreView(exports);
        } else {
          viewMissing = true;
        }
        return view !== null ? view : exports;
      }
      return (spec === STORE_ID || spec === STORE_ID_ALT) && view !== null ? view : exports;
    };
    // Carry the require surface (require.asset, require.async, …) forward.
    for (const key of Object.keys(require)) {
      try { patchedRequire[key] = require[key]; } catch { /* non-critical */ }
    }
    return factory(patchedRequire);
  };
}

/**
 * Install the registration interceptor. Returns true when this call owns the
 * patch (freshly installed or already installed), false when the facade is
 * unusable — in which case the plugin stays inert.
 */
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

(function main() {
  let installed = false;
  try {
    installed = installFacadePatch(window && window.__ModuleLoader__);
  } catch {
    installed = false;
  }
  if (!installed) {
    // Degrade visibly-but-quietly: the stock sidebar behaviour is intact.
    try { console.info('[dsh-sidebar-pins] module-loader facade unavailable; persistence off.'); } catch { /* ignore */ }
  }
  // Register this package as a (no-op) client plugin so the boot graph keeps
  // a row for it and upgrades/HMR follow the standard plugin lifecycle.
  try {
    window.__ModuleLoader__.load({
      id: '@iasiv5/dsh-sidebar-pins',
      factory(require) {
        void require;
        return {
          inject: [],
          apply(ctx) { void ctx; },
        };
      },
    });
  } catch {
    /* the facade disappeared between patch attempt and registration */
  }
})();
