# Turn colors

Turn colors adds colour bookmarks to the history rail on the left of DSH chat sessions. Right-click a pale tick to colour it; marked ticks become longer, thicker coloured lines so key moments stand out in long sessions.

## Interaction

- Left-click a tick: keep DSH's native behaviour (jump to that turn; unloaded history turns are loaded first).
- Right-click a tick: open the palette and choose yellow, green, blue, purple, red or orange. Right-click again to recolour, or choose Clear to remove the mark.
- Press `Esc` or click elsewhere to close the palette.

## Implementation notes

- The client registers on the root-level `shell.overlay` slot and renders the palette into `document.body` through `createPortal`, so it is not clipped by the session scroll container.
- Rail detection: scan every `<nav>` on the page and recognise the rail by its structure `nav > scroller > marks > button` (or an `aria-label` containing "Turn navigation"). In the current DSH desktop build the rail `<nav>` sits in its own slot element above the chat column, not inside the parent of `[data-chat-flow]`.
- Pointer mapping: a capture-phase `contextmenu` listener first uses `event.target.closest('button')`; when the event lands on the rail background, it picks the button whose vertical centre is nearest to the pointer. The last number in a button's `aria-label` is the turn number.
- Colouring: the host rail button receives a `data-dtm-mark="<colour>"` attribute, and injected CSS turns its `::before` tick into a 24×3px coloured line.
- API: `POST /api/turn-colors/list` and `POST /api/turn-colors/set` are registered on the connection layer's shared Fetch routes, so the host handles authentication (web session or desktop shell IPC bridge).

## Storage

- File: `$DSH_HOME/storages/dsh-turn-colors/marks.json` (default `~/.dsh/storages/dsh-turn-colors/marks.json`).
- Content: per-session map of "turn -> colour"; no conversation text is stored.
- Delete the file to clear all marks. Advanced: pass `storagePath` in the plugin entry configuration to override the location.

## Notes

- Turns follow DSH's own turn numbers (`turn`); marks are not tied to message content.
- If several windows are open at once, the last save wins.
