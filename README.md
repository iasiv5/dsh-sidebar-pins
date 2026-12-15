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

## Install

```
npm install @iasiv5/dsh-sidebar-pins
```
then install it as a DSH bundle (dsh-m market listing pending; see
`docs/DETAIL.md` for the manual route).

## Compatibility

- Platform: web client (Desktop uses the same client stack; untested there).
- `dsh.engines.dsh: >=0.3.0-rc.1`. Verified on 0.3.0-rc.2.
- The plugin rides two internal seams of the DSH client module loader (the
  stage-one `immediately` tier and the `__ModuleLoader__` facade). A DSH
  release that changes either makes this plugin inert — by design it fails
  silent and never breaks the page. If DSH ships native persistence, this
  plugin should be retired (it becomes a no-op next to the native feature).

## How it works (short version)

1. Stage-one script wraps `window.__ModuleLoader__.load` and intercepts the
   sidebar bundle's registration.
2. When the sidebar's factory materializes, its `require` is wrapped: the
   shared (staticLinked, `Object.freeze`d) `@deepseek-ai/dsh-client-store`
   module is served to the sidebar as a shallow copy whose
   `createSnapshotStore` recognises the pins store (the only store created
   with initial state `{ unpinned: [...] }`).
3. That one store hydrates from `localStorage["dsh-sidebar-pins:unpinned"]`
   at creation, and every `set()` is mirrored back.

See `client.js` header comments for the full rationale and the degradation
contract.

## License

MIT
