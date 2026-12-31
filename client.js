/**
 * dsh-turn-colors — browser half.
 *
 * Mounts in the host-reserved root `shell.overlay` slot and decorates the turn
 * rail that DSH renders beside the chat transcript:
 *   - right-click on a rail mark opens a small colour palette with a note/tag field;
 *   - the chosen colour is persisted per session by the host half and painted
 *     onto the rail mark through a `data-dtm-mark` attribute + injected CSS;
 *   - a mark's note is shown in a tooltip when hovering the coloured mark;
 *   - left-click keeps DSH's native behaviour untouched.
 *
 * Nothing in DSH's source is patched: the rail stays the original DOM, and all
 * DOM work is scoped to the rail <nav> of the chat frame. The rail is located
 * structurally (class names are build-hashed), and right-click resolves the
 * nearest mark button from the pointer position, so it works whether the event
 * lands on a mark or on the rail background.
 */
window.__ModuleLoader__.load({
  id: 'dsh-turn-colors',
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
    const React = require('react');
    const { createPortal } = require('react-dom');
    const h = React.createElement;
    const {
      useCallback,
      useEffect,
      useRef,
      useState,
      useSyncExternalStore,
    } = React;

    const NS = 'turn-colors';
    const SLOT = 'shell.overlay';
    const API_BASE = '/api/turn-colors/';
    /** Same fallback origin DSH's own connection client uses under file:// shells. */
    const INTERNAL_ORIGIN = 'http://dsh.internal';
    const EMPTY_MARKS = Object.freeze({});
    const COLORS = [
      { id: 'yellow', value: '#f2b600', label: 'color.yellow' },
      { id: 'green', value: '#2bb673', label: 'color.green' },
      { id: 'blue', value: '#3b82f6', label: 'color.blue' },
      { id: 'purple', value: '#a855f7', label: 'color.purple' },
      { id: 'red', value: '#ef4444', label: 'color.red' },
      { id: 'orange', value: '#fb923c', label: 'color.orange' },
    ];
    const COLOR_IDS = new Set(COLORS.map((color) => color.id));

    const PALETTE_WIDTH = 248;
    const PALETTE_HEIGHT = 180;
    const TOOLTIP_WIDTH = 240;
    const MAX_NOTE_LENGTH = 200;
    const VIEWPORT_MARGIN = 8;

    const DICT_ZH = {
      'color.yellow': '黄色',
      'color.green': '绿色',
      'color.blue': '蓝色',
      'color.purple': '紫色',
      'color.red': '红色',
      'color.orange': '橙色',
      'palette.title': '第 {turn} 轮',
      'palette.hint': '左键跳转 · 右键标记',
      'note.placeholder': '写一句备注或标签…',
      'note.label': '备注或标签',
      'note.title': '第 {turn} 轮 · 备注',
      'action.clear': '清除',
      'action.save': '保存',
      'error.prefix': '标记服务异常：{message}',
    };
    const DICT_EN = {
      'color.yellow': 'Yellow',
      'color.green': 'Green',
      'color.blue': 'Blue',
      'color.purple': 'Purple',
      'color.red': 'Red',
      'color.orange': 'Orange',
      'palette.title': 'Turn {turn}',
      'palette.hint': 'Left-click to jump · Right-click to mark',
      'note.placeholder': 'Add a note or tag…',
      'note.label': 'Note or tag',
      'note.title': 'Turn {turn} · note',
      'action.clear': 'Clear',
      'action.save': 'Save',
      'error.prefix': 'Turn colors error: {message}',
    };

    const STYLE_TEXT = [
      'button[data-dtm-mark]::before{width:24px!important;height:3px!important;opacity:1!important;border-radius:2px!important;transform:translateY(-50%) scaleX(1)!important}',
      'button[data-dtm-mark="yellow"]::before{background-color:#f2b600!important}',
      'button[data-dtm-mark="green"]::before{background-color:#2bb673!important}',
      'button[data-dtm-mark="blue"]::before{background-color:#3b82f6!important}',
      'button[data-dtm-mark="purple"]::before{background-color:#a855f7!important}',
      'button[data-dtm-mark="red"]::before{background-color:#ef4444!important}',
      'button[data-dtm-mark="orange"]::before{background-color:#fb923c!important}',
      'nav[data-dtm-open] [role="tooltip"]{display:none!important}',
      '.dtm-palette{position:fixed;z-index:10000;pointer-events:auto;box-sizing:border-box;width:248px;display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:12px;background:var(--dsw-alias-bg-layer-1,#ffffff);border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));box-shadow:var(--dsw-elevation-panel,0 10px 30px rgba(0,0,0,.18));color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;line-height:1.35;outline:none}',
      '.dtm-title{font-weight:600;white-space:nowrap}',
      '.dtm-swatches{display:flex;flex-wrap:wrap;gap:8px}',
      '.dtm-swatch{width:26px;height:26px;border-radius:50%;border:2px solid transparent;padding:0;cursor:pointer;box-sizing:border-box;outline-offset:2px}',
      '.dtm-swatch[aria-pressed="true"]{border-color:var(--dsw-alias-bg-layer-1,#ffffff);box-shadow:0 0 0 2px var(--dsw-alias-label-primary,#1f2328)}',
      '.dtm-swatch:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#3b82f6)}',
      '.dtm-swatch:disabled{opacity:.55;cursor:default}',
      '.dtm-note{box-sizing:border-box;width:100%;height:30px;padding:0 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.15));background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;line-height:1.3;outline:none}',
      '.dtm-note::placeholder{color:var(--dsw-alias-label-tertiary,#8b949e)}',
      '.dtm-note:focus{border-color:var(--dsw-focus-ring-color,#3b82f6)}',
      '.dtm-note:disabled{opacity:.55}',
      '.dtm-footer{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.dtm-actions{display:flex;align-items:center;gap:6px}',
      '.dtm-clear,.dtm-save{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.15));background:transparent;color:var(--dsw-alias-label-secondary,#57606a);border-radius:8px;padding:3px 10px;font-size:12px;cursor:pointer;white-space:nowrap}',
      '.dtm-save{border-color:var(--dsw-alias-state-business-primary,#3b82f6);color:var(--dsw-alias-state-business-primary,#3b82f6)}',
      '.dtm-clear:hover:not(:disabled){color:var(--dsw-alias-label-primary,#1f2328)}',
      '.dtm-save:hover:not(:disabled){background:var(--dsw-alias-state-business-primary,#3b82f6);color:#ffffff}',
      '.dtm-clear:disabled,.dtm-save:disabled{opacity:.5;cursor:default}',
      '.dtm-hint{color:var(--dsw-alias-label-tertiary,#8b949e);font-size:11px;white-space:nowrap}',
      '.dtm-error{color:var(--dsw-alias-state-error-primary,#d1242f);font-size:11px;max-width:208px;overflow-wrap:anywhere}',
      '.dtm-tooltip{position:fixed;z-index:9999;pointer-events:none;box-sizing:border-box;max-width:240px;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1,#ffffff);border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));box-shadow:var(--dsw-elevation-panel,0 8px 24px rgba(0,0,0,.16));color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;line-height:1.4}',
      '.dtm-tooltip-title{font-weight:600;font-size:11px;color:var(--dsw-alias-label-tertiary,#8b949e);margin-bottom:2px;white-space:nowrap}',
      '.dtm-tooltip-note{white-space:pre-wrap;overflow-wrap:anywhere}',
    ].join('\n');

    function fallbackT(key, params) {
      let text = DICT_ZH[key] !== undefined ? DICT_ZH[key] : key;
      if (params && typeof params === 'object') {
        text = text.replace(/\{(\w+)\}/g, (match, name) => (params[name] !== undefined ? String(params[name]) : match));
      }
      return text;
    }

    /** The turn number a rail button belongs to, read from DSH's aria-label. */
    function parseTurn(button) {
      const label = button.getAttribute('aria-label');
      if (typeof label !== 'string') return null;
      const matches = label.match(/\d+/g);
      if (!matches || matches.length === 0) return null;
      const turn = Number(matches[matches.length - 1]);
      return Number.isSafeInteger(turn) && turn >= 0 ? turn : null;
    }

    /**
     * Locate the turn rails currently in the DOM. The running chat frame looks
     * like this (class names are build-hashed, so we key on structure instead):
     *
     *   div.frame
     *     ├─ div.slot > nav[aria-label] > div.scroller > div.marks > button[data-index][aria-label]
     *     └─ div.scroll > div.column[data-chat-flow] ...
     *
     * The rail <nav> is not a sibling of the chat column; it sits in its own
     * slot element above it, so the rail is found by scanning all <nav> nodes
     * and matching the rail structure. DSH re-renders the buttons as turns
     * change, and the overlay re-paints on DOM mutations.
     */
    function isRailNav(nav) {
      if (!(nav instanceof Element) || nav.tagName !== 'NAV') return false;
      const scroller = nav.firstElementChild;
      const marks = scroller ? scroller.firstElementChild : null;
      if (!marks) return false;
      if (marks.querySelector('button[data-index]')) return true;
      const label = nav.getAttribute('aria-label') || '';
      return /轮次导航|轮次導航|turn\s*navigation|turn\s*nav/i.test(label);
    }

    function findRails() {
      const rails = [];
      for (const nav of document.querySelectorAll('nav')) {
        if (!isRailNav(nav)) continue;
        const scroller = nav.firstElementChild;
        const marks = scroller.firstElementChild;
        const frame = nav.parentElement ? nav.parentElement.parentElement : null;
        const flow = frame ? frame.querySelector('[data-chat-flow]') : null;
        rails.push({ nav, scroller, marks, flow, frame });
      }
      return rails;
    }

    function adopt(value) {
      const marks = {};
      if (value && typeof value === 'object') {
        for (const [key, raw] of Object.entries(value)) {
          const turn = Number(key);
          if (!Number.isSafeInteger(turn) || turn < 0) continue;
          // Tolerate the 1.0 shape (`{ turn: color }`) as well as `{ color, note }`.
          const color = typeof raw === 'string' ? raw : raw && typeof raw === 'object' ? raw.color : null;
          const note = raw && typeof raw === 'object' && typeof raw.note === 'string' ? raw.note : '';
          if (!COLOR_IDS.has(color)) continue;
          marks[turn] = { color, note };
        }
      }
      return marks;
    }

    function messageOf(error) {
      return String(error && error.message ? error.message : error);
    }

    /** Absolute URL so the call also works when the shell serves the UI from file://. */
    function apiUrl(action) {
      const location = globalThis.location;
      const origin = location && location.origin && location.origin !== 'null' ? location.origin : INTERNAL_ORIGIN;
      return new URL(API_BASE + action, origin).href;
    }

    function createMarksStore() {
      const listeners = new Set();
      const cache = new Map(); // sessionId -> marks
      let currentSession = null;
      let snapshot = { sessionId: null, marks: EMPTY_MARKS, status: 'idle', error: null };
      let loadSeq = 0;
      let writeEpoch = 0;
      let writeChain = Promise.resolve();

      function emit(next) {
        snapshot = next;
        for (const listener of [...listeners]) {
          try {
            listener();
          } catch {
            // a broken listener must not break the others
          }
        }
      }

      async function request(action, payload) {
        let response;
        try {
          response = await fetch(apiUrl(action), {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          });
        } catch (error) {
          throw new Error(messageOf(error));
        }
        let body = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        if (!response.ok || !body || body.ok !== true) {
          const reason = body && typeof body.error === 'string' ? body.error : 'HTTP ' + response.status;
          throw new Error(reason);
        }
        return body.value;
      }

      function load(sessionId, token) {
        const epoch = writeEpoch;
        request('list', { sessionId }).then((value) => {
          if (token !== loadSeq || currentSession !== sessionId) return;
          const marks = adopt(value);
          cache.set(sessionId, marks);
          if (epoch !== writeEpoch) return; // a newer write response already owns the state
          emit({ sessionId, marks, status: 'ready', error: null });
        }).catch((error) => {
          if (token !== loadSeq || currentSession !== sessionId) return;
          if (epoch !== writeEpoch) return;
          emit({ sessionId, marks: EMPTY_MARKS, status: 'error', error: messageOf(error) });
        });
      }

      return {
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        getSnapshot() {
          return snapshot;
        },
        select(sessionId) {
          const id = typeof sessionId === 'string' && sessionId !== '' ? sessionId : null;
          if (id === currentSession && (snapshot.status === 'ready' || snapshot.status === 'loading')) return;
          currentSession = id;
          const token = ++loadSeq;
          if (id === null) {
            emit({ sessionId: null, marks: EMPTY_MARKS, status: 'idle', error: null });
            return;
          }
          const cached = cache.get(id);
          emit({ sessionId: id, marks: cached || EMPTY_MARKS, status: cached ? 'ready' : 'loading', error: null });
          load(id, token);
        },
        set(sessionId, turn, color, note) {
          const run = () => new Promise((resolve) => {
            if (currentSession !== sessionId) {
              resolve({ ok: false, error: 'session changed' });
              return;
            }
            const payload = color === null ? { sessionId, turn, color: null } : { sessionId, turn, color, note };
            request('set', payload).then((value) => {
              const marks = adopt(value);
              cache.set(sessionId, marks);
              writeEpoch++;
              if (currentSession === sessionId) emit({ sessionId, marks, status: 'ready', error: null });
              resolve({ ok: true });
            }).catch((error) => {
              resolve({ ok: false, error: messageOf(error) });
            });
          });
          writeChain = writeChain.then(run, run);
          return writeChain;
        },
      };
    }

    function createOverlay(marksStore) {
      return function TurnMarksOverlay(props) {
        const { useSessions } = props;
        const t = typeof props.t === 'function' ? props.t : fallbackT;
        // This DSH version has no `state.current`: the main session is the one
        // retained by the main view (same derivation layout's DocumentTitle uses).
        const currentSession = useSessions((state) => {
          const byId = state && state.byId;
          if (!byId || typeof byId !== 'object') return null;
          for (const session of Object.values(byId)) {
            if (session && typeof session.id === 'string' && session.id !== '' && (session.retainedBy && session.retainedBy.mainView > 0)) {
              return session.id;
            }
          }
          return null;
        });
        const state = useSyncExternalStore(marksStore.subscribe, marksStore.getSnapshot, marksStore.getSnapshot);
        const marks = state.sessionId === currentSession ? state.marks : EMPTY_MARKS;

        const [menu, setMenu] = useState(null); // { sessionId, turn, left, top, anchor, error }
        const [busy, setBusy] = useState(false);
        const [noteDraft, setNoteDraft] = useState('');
        const [hover, setHover] = useState(null); // { sessionId, turn, left, top }
        const menuRef = useRef(null);
        const busyRef = useRef(false);
        const paletteRef = useRef(null);
        const hoverAnchorRef = useRef(null);
        const noteDraftRef = useRef('');
        menuRef.current = menu;
        noteDraftRef.current = noteDraft;

        // Switch sessions: load marks and close any open palette.
        useEffect(() => {
          marksStore.select(currentSession);
          setMenu(null);
        }, [currentSession]);

        // Keep the rail painted: watch the DOM for rail rebuilds / new turns.
        useEffect(() => {
          let raf = 0;

          function paint() {
            raf = 0;
            const snap = marksStore.getSnapshot();
            const paintMarks = snap.sessionId ? snap.marks : EMPTY_MARKS;
            for (const rail of findRails()) {
              const buttons = rail.marks.querySelectorAll('button');
              for (const button of buttons) {
                const turn = parseTurn(button);
                const record = turn !== null ? paintMarks[turn] : null;
                const color = record && COLOR_IDS.has(record.color) ? record.color : null;
                if (color) {
                  if (button.getAttribute('data-dtm-mark') !== color) button.setAttribute('data-dtm-mark', color);
                  if (button.getAttribute('data-dtm-turn') !== String(turn)) button.setAttribute('data-dtm-turn', String(turn));
                } else if (button.hasAttribute('data-dtm-mark')) {
                  button.removeAttribute('data-dtm-mark');
                  button.removeAttribute('data-dtm-turn');
                }
              }
            }
            const anchor = hoverAnchorRef.current;
            if (anchor && !anchor.isConnected) {
              hoverAnchorRef.current = null;
              setHover(null);
            }
          }

          function schedule() {
            if (raf) return;
            raf = requestAnimationFrame(paint);
          }

          const observer = new MutationObserver((mutations) => {
            const rails = findRails();
            if (rails.length === 0) {
              schedule();
              return;
            }
            for (const mutation of mutations) {
              const target = mutation.target;
              for (const rail of rails) {
                if (target instanceof Node && rail.nav.contains(target)) {
                  schedule();
                  return;
                }
              }
              for (const node of mutation.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.tagName === 'NAV' || node.querySelector('nav')) {
                  schedule();
                  return;
                }
              }
              for (const node of mutation.removedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.tagName === 'NAV' || node.querySelector('nav')) {
                  schedule();
                  return;
                }
              }
            }
          });
          observer.observe(document.body, { childList: true, subtree: true });
          const unsubscribe = marksStore.subscribe(schedule);
          schedule();

          return () => {
            unsubscribe();
            observer.disconnect();
            if (raf) cancelAnimationFrame(raf);
          };
        }, []);

        // Right-click anywhere on the rail opens the palette for the nearest mark.
        useEffect(() => {
          function onContextMenu(event) {
            const target = event.target instanceof Element ? event.target : null;
            if (!target) return;
            const rail = findRails().find((candidate) => candidate.nav === target || candidate.nav.contains(target));
            if (!rail) return;

            const buttons = Array.from(rail.marks.querySelectorAll('button[data-index]'));
            if (buttons.length === 0) return;

            // Right-click lands on a mark button in practice. If it lands on the
            // rail background instead, pick the mark nearest to the pointer.
            let button = target.closest('button');
            if (!button || !rail.marks.contains(button)) {
              button = null;
              let best = Infinity;
              for (const candidate of buttons) {
                const rect = candidate.getBoundingClientRect();
                const distance = Math.abs(rect.top + rect.height / 2 - event.clientY);
                if (distance < best) {
                  best = distance;
                  button = candidate;
                }
              }
            }
            if (!button) return;
            const turn = parseTurn(button);
            if (turn === null) return;

            const snapshot = marksStore.getSnapshot();
            const sessionId = snapshot.sessionId;
            if (!sessionId) return;

            event.preventDefault();
            event.stopPropagation();

            const rect = button.getBoundingClientRect();
            let left = Math.round(rect.left - PALETTE_WIDTH - 12);
            if (left < VIEWPORT_MARGIN) left = Math.round(rect.right + 12);
            left = Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - PALETTE_WIDTH - VIEWPORT_MARGIN));
            let top = Math.round(rect.top + rect.height / 2 - PALETTE_HEIGHT / 2);
            top = Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - PALETTE_HEIGHT - VIEWPORT_MARGIN));

            busyRef.current = false;
            setBusy(false);
            const paintMarks = snapshot.marks;
            const existing = paintMarks[turn];
            setNoteDraft(existing && typeof existing.note === 'string' ? existing.note : '');
            hoverAnchorRef.current = null;
            setHover(null);
            setMenu({ sessionId, turn, left, top, anchor: button, error: null });
          }
          document.addEventListener('contextmenu', onContextMenu, true);
          return () => document.removeEventListener('contextmenu', onContextMenu, true);
        }, []);

        // Hovering a coloured mark that carries a note shows the note in a tooltip.
        useEffect(() => {
          function noteAt(button) {
            if (!(button instanceof Element) || !button.hasAttribute('data-dtm-mark')) return null;
            const turn = Number(button.getAttribute('data-dtm-turn'));
            if (!Number.isSafeInteger(turn) || turn < 0) return null;
            const snap = marksStore.getSnapshot();
            const record = snap.sessionId ? snap.marks[turn] : null;
            if (!record || typeof record.note !== 'string' || record.note.trim() === '') return null;
            return turn;
          }
          function onPointerOver(event) {
            const target = event.target instanceof Element ? event.target : null;
            if (!target) return;
            const button = target.closest('button');
            if (!button || button === hoverAnchorRef.current) return;
            const turn = noteAt(button);
            if (turn === null) return;
            const rail = findRails().find((candidate) => candidate.marks.contains(button));
            if (!rail) return;
            const snap = marksStore.getSnapshot();
            if (!snap.sessionId) return;
            const rect = button.getBoundingClientRect();
            // Anchor the tooltip to the mark itself: on the left side its right
            // edge sits 10px left of the mark; when flipped it starts 10px right.
            const placeLeft = rect.left - 10 - TOOLTIP_WIDTH >= VIEWPORT_MARGIN;
            const x = Math.round(placeLeft ? rect.left - 10 : rect.right + 10);
            const y = Math.round(rect.top + rect.height / 2);
            hoverAnchorRef.current = button;
            setHover({ sessionId: snap.sessionId, turn, x, y, side: placeLeft ? 'left' : 'right' });
          }
          function onPointerOut(event) {
            const anchor = hoverAnchorRef.current;
            if (!anchor) return;
            if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
            hoverAnchorRef.current = null;
            setHover(null);
          }
          document.addEventListener('pointerover', onPointerOver, true);
          document.addEventListener('pointerout', onPointerOut, true);
          return () => {
            document.removeEventListener('pointerover', onPointerOver, true);
            document.removeEventListener('pointerout', onPointerOut, true);
          };
        }, []);

        // While the palette is open: hide the native preview tooltip, focus the palette.
        useEffect(() => {
          if (!menu) return undefined;
          const rail = findRails().find((candidate) => candidate.nav.contains(menu.anchor));
          if (!rail) return undefined;
          rail.nav.setAttribute('data-dtm-open', '');
          const palette = paletteRef.current;
          if (palette) palette.focus({ preventScroll: true });
          return () => {
            rail.nav.removeAttribute('data-dtm-open');
          };
        }, [menu && menu.anchor]);

        // Close on outside pointerdown / Escape.
        useEffect(() => {
          if (!menu) return undefined;
          const onPointerDown = (event) => {
            const palette = paletteRef.current;
            if (palette && event.target instanceof Node && palette.contains(event.target)) return;
            saveDraftIfNeeded();
            setMenu(null);
          };
          const onKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            const palette = paletteRef.current;
            if (palette && event.target instanceof Node && palette.contains(event.target)) {
              event.preventDefault();
              event.stopPropagation();
            }
            saveDraftIfNeeded();
            const anchor = menuRef.current && menuRef.current.anchor;
            setMenu(null);
            if (anchor && anchor.isConnected) anchor.focus({ preventScroll: true });
          };
          document.addEventListener('pointerdown', onPointerDown, true);
          document.addEventListener('keydown', onKeyDown, true);
          return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown, true);
          };
        }, [menu !== null]);

        /** Persist a changed note when the palette is dismissed without an explicit save. */
        function saveDraftIfNeeded() {
          if (busyRef.current) return;
          const target = menuRef.current;
          if (!target) return;
          const snap = marksStore.getSnapshot();
          if (snap.sessionId !== target.sessionId) return;
          const record = snap.marks[target.turn];
          const saved = record && typeof record.note === 'string' ? record.note : '';
          const draft = noteDraftRef.current.trim();
          if (draft === saved) return;
          const color = record && COLOR_IDS.has(record.color) ? record.color : 'yellow';
          marksStore.set(target.sessionId, target.turn, color, draft);
        }

        const choose = useCallback(async (color) => {
          const target = menuRef.current;
          if (!target || busyRef.current) return;
          busyRef.current = true;
          setBusy(true);
          const note = color === null ? undefined : noteDraftRef.current.trim();
          const result = await marksStore.set(target.sessionId, target.turn, color, note);
          busyRef.current = false;
          setBusy(false);
          const still = menuRef.current;
          if (!still || still.sessionId !== target.sessionId || still.turn !== target.turn) return;
          if (result.ok) {
            setMenu(null);
          } else {
            setMenu((current) => (
              current && current.sessionId === target.sessionId && current.turn === target.turn
                ? { ...current, error: result.error }
                : current
            ));
          }
        }, []);

        const saveNote = useCallback(async () => {
          const target = menuRef.current;
          if (!target || busyRef.current) return;
          const snap = marksStore.getSnapshot();
          const record = snap.sessionId === target.sessionId ? snap.marks[target.turn] : null;
          const draft = noteDraftRef.current.trim();
          if (!record && draft === '') {
            setMenu(null);
            return;
          }
          busyRef.current = true;
          setBusy(true);
          const color = record && COLOR_IDS.has(record.color) ? record.color : 'yellow';
          const result = await marksStore.set(target.sessionId, target.turn, color, draft);
          busyRef.current = false;
          setBusy(false);
          const still = menuRef.current;
          if (!still || still.sessionId !== target.sessionId || still.turn !== target.turn) return;
          if (result.ok) {
            setMenu(null);
          } else {
            setMenu((current) => (
              current && current.sessionId === target.sessionId && current.turn === target.turn
                ? { ...current, error: result.error }
                : current
            ));
          }
        }, []);

        const hoverRecord = hover && state.sessionId === hover.sessionId ? state.marks[hover.turn] : null;
        const hoverNote = hoverRecord && typeof hoverRecord.note === 'string' ? hoverRecord.note.trim() : '';
        const tooltip = hover && hoverNote !== '' && !menu
          ? createPortal(h('div', {
              className: 'dtm-tooltip',
              'data-dtm-tooltip': '',
              role: 'tooltip',
              style: {
                left: hover.x + 'px',
                top: hover.y + 'px',
                transform: hover.side === 'left' ? 'translate(-100%, -50%)' : 'translateY(-50%)',
              },
            },
              h('div', { className: 'dtm-tooltip-title' }, t('note.title', { turn: hover.turn })),
              h('div', { className: 'dtm-tooltip-note' }, hoverNote),
            ), document.body)
          : null;

        if (!menu) return tooltip;

        const currentRecord = state.sessionId === menu.sessionId ? state.marks[menu.turn] : null;
        const currentColor = currentRecord && COLOR_IDS.has(currentRecord.color)
          ? currentRecord.color
          : null;

        const palette = createPortal(h('div', {
          ref: paletteRef,
          className: 'dtm-palette',
          'data-dtm-palette': '',
          role: 'dialog',
          'aria-label': t('palette.title', { turn: menu.turn }),
          tabIndex: -1,
          style: { left: menu.left + 'px', top: menu.top + 'px' },
          onContextMenu: (event) => {
            event.preventDefault();
          },
        },
          h('div', { className: 'dtm-title' }, t('palette.title', { turn: menu.turn })),
          h('div', { className: 'dtm-swatches', role: 'group' },
            COLORS.map((color) => h('button', {
              key: color.id,
              type: 'button',
              className: 'dtm-swatch',
              'data-dtm-color': color.id,
              style: { backgroundColor: color.value },
              title: t(color.label),
              'aria-label': t(color.label),
              'aria-pressed': currentColor === color.id ? 'true' : 'false',
              disabled: busy,
              onClick: () => {
                choose(color.id);
              },
            })),
          ),
          h('input', {
            className: 'dtm-note',
            type: 'text',
            value: noteDraft,
            maxLength: MAX_NOTE_LENGTH,
            placeholder: t('note.placeholder'),
            'aria-label': t('note.label'),
            disabled: busy,
            onChange: (event) => {
              setNoteDraft(event.target.value);
            },
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                saveNote();
              }
            },
          }),
          h('div', { className: 'dtm-footer' },
            h('span', { className: 'dtm-hint' }, t('palette.hint')),
            h('div', { className: 'dtm-actions' },
              h('button', {
                type: 'button',
                className: 'dtm-clear',
                disabled: busy || currentColor === null,
                onClick: () => {
                  choose(null);
                },
              }, t('action.clear')),
              h('button', {
                type: 'button',
                className: 'dtm-save',
                disabled: busy,
                onClick: () => {
                  saveNote();
                },
              }, t('action.save')),
            ),
          ),
          menu.error && h('div', { className: 'dtm-error', role: 'alert' }, t('error.prefix', { message: menu.error })),
        ), document.body);

        return h(React.Fragment, null, palette, tooltip);
      };
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: DICT_ZH, en: DICT_EN }), 'turn-colors: dictionaries');
      ctx.effect(() => {
        const tag = document.createElement('style');
        tag.setAttribute('data-dtm-style', '');
        tag.textContent = STYLE_TEXT;
        document.head.appendChild(tag);
        return () => {
          tag.remove();
        };
      }, 'turn-colors: styles');
      const marksStore = createMarksStore();
      const Overlay = createOverlay(marksStore);
      ctx.slots.inject(SLOT, () => ctx.slots.register({
        name: SLOT,
        id: 'turn-colors',
        order: 0,
        locale: NS,
      }, Overlay));
    }

    exports.inject = ['slots', 'locale'];
    exports.apply = apply;
    return module.exports;
  },
});
