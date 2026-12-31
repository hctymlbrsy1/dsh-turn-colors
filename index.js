/**
 * dsh-turn-colors — host half.
 *
 * Persists per-session turn marks (colour + optional note/tag) in one JSON file and exposes two
 * authenticated Fetch routes that the browser client calls:
 *
 *   POST /api/turn-colors/list  { sessionId }
 *     -> { ok: true, value: { [turn]: { color, note } } }
 *   POST /api/turn-colors/set   { sessionId, turn, color | null, note? }
 *     -> { ok: true, value: { [turn]: { color, note } } }
 *
 * `note` is an optional short free-text note/tag attached to the mark. Omitting
 * it when changing colour keeps the existing note; `color: null` removes the
 * whole record (colour and note).
 *
 * Marks are a view-layer annotation on top of DSH's own turn rail: nothing
 * here touches session logs or conversation content. The routes are registered
 * on the connection service's shared Fetch registry, so they are only reachable
 * through the carrier's authenticated bridge (web cookie/session or the
 * desktop shell's IPC bridge). The data lives under $DSH_HOME/storages so it
 * stays out of every workspace.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const name = 'turn-colors';
export const inject = ['connection'];

const COLORS = new Set(['yellow', 'green', 'blue', 'purple', 'red', 'orange']);
const DATA_VERSION = 1;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_ID_LENGTH = 512;
const MAX_NOTE_LENGTH = 200;

/** Where the marks file lives; `config.storagePath` overrides the default. */
function dataFile(config) {
  const configured = config && typeof config.storagePath === 'string' ? config.storagePath.trim() : '';
  if (configured !== '') return path.resolve(configured);
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME.trim()
    : path.join(os.homedir(), '.dsh');
  return path.join(home, 'storages', 'dsh-turn-colors', 'marks.json');
}

function emptyData() {
  return { version: DATA_VERSION, sessions: {} };
}

/** Trim a note and keep it within the storage cap. */
function cleanNote(value) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_NOTE_LENGTH);
}

/** Accept only well-formed session maps; drop anything else on load. */
function normalizeData(raw) {
  const data = emptyData();
  if (!raw || typeof raw !== 'object' || !raw.sessions || typeof raw.sessions !== 'object' || Array.isArray(raw.sessions)) {
    return data;
  }
  for (const [sessionId, marks] of Object.entries(raw.sessions)) {
    if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > MAX_ID_LENGTH) continue;
    if (!marks || typeof marks !== 'object' || Array.isArray(marks)) continue;
    const clean = {};
    for (const [turnKey, record] of Object.entries(marks)) {
      const turn = Number(turnKey);
      const color = record && typeof record === 'object' ? record.color : record;
      if (typeof turnKey !== 'string' || !Number.isSafeInteger(turn) || turn < 0) continue;
      if (!COLORS.has(color)) continue;
      const recordOut = {
        color,
        updatedAt: record && typeof record === 'object' && typeof record.updatedAt === 'number' ? record.updatedAt : Date.now(),
      };
      const note = record && typeof record === 'object' ? cleanNote(record.note) : '';
      if (note !== '') recordOut.note = note;
      clean[turn] = recordOut;
    }
    if (Object.keys(clean).length > 0) data.sessions[sessionId] = clean;
  }
  return data;
}

/** The wire shape for one session: `{ turn: { color, note } }`. */
function marksOf(data, sessionId) {
  const out = {};
  const marks = data.sessions[sessionId];
  if (!marks) return out;
  for (const [turn, record] of Object.entries(marks)) {
    out[turn] = { color: record.color, note: typeof record.note === 'string' ? record.note : '' };
  }
  return out;
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/** Parse a JSON request body with a hard size cap; throws Error on bad input. */
async function readJsonBody(request) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new Error('request body too large');
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error('request body too large');
  let parsed;
  try {
    parsed = JSON.parse(text || '{}');
  } catch {
    throw new Error('request body must be JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('request body must be an object');
  return parsed;
}

function validSessionId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

function validTurn(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function apply(ctx, config) {
  const file = dataFile(config);
  let data = null;

  const warn = (message, error) => {
    try {
      console.warn(`[dsh-turn-colors] ${message}`, error && error.message ? error.message : error);
    } catch {
      // console unavailable — nothing else to do
    }
  };

  function load() {
    if (data !== null) return data;
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      if (!error || error.code !== 'ENOENT') warn(`cannot read ${file}:`, error);
      raw = null;
    }
    data = normalizeData(raw);
    return data;
  }

  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(temp, file);
  }

  const register = (route) => ctx.connection.fetch.register(route);

  register({
      path: '/api/turn-colors/list',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let body;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        return jsonResponse(400, { ok: false, error: error && error.message ? error.message : 'bad request' });
      }
      const sessionId = body.sessionId;
      if (!validSessionId(sessionId)) return jsonResponse(400, { ok: false, error: 'invalid sessionId' });
      return jsonResponse(200, { ok: true, value: marksOf(load(), sessionId) });
    },
  });

  register({
      path: '/api/turn-colors/set',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let body;
      try {
        body = await readJsonBody(request);
      } catch (error) {
        return jsonResponse(400, { ok: false, error: error && error.message ? error.message : 'bad request' });
      }
      const sessionId = body.sessionId;
      const turn = body.turn;
      const color = body.color;
      const hasNote = Object.prototype.hasOwnProperty.call(body, 'note');
      const noteInput = body.note;
      if (!validSessionId(sessionId)) return jsonResponse(400, { ok: false, error: 'invalid sessionId' });
      if (!validTurn(turn)) return jsonResponse(400, { ok: false, error: 'invalid turn' });
      if (color !== null && !COLORS.has(color)) return jsonResponse(400, { ok: false, error: 'invalid color' });
      if (hasNote && noteInput !== null && typeof noteInput !== 'string') {
        return jsonResponse(400, { ok: false, error: 'invalid note' });
      }
      const note = hasNote && typeof noteInput === 'string' ? cleanNote(noteInput) : null;
      if (note !== null && noteInput.trim().length > MAX_NOTE_LENGTH) {
        return jsonResponse(400, { ok: false, error: 'note too long' });
      }

      const db = load();
      const previous = db.sessions[sessionId];
      const next = { ...(previous || {}) };
      if (color === null) delete next[turn];
      else {
        const previousRecord = previous ? previous[turn] : undefined;
        const keptNote = note !== null
          ? note
          : (previousRecord && typeof previousRecord === 'object' && typeof previousRecord.note === 'string' ? previousRecord.note : '');
        const record = { color, updatedAt: Date.now() };
        if (keptNote !== '') record.note = keptNote;
        next[turn] = record;
      }
      if (Object.keys(next).length === 0) delete db.sessions[sessionId];
      else db.sessions[sessionId] = next;

      try {
        persist();
      } catch (error) {
        if (previous === undefined) delete db.sessions[sessionId];
        else db.sessions[sessionId] = previous;
        warn(`cannot write ${file}:`, error);
        return jsonResponse(500, { ok: false, error: 'failed to persist marks' });
      }
      return jsonResponse(200, { ok: true, value: marksOf(db, sessionId) });
    },
  });
}
