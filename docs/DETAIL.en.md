# Turn colors

Turn colors adds colour bookmarks to the history rail on the left of DSH chat sessions. Right-click a pale tick to colour it and add a short note or tag; marked ticks become longer, thicker coloured lines, and hovering one shows its note so key moments stand out in long sessions.

## Interaction

- Left-click a tick: keep DSH's native behaviour (jump to that turn; unloaded history turns are loaded first).
- Right-click a tick: open the palette and choose yellow, green, blue, purple, red or orange. Right-click again to recolour, or choose Clear to remove the mark (and its note).
- Notes/tags: the palette's input takes a note of up to 200 characters; submit by picking a colour, clicking Save, or pressing Enter. A note without a colour is saved as a yellow mark. The palette closes after submitting.
- Hovering a coloured tick that has a note shows a small "Turn N · note" tooltip beside the rail.
- Press `Esc` or click elsewhere to close the palette; an unsaved note draft is saved automatically on close.

## Implementation notes

- The client registers on the root-level `shell.overlay` slot and renders the palette into `document.body` through `createPortal`, so it is not clipped by the session scroll container.
- Rail detection: scan every `<nav>` on the page and recognise the rail by its structure `nav > scroller > marks > button` (or an `aria-label` containing "Turn navigation"). In the current DSH desktop build the rail `<nav>` sits in its own slot element above the chat column, not inside the parent of `[data-chat-flow]`.
- Pointer mapping: a capture-phase `contextmenu` listener first uses `event.target.closest('button')`; when the event lands on the rail background, it picks the button whose vertical centre is nearest to the pointer. The last number in a button's `aria-label` is the turn number.
- Colouring: the host rail button receives a `data-dtm-mark="<colour>"` attribute, and injected CSS turns its `::before` tick into a 24×3px coloured line.
- Note tooltip: delegated `pointerover` / `pointerout` listeners on marked buttons read the note from the in-memory marks and render a fixed `role="tooltip"` layer with `createPortal` (DSH's own DOM is not modified).
- API: `POST /api/turn-colors/list` and `POST /api/turn-colors/set` are registered on the connection layer's shared Fetch routes, so the host handles authentication (web session or desktop shell IPC bridge).

## Storage

- File: `$DSH_HOME/storages/dsh-turn-colors/marks.json` (default `~/.dsh/storages/dsh-turn-colors/marks.json`).
- Content: per-session map of "turn -> { color, note?, updatedAt }"; `note` is text you wrote yourself — no conversation content is read.
- Delete the file to clear all marks. Advanced: pass `storagePath` in the plugin entry configuration to override the location.

## Notes

- Turns follow DSH's own turn numbers (`turn`); marks are not tied to message content.
- If several windows are open at once, the last save wins.
