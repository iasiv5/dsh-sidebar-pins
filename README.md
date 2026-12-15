# dsh-sidebar-pins

Persist **DSH web sidebar panel unpin choices** across page reloads.

In stock DSH (verified on 0.3.0-rc.2), clicking the pin button on a plugin row
in the sidebar ("unpin from sidebar") only updates an in-memory list — the
official source literally calls it *"In-memory pin choices … held in memory
until plugin reload"*. Refresh the page and every unpinned plugin row comes
back.

This plugin mirrors that list into `localStorage` and replays it when the
sidebar boots, so unpinning survives page reloads. Re-pinning from the
"More" menu survives as well, because the native pin flow is untouched —
this plugin only records and replays what the official UI already does.

## Two independent strategies (v0.2.0)

One storage key, two seams, so a DSH release that breaks either keeps the
feature alive through the other. Both fail silent; if both fail, the stock
behaviour remains and nothing breaks.

- **Slot-face strategy** (idea credited to
  [rzcdz/dsh-sidebar-pins-persist](https://github.com/rzcdz/dsh-sidebar-pins-persist),
  whose 1.1.0 demonstrated it on 0.3.0-rc.2): watches the public `sidebar`
  slot registry, calls the entry's `inject()` face to obtain the official
  `setPinned` + pin list, replays the saved ids and mirrors changes. Replay
  is idempotent through the official guard.
- **Loader-seam strategy**: as a stage-one (`immediately`) script it wraps
  `window.__ModuleLoader__.load` and serves the sidebar a private shallow
  copy of the shared store module, hydrating the pin store at creation.

The strategies converge by construction: both operate on the same store
instance, replay is idempotent, and both mirror to the same key. The
canonical storage key is `dsh-sidebar-pins:unpinned`; on first hydration a
non-empty legacy key from the rzcdz plugin
(`dsh.sidebar.panel-pins.unpinned.v1`) is migrated automatically.

## Compatibility

- Platform: web client (Desktop uses the same client stack; untested there).
- `dsh.engines.dsh: >=0.3.0-rc.1`. Verified on 0.3.0-rc.2 with an
  isolated-host e2e probe (four behavioural criteria; see
  `docs/DETAIL.md`).
- Do not install alongside the rzcdz plugin: both would mirror the same
  state into two different keys — harmless but pointless.
- If DSH ships native persistence, this plugin should be retired: next to
  the native feature it is a no-op.

## Install

```
npm install @iasiv5/dsh-sidebar-pins
```
then install it as a DSH bundle (dsh-m market listing pending; see
`docs/DETAIL.md` for the manual route).

## How it works (short version)

1. **Loader seam (hydrator)**: the stage-one script wraps
   `window.__ModuleLoader__.load` and intercepts the sidebar bundle's
   registration; when its factory materializes, the wrapped `require` serves
   a shallow copy of the shared (staticLinked, `Object.freeze`d)
   `@deepseek-ai/dsh-client-store` module whose `createSnapshotStore`
   recognises the pins store — the only store created with initial state
   `{ unpinned: [...] }` — and hydrates it at creation.
2. **Slot-face strategy (replay + mirror)**: the plugin watches the public
   `sidebar` slot registry; when the shell registers, its `inject()` face
   yields the official `setPinned` and the live pin list, which are replayed
   and mirrored to storage.
3. Either seam alone is sufficient; together they cover a DSH release
   breaking either one.

See `client.js` header comments for the full rationale and the degradation
contract.

## License

MIT
