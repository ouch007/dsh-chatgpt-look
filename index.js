/**
 * Host half of the ChatGPT-look bundle.
 *
 * Provides lightweight authenticated routes on the DSH webServer:
 *   1. POST /api-chatgpt-look/open-external
 *      Fallback OS-default-app opener for Ctrl+Click on file links/chips.
 *   2. GET  /api-chatgpt-look/deleted
 *      Returns persisted hidden/deleted message records per session.
 *   3. POST /api-chatgpt-look/delete-message
 *      Records a deleted user prompt or assistant reply (persisted locally) AND
 *      prunes it from the model-visible context using DSH's native append-only
 *      `surfaceOp: { op: 'replace', startSeq, endSeq }` mechanism (zero log
 *      rewriting, safe on both live and cold sessions).
 *   4. POST /api-chatgpt-look/purge-session
 *      Permanently deletes an archived conversation: detaches it from workspaces
 *      and archivedSessionIds, removes its session log folder and projcache
 *      (never touching workspace project files), prunes deleted-message and
 *      dsh-chat-import registry records, reconciles SQLite search, and notifies
 *      clients via `api-session/removed`.
 *   5. GET / POST /api-chatgpt-look/config
 *      Loads and persists user-customizable feature toggles and appearance
 *      settings (`$DSH_HOME/chatgpt-look-config.json`), surviving DSH upgrades.
 *   6. GET /api-chatgpt-look/workspaces
 *      Returns all registered workspaces for the session-move picker.
 *   7. POST /api-chatgpt-look/move-session
 *      Moves a cold/idle conversation to another workspace: rewrites header cwd,
 *      optionally copies referenced workspace files/images into `_历史导入/` and
 *      rewrites links, repackages into verified 2-frame checksummed zstd, moves
 *      the session directory, updates workspaceRegistry / workspace.json and
 *      SQLite search index.
 *   8. GET  /api-chatgpt-look/restart-status
 *      Reports whether desktop restart is supported and whether any agent/job
 *      tasks are currently active.
 *   9. POST /api-chatgpt-look/restart-app
 *      Detaches a clean helper process (with ELECTRON_RUN_AS_NODE cleared and
 *      original CLI args preserved) to terminate the current DSH instance, wait
 *      for single-instance lock release, and relaunch DeepSeek Harness.
 *  10. POST /api-chatgpt-look/prepare-handoff
 *      Extracts a concise handoff prompt from an existing conversation (using
 *      multi-frame zstd decompression), notes workspace AGENTS.md and key files,
 *      and returns workspace metadata so the client can open a fresh session,
 *      send the handoff message, and optionally archive the old conversation.
 *
 * All routes enforce DSH host route admission (`auth: 'required'` on DSH
 * >= 0.2.3 plus `connection.requestRejection` / `connection.admit` fallback).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFile, spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const _require = createRequire(import.meta.url)
const ZSTD_CHECKSUM_OPTS = { params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 } }

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' }
const MAX_BODY_BYTES = 64 * 1024
const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
const DELETED_STUB_TEXT = '[deleted]'
const SURFACE_EVENT_TYPES = new Set([
  'system/message',
  'developer/message',
  'user/message',
  'assistant/message',
  'tool/result',
])

function getDshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function getDeletedStorePath() {
  return path.join(getDshHome(), 'chatgpt-look-deleted.json')
}

function getConfigStorePath() {
  return path.join(getDshHome(), 'chatgpt-look-config.json')
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function createDefaultConfig() {
  return {
    version: 1,
    features: {
      ctrlClickOpenExternal: true,
      hideFeedbackButtons: true,
      deleteMessage: true,
      archivedPurgeMenu: true,
      sessionMoveMenu: true,
      sessionHandoffMenu: true,
      restartButton: true,
      hideUpdateIndicator: true,
      sidebarPluginsOnly: true,
      reorderPluginGroups: true,
      composerWidthSlider: true,
    },
    appearance: {
      enabled: true,
      typography: {
        answerFontSize: 20,
        answerLineHeight: 1.65,
        answerFontWeight: 430,
        promptFontSize: 18,
        promptMaxWidth: 70,
        promptRadius: 22,
        composerFontSize: 18,
        composerRadius: 22,
        sidebarItemFontSize: 13,
      },
      layout: {
        contentWidth: 1400,
        paragraphTop: 20,
        paragraphBottom: 4,
        headingTop: 24,
        headingBottom: 8,
        listIndent: 33,
      },
      colors: {
        enabled: true,
        bgBase: '#e8e5df',
        bgLayer1: '#edeae6',
        bgSidebar: '#d2d0ca',
        bgBubble: '#dedad3',
        bgComposer: '#edeae6',
        bgOverlay: '#f4f2ef',
        bgCode: '#dcd9d2',
        textPrimary: '#1b1b1b',
        accent: '#5e6ad2',
      },
    },
  }
}

function clampNum(val, min, max, fallback, decimals = 0) {
  const n = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(n)) return fallback
  const clamped = Math.min(max, Math.max(min, n))
  if (decimals <= 0) return Math.round(clamped)
  const p = 10 ** decimals
  return Math.round(clamped * p) / p
}

function pickBool(val, fallback) {
  return typeof val === 'boolean' ? val : fallback
}

function pickHex(val, fallback) {
  if (typeof val !== 'string') return fallback
  const s = val.trim()
  return HEX_COLOR_RE.test(s) ? s.toLowerCase() : fallback
}

export function normalizeConfig(raw) {
  const d = createDefaultConfig()
  if (!raw || typeof raw !== 'object') return d
  const rf = raw.features && typeof raw.features === 'object' ? raw.features : {}
  const rma = rf.messageActions && typeof rf.messageActions === 'object' ? rf.messageActions : null
  const rrb = rf.restartButton && typeof rf.restartButton === 'object' ? rf.restartButton : null
  const ra = raw.appearance && typeof raw.appearance === 'object' ? raw.appearance : {}
  const rt = ra.typography && typeof ra.typography === 'object' ? ra.typography : {}
  const rl = ra.layout && typeof ra.layout === 'object' ? ra.layout : {}
  const rc = ra.colors && typeof ra.colors === 'object' ? ra.colors : {}

  // Backward-compatible migration for flattened feature flags
  const hideFeedbackButtons = typeof rf.hideFeedbackButtons === 'boolean'
    ? rf.hideFeedbackButtons
    : rma
      ? (rma.enabled !== false && rma.hideFeedbackButtons !== false)
      : d.features.hideFeedbackButtons

  const deleteMessage = typeof rf.deleteMessage === 'boolean'
    ? rf.deleteMessage
    : rma
      ? (rma.enabled !== false && (rma.deleteUserMessage !== false || rma.deleteAssistantMessage !== false))
      : d.features.deleteMessage

  const restartButton = typeof rf.restartButton === 'boolean'
    ? rf.restartButton
    : rrb
      ? pickBool(rrb.enabled, d.features.restartButton)
      : d.features.restartButton

  // contentWidth: 0 means full width (100%); otherwise 720..2400 px
  let contentWidth = d.appearance.layout.contentWidth
  if (rl.contentWidth === 0 || (rl.contentWidthMode === 'full' && rl.contentWidth !== 0 && !('composerWidthSlider' in rf))) {
    contentWidth = 0
  } else if (rl.contentWidth !== undefined) {
    contentWidth = clampNum(rl.contentWidth, 720, 2400, d.appearance.layout.contentWidth)
  }

  return {
    version: 1,
    features: {
      ctrlClickOpenExternal: pickBool(rf.ctrlClickOpenExternal, d.features.ctrlClickOpenExternal),
      hideFeedbackButtons,
      deleteMessage,
      archivedPurgeMenu: pickBool(rf.archivedPurgeMenu, d.features.archivedPurgeMenu),
      sessionMoveMenu: pickBool(rf.sessionMoveMenu, d.features.sessionMoveMenu),
      sessionHandoffMenu: pickBool(rf.sessionHandoffMenu, d.features.sessionHandoffMenu),
      restartButton,
      hideUpdateIndicator: pickBool(rf.hideUpdateIndicator, d.features.hideUpdateIndicator),
      sidebarPluginsOnly: pickBool(rf.sidebarPluginsOnly, d.features.sidebarPluginsOnly),
      reorderPluginGroups: pickBool(rf.reorderPluginGroups, d.features.reorderPluginGroups),
      composerWidthSlider: pickBool(rf.composerWidthSlider, d.features.composerWidthSlider),
    },
    appearance: {
      enabled: pickBool(ra.enabled, d.appearance.enabled),
      typography: {
        answerFontSize: clampNum(rt.answerFontSize, 13, 28, d.appearance.typography.answerFontSize),
        answerLineHeight: clampNum(rt.answerLineHeight, 1.25, 2.2, d.appearance.typography.answerLineHeight, 2),
        answerFontWeight: clampNum(rt.answerFontWeight, 350, 600, d.appearance.typography.answerFontWeight),
        promptFontSize: clampNum(rt.promptFontSize, 12, 26, d.appearance.typography.promptFontSize),
        promptMaxWidth: clampNum(rt.promptMaxWidth, 45, 95, d.appearance.typography.promptMaxWidth),
        promptRadius: clampNum(rt.promptRadius, 6, 32, d.appearance.typography.promptRadius),
        composerFontSize: clampNum(rt.composerFontSize, 12, 24, d.appearance.typography.composerFontSize),
        composerRadius: clampNum(rt.composerRadius, 8, 32, d.appearance.typography.composerRadius),
        sidebarItemFontSize: clampNum(rt.sidebarItemFontSize, 11, 18, d.appearance.typography.sidebarItemFontSize),
      },
      layout: {
        contentWidth,
        paragraphTop: clampNum(rl.paragraphTop, 2, 44, d.appearance.layout.paragraphTop),
        paragraphBottom: clampNum(rl.paragraphBottom, 0, 28, d.appearance.layout.paragraphBottom),
        headingTop: clampNum(rl.headingTop, 6, 48, d.appearance.layout.headingTop),
        headingBottom: clampNum(rl.headingBottom, 0, 28, d.appearance.layout.headingBottom),
        listIndent: clampNum(rl.listIndent, 14, 52, d.appearance.layout.listIndent),
      },
      colors: {
        enabled: pickBool(rc.enabled, d.appearance.colors.enabled),
        bgBase: pickHex(rc.bgBase, d.appearance.colors.bgBase),
        bgLayer1: pickHex(rc.bgLayer1, d.appearance.colors.bgLayer1),
        bgSidebar: pickHex(rc.bgSidebar, d.appearance.colors.bgSidebar),
        bgBubble: pickHex(rc.bgBubble, d.appearance.colors.bgBubble),
        bgComposer: pickHex(rc.bgComposer, d.appearance.colors.bgComposer),
        bgOverlay: pickHex(rc.bgOverlay, d.appearance.colors.bgOverlay),
        bgCode: pickHex(rc.bgCode, d.appearance.colors.bgCode),
        textPrimary: pickHex(rc.textPrimary, d.appearance.colors.textPrimary),
        accent: pickHex(rc.accent, d.appearance.colors.accent),
      },
    },
  }
}

function loadConfigStore() {
  const cfgPath = getConfigStorePath()
  try {
    if (!fs.existsSync(cfgPath)) return createDefaultConfig()
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    return normalizeConfig(parsed)
  } catch {
    return createDefaultConfig()
  }
}

function saveConfigStore(raw) {
  const normalized = normalizeConfig(raw)
  const cfgPath = getConfigStorePath()
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true })
  const tmp = `${cfgPath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, cfgPath)
  return normalized
}

function normalizeTargetPath(raw, cwd) {
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (!s) return null
  if (s.startsWith('@')) s = s.slice(1).trim()
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('<') && s.endsWith('>'))) {
    s = s.slice(1, -1).trim()
  }
  if (!s || /[\u0000-\u001f\u007f]/.test(s)) return null
  if (s.toLowerCase().startsWith('file:///')) {
    try { s = decodeURIComponent(s.slice(8)) } catch { s = s.slice(8) }
  }
  if (/^\/[A-Za-z]:[\\/]/.test(s)) s = s.slice(1)
  if (process.platform === 'win32') {
    if (s.startsWith('//')) s = '\\\\' + s.slice(2).replace(/\//g, '\\')
    else if (s.startsWith('\\\\') || /^[A-Za-z]:[\\/]/.test(s)) s = s.replace(/\//g, '\\')
    else if (typeof cwd === 'string' && cwd.trim()) s = path.resolve(cwd.trim(), s)
  } else if (!path.isAbsolute(s) && typeof cwd === 'string' && cwd.trim()) {
    s = path.resolve(cwd.trim(), s)
  }
  return s
}

async function readJsonBody(req) {
  let total = 0
  const chunks = []
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_BODY_BYTES) throw new Error('Request body too large')
    chunks.push(buf)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

function openWithSystemDefault(target) {
  if (process.platform === 'win32') {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', 'Start-Process -FilePath $env:DSH_OPEN_TARGET'],
      {
        env: { ...process.env, DSH_OPEN_TARGET: target },
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
      },
    )
    child.unref()
    return
  }
  const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
  const child = spawn(cmd, [target], { detached: true, stdio: 'ignore' })
  child.unref()
}

// ── Persistent deleted-message store ────────────────────────────────────────
function loadDeletedStore() {
  const storePath = getDeletedStorePath()
  try {
    if (!fs.existsSync(storePath)) return { version: 1, sessions: {} }
    const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'))
    if (parsed && typeof parsed === 'object' && parsed.sessions && typeof parsed.sessions === 'object') {
      return { version: 1, sessions: parsed.sessions }
    }
  } catch {}
  return { version: 1, sessions: {} }
}

function saveDeletedStore(store) {
  const storePath = getDeletedStorePath()
  fs.mkdirSync(path.dirname(storePath), { recursive: true })
  const tmp = `${storePath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, storePath)
}

function removeDeletedStoreSession(sessionId) {
  const storePath = getDeletedStorePath()
  if (!fs.existsSync(storePath)) return false
  const store = loadDeletedStore()
  if (!Object.prototype.hasOwnProperty.call(store.sessions, sessionId)) return false
  delete store.sessions[sessionId]
  saveDeletedStore(store)
  return true
}

function recordDeletion(entry) {
  const store = loadDeletedStore()
  const { sessionId, kind, turn, seq, nodeKey, messageId } = entry
  if (!store.sessions[sessionId]) store.sessions[sessionId] = { users: [], assistants: [] }
  const bucket = store.sessions[sessionId]
  if (!Array.isArray(bucket.users)) bucket.users = []
  if (!Array.isArray(bucket.assistants)) bucket.assistants = []

  if (kind === 'user') {
    const exists = bucket.users.some((u) =>
      (typeof seq === 'number' && u.seq === seq)
      || (typeof nodeKey === 'string' && nodeKey && u.nodeKey === nodeKey),
    )
    if (!exists) {
      bucket.users.push({
        ...(typeof turn === 'number' ? { turn } : {}),
        ...(typeof seq === 'number' ? { seq } : {}),
        ...(typeof nodeKey === 'string' && nodeKey ? { nodeKey } : {}),
        deletedAt: Date.now(),
      })
    }
  } else {
    const exists = bucket.assistants.some((a) =>
      (typeof turn === 'number' && a.turn === turn)
      || (typeof messageId === 'string' && messageId && a.messageId === messageId)
      || (typeof seq === 'number' && a.seq === seq),
    )
    if (!exists) {
      bucket.assistants.push({
        ...(typeof turn === 'number' ? { turn } : {}),
        ...(typeof seq === 'number' ? { seq } : {}),
        ...(typeof messageId === 'string' && messageId ? { messageId } : {}),
        deletedAt: Date.now(),
      })
    }
  }
  saveDeletedStore(store)
  return store.sessions[sessionId]
}

// ── Native append-only surfaceOp replacement (prunes LLM context safely) ────
function computeSurfaceNodes(events) {
  const nodes = []
  for (const ev of events) {
    if (!ev || !SURFACE_EVENT_TYPES.has(ev.type) || ev.surfaceOp === undefined) continue
    if (ev.surfaceOp === 'append') {
      nodes.push(ev.seq)
    } else if (ev.surfaceOp && typeof ev.surfaceOp === 'object' && ev.surfaceOp.op === 'replace') {
      const sIdx = nodes.indexOf(ev.surfaceOp.startSeq)
      const eIdx = nodes.indexOf(ev.surfaceOp.endSeq)
      if (sIdx !== -1 && eIdx !== -1 && sIdx <= eIdx) {
        nodes.splice(sIdx, eIdx - sIdx + 1, ev.seq)
      }
    }
  }
  return nodes
}

function findTurnBounds(events, turn) {
  if (typeof turn !== 'number') return null
  let start = -1
  let end = events.length
  for (const ev of events) {
    if (ev?.type === 'turn/start' && ev.data?.turn === turn) start = ev.seq
    else if (ev?.type === 'turn/end' && ev.data?.turn === turn && start !== -1) {
      end = ev.seq
      break
    }
  }
  return start !== -1 ? { start, end } : null
}

function buildReplacementSpec(events, surfaceNodes, { kind, turn, seq, messageId }) {
  const bySeq = new Map()
  for (const ev of events) if (ev && typeof ev.seq === 'number') bySeq.set(ev.seq, ev)
  const bounds = findTurnBounds(events, turn)

  if (kind === 'user') {
    let targetSeq = null
    if (typeof seq === 'number' && surfaceNodes.includes(seq) && bySeq.get(seq)?.type === 'user/message') {
      targetSeq = seq
    } else if (bounds) {
      for (const s of surfaceNodes) {
        if (s > bounds.start && s < bounds.end && bySeq.get(s)?.type === 'user/message') {
          targetSeq = s
          break
        }
      }
    }
    if (targetSeq === null) return { skipped: 'user message not in current model surface' }
    const orig = bySeq.get(targetSeq)
    const nextData = {
      ...orig.data,
      content: [{ type: 'text', text: DELETED_STUB_TEXT }],
    }
    return {
      type: 'user/message',
      data: nextData,
      surfaceOp: { op: 'replace', startSeq: targetSeq, endSeq: targetSeq },
      sourceEventSeqs: [targetSeq],
    }
  }

  // kind === 'assistant'
  // Locate the assistant's turn if not explicitly provided
  let resolvedTurn = typeof turn === 'number' ? turn : null
  if (resolvedTurn === null && typeof messageId === 'string' && messageId) {
    for (const s of surfaceNodes) {
      const ev = bySeq.get(s)
      if (ev?.type === 'assistant/message' && ev.data?.message?.id === messageId && typeof ev.data?.turn === 'number') {
        resolvedTurn = ev.data.turn
        break
      }
    }
  }
  if (resolvedTurn === null && typeof seq === 'number') {
    const ev = bySeq.get(seq)
    if (typeof ev?.data?.turn === 'number') resolvedTurn = ev.data.turn
  }

  const resolvedBounds = resolvedTurn !== null ? findTurnBounds(events, resolvedTurn) : bounds

  // Collect all contiguous assistant/message and tool/result surface nodes in this turn
  // (excluding any user/message or steering messages in the same turn)
  const matched = []
  for (const s of surfaceNodes) {
    const ev = bySeq.get(s)
    if (!ev) continue
    if (ev.type !== 'assistant/message' && ev.type !== 'tool/result') continue
    const inTurn = (resolvedTurn !== null && ev.data?.turn === resolvedTurn)
      || (resolvedBounds !== null && s > resolvedBounds.start && s < resolvedBounds.end)
    if (inTurn) matched.push(s)
  }

  if (matched.length === 0 && typeof seq === 'number' && surfaceNodes.includes(seq) && bySeq.get(seq)?.type === 'assistant/message') {
    matched.push(seq)
  }
  if (matched.length === 0) return { skipped: 'assistant reply not in current model surface' }

  // Ensure matched range in surfaceNodes contains no user/system messages in between
  // (split into contiguous assistant-only slices if steering user messages appeared mid-turn)
  const slices = []
  let curSlice = []
  for (const s of surfaceNodes) {
    if (matched.includes(s)) {
      curSlice.push(s)
    } else if (curSlice.length > 0) {
      slices.push(curSlice)
      curSlice = []
    }
  }
  if (curSlice.length > 0) slices.push(curSlice)

  const replacements = []
  for (const slice of slices) {
    let lastAsst = null
    for (let i = slice.length - 1; i >= 0; i--) {
      const ev = bySeq.get(slice[i])
      if (ev?.type === 'assistant/message') { lastAsst = ev; break }
    }
    if (!lastAsst) continue
    const origMsg = lastAsst.data.message || {}
    replacements.push({
      type: 'assistant/message',
      data: {
        turn: lastAsst.data.turn,
        step: lastAsst.data.step,
        stream: [],
        message: {
          id: `deleted:${origMsg.id || lastAsst.seq}:${Date.now()}:${replacements.length}`,
          role: 'assistant',
          content: [{ type: 'text', text: DELETED_STUB_TEXT }],
          ...(origMsg.source ? { source: origMsg.source } : {}),
        },
      },
      surfaceOp: { op: 'replace', startSeq: slice[0], endSeq: slice[slice.length - 1] },
      sourceEventSeqs: slice,
    })
  }
  if (replacements.length === 0) return { skipped: 'no assistant message in matched surface slice' }
  return { batch: replacements }
}

async function pruneContextInSession(ctx, params) {
  const { sessionId } = params
  if (!sessionId) return { pruned: false, reason: 'missing sessionId' }

  // 1) Live session already loaded in Host memory -> append directly (zero disk race!)
  const sessionsSvc = ctx.get('sessions')
  const liveSession = typeof sessionsSvc?.get === 'function' ? sessionsSvc.get(sessionId) : undefined
  if (liveSession && liveSession.surface && typeof liveSession.append === 'function') {
    const surfaceNodes = [...liveSession.surface.nodes]
    const allEvents = []
    const total = typeof liveSession.length === 'number' ? liveSession.length : (liveSession.log?.length ?? 0)
    for (let i = 0; i < total; i++) {
      const ev = typeof liveSession.eventAt === 'function' ? liveSession.eventAt(i) : liveSession.log?.[i]
      if (ev) allEvents.push(ev)
    }
    const spec = buildReplacementSpec(allEvents, surfaceNodes, params)
    if (spec.skipped) return { pruned: false, reason: spec.skipped }
    const items = spec.batch || [spec]
    for (const item of items) {
      liveSession.append(item.type, item.data, {
        surfaceOp: item.surfaceOp,
        sourceEventSeqs: item.sourceEventSeqs,
      })
    }
    return { pruned: true, mode: 'live', replacedCount: items.length }
  }

  // 2) Cold session (only on disk, viewed read-only) -> open write lease, append replacement frame, flush & close
  const sp = ctx.get('sessionPersistence')
  if (!sp || typeof sp.open !== 'function') return { pruned: false, reason: 'sessionPersistence unavailable' }
  const handle = await sp.open(sessionId, 'write')
  try {
    const rawRead = await handle.read()
    const events = Array.isArray(rawRead) ? rawRead : (Array.isArray(rawRead?.events) ? rawRead.events : [])
    const surfaceNodes = computeSurfaceNodes(events)
    const spec = buildReplacementSpec(events, surfaceNodes, params)
    if (spec.skipped) return { pruned: false, reason: spec.skipped }
    const items = spec.batch || [spec]
    let nextSeq = events.length
    const now = Date.now()
    const batch = items.map((item) => ({
      type: item.type,
      seq: nextSeq++,
      time: now,
      data: item.data,
      surfaceOp: item.surfaceOp,
      sourceEventSeqs: item.sourceEventSeqs,
    }))
    await handle.append(batch)
    if (typeof handle.flush === 'function') await handle.flush()
    // Clear stale projcache so token count refreshes cleanly
    try {
      const cacheFile = path.join(getDshHome(), 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
      if (fs.existsSync(cacheFile)) fs.unlinkSync(cacheFile)
    } catch {}
    return { pruned: true, mode: 'cold', replacedCount: batch.length }
  } finally {
    if (typeof handle.close === 'function') await handle.close()
  }
}

// ── Permanent deletion of archived sessions ─────────────────────────────────
function isSafeSessionDir(targetDir, sessionId, dshHome) {
  if (typeof targetDir !== 'string' || !targetDir) return false
  const sessionsRoot = path.resolve(dshHome, 'sessions')
  const resolved = path.resolve(targetDir)
  const rel = path.relative(sessionsRoot, resolved)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false
  return path.basename(resolved) === sessionId
}

function resolveLocatedSessionDir(sp, sessionId) {
  if (!sp || typeof sp.locate !== 'function') return null
  try {
    const loc = sp.locate({ id: sessionId })
    if (!loc) return null
    const raw = typeof loc === 'string'
      ? loc
      : (typeof loc.path === 'string' ? loc.path : (typeof loc.dir === 'string' ? loc.dir : null))
    if (!raw) return null
    // locate() may return either the session directory or a file inside it (e.g. session.v4.jsonl.zstd)
    if (path.basename(raw) === sessionId) return raw
    const parent = path.dirname(raw)
    if (path.basename(parent) === sessionId) return parent
    return null
  } catch {
    return null
  }
}

function removeDirStrictly(dir) {
  fs.rmSync(dir, { recursive: true, force: true })
  if (fs.existsSync(dir)) {
    throw new Error(`无法删除会话目录（可能被占用或无权限）：${dir}`)
  }
}

function pruneImportsRegistryForSession(sessionId, dshHome) {
  const importsPath = path.join(dshHome, 'dsh-chat-import', 'imports.json')
  if (!fs.existsSync(importsPath)) return false
  let data
  try {
    data = JSON.parse(fs.readFileSync(importsPath, 'utf8'))
  } catch {
    return false
  }
  if (!data || typeof data !== 'object' || !data.imports || typeof data.imports !== 'object') return false

  let changed = false
  for (const [sourcePath, rec] of Object.entries(data.imports)) {
    if (!rec || typeof rec !== 'object') continue
    if (rec.kind === 'multi') {
      let anyLeft = false
      let hit = false
      for (const table of ['conversations', 'sessions']) {
        const subs = rec[table] && typeof rec[table] === 'object' ? rec[table] : null
        if (!subs) continue
        for (const [key, sub] of Object.entries(subs)) {
          if (sub && sub.dshId === sessionId) {
            delete subs[key]
            hit = true
          }
        }
        if (Object.keys(subs).length > 0) anyLeft = true
      }
      if (hit) {
        changed = true
        if (!anyLeft) delete data.imports[sourcePath]
      }
      continue
    }

    const copies = Array.isArray(rec.copies) ? rec.copies : []
    const copyIdx = copies.findIndex((c) => c && c.dshId === sessionId)
    if (copyIdx >= 0) {
      copies.splice(copyIdx, 1)
      if (copies.length > 0) rec.copies = copies
      else delete rec.copies
      changed = true
      continue
    }

    if (rec.dshId === sessionId) {
      changed = true
      if (copies.length > 0) {
        const [promoted, ...rest] = copies
        const { copies: _drop, ...kept } = rec
        data.imports[sourcePath] = {
          ...kept,
          ...promoted,
          budget: rec.budget,
          sizeBytes: rec.sizeBytes,
          mtimeMs: rec.mtimeMs,
          version: rec.version,
          args: rec.args,
          importedAt: rec.importedAt,
          ...(rest.length > 0 ? { copies: rest } : {}),
        }
      } else {
        delete data.imports[sourcePath]
      }
    }
  }

  if (!changed) return false
  const tmp = `${importsPath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, importsPath)
  return true
}

async function purgeArchivedSession(ctx, sessionId) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }

  const dshHome = getDshHome()
  const wr = ctx.get('workspaceRegistry')
  if (wr && Array.isArray(wr.archivedSessionIds)) {
    if (!wr.archivedSessionIds.includes(sessionId)) {
      const err = new Error('仅支持彻底删除已归档的对话，请先将该对话归档后再删除')
      err.statusCode = 409
      throw err
    }
  }

  // 1) Refuse if a live agent is actively running; otherwise unload idle fiber
  const agents = ctx.get('agents')
  const agent = agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  if (agent !== undefined) {
    if (agent.status === 'running') {
      const err = new Error('该对话仍有任务正在运行，请先停止后再删除')
      err.statusCode = 409
      throw err
    }
    const fiber = agent.ctx && agent.ctx.fiber
    if (fiber && typeof fiber._unload === 'function') {
      try { await fiber._unload() } catch {}
    }
  }

  // 2) Detach live session entry from memory store (if loaded)
  const sessionsSvc = ctx.get('sessions')
  const liveEntry = sessionsSvc && sessionsSvc.store && typeof sessionsSvc.store.get === 'function'
    ? sessionsSvc.store.get(sessionId)
    : undefined
  if (liveEntry && typeof liveEntry.detach === 'function') {
    liveEntry.detach()
  }

  // 3) Remove session log artifacts on disk FIRST (verify removable before updating workspace state)
  const sp = ctx.get('sessionPersistence')
  const dirsToRemove = new Set()
  const located = resolveLocatedSessionDir(sp, sessionId)
  if (located && isSafeSessionDir(located, sessionId, dshHome) && fs.existsSync(located)) {
    dirsToRemove.add(path.resolve(located))
  }
  const sessionsRoot = path.join(dshHome, 'sessions')
  if (fs.existsSync(sessionsRoot)) {
    for (const proj of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
      if (!proj.isDirectory()) continue
      const candidate = path.join(sessionsRoot, proj.name, sessionId)
      if (isSafeSessionDir(candidate, sessionId, dshHome) && fs.existsSync(candidate)) {
        dirsToRemove.add(path.resolve(candidate))
      }
    }
  }

  let removedArtifacts = 0
  for (const dir of dirsToRemove) {
    removeDirStrictly(dir)
    removedArtifacts++
  }
  if (sp && typeof sp.remove === 'function') {
    try { await sp.remove(sessionId) } catch {}
  }

  // 4) Detach from all workspaces BEFORE unarchiving so it never flashes in an active workspace
  let detachedWorkspaces = 0
  if (wr) {
    if (typeof wr.list === 'function') {
      for (const ws of wr.list()) {
        if (ws && Array.isArray(ws.sessionIds) && ws.sessionIds.includes(sessionId)) {
          if (typeof ws.detachSession === 'function') {
            await ws.detachSession(sessionId)
            detachedWorkspaces++
          }
        }
      }
    }
    if (typeof wr.unarchiveSession === 'function') {
      await wr.unarchiveSession(sessionId)
    }
    if (typeof wr.unpinSession === 'function') {
      try { await wr.unpinSession(sessionId) } catch {}
    }
  }

  // 5) Clean projection cache, deleted-message marker store, and dsh-chat-import registry
  let cleanedProjCache = false
  try {
    const cacheFile = path.join(dshHome, 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
    if (fs.existsSync(cacheFile)) {
      fs.unlinkSync(cacheFile)
      cleanedProjCache = true
    }
  } catch {}

  const cleanedDeletedStore = removeDeletedStoreSession(sessionId)
  const cleanedImportsRegistry = pruneImportsRegistryForSession(sessionId, dshHome)

  // 6) Reconcile SQLite search index & notify connected UI clients to drop the session immediately
  const sq = ctx.get('sessionQuery')
  if (sq && typeof sq.listSessions === 'function') {
    try { await sq.listSessions() } catch {}
  }
  if (typeof ctx.emit === 'function') {
    try { ctx.emit('api-session/removed', sessionId) } catch {}
  }

  return {
    sessionId,
    removedArtifacts,
    detachedWorkspaces,
    cleanedProjCache,
    cleanedDeletedStore,
    cleanedImportsRegistry,
  }
}

// ── Move session to another workspace ───────────────────────────────────────
function encodeDshProjectKey(cwd) {
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i++) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += '~' + code.toString(16).toUpperCase().padStart(4, '0')
      separatorRun = false
    }
  }
  return `--${(readable.replace(/^-+/, '') || 'root').slice(0, 251)}--`
}

let _cachedFzstd = null
function getFzstd(dshHome) {
  if (_cachedFzstd) return _cachedFzstd
  const candidates = [
    path.join(dshHome, 'profiles', 'desktop', 'node_modules', 'fzstd'),
    path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'fzstd'),
    'fzstd',
  ]
  for (const c of candidates) {
    try {
      _cachedFzstd = _require(c)
      return _cachedFzstd
    } catch {}
  }
  return null
}

function decompressMultiFrameZstd(buf, dshHome) {
  const fz = getFzstd(dshHome)
  if (fz && typeof fz.decompress === 'function') {
    return Buffer.from(fz.decompress(buf)).toString('utf8')
  }
  // Safe multi-frame fallback by splitting on Zstd frame magic 28 B5 2F FD
  const chunks = []
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  let offset = 0
  while (offset < buf.length) {
    const start = buf.indexOf(magic, offset)
    if (start < 0) break
    let next = buf.indexOf(magic, start + 4)
    while (next > 0) {
      try {
        chunks.push(zlib.zstdDecompressSync(buf.subarray(start, next)))
        offset = next
        break
      } catch {
        next = buf.indexOf(magic, next + 4)
      }
    }
    if (next < 0) {
      chunks.push(zlib.zstdDecompressSync(buf.subarray(start)))
      break
    }
  }
  if (chunks.length === 0) throw new Error('无法解压多帧 zstd 会话文件（缺少 fzstd）')
  return Buffer.concat(chunks).toString('utf8')
}

function escapeRegExpStr(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function copyFileDedup(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  if (fs.existsSync(dst)) {
    try {
      if (fs.statSync(src).size === fs.statSync(dst).size) return false
    } catch {}
  }
  fs.copyFileSync(src, dst)
  return true
}

function copyDirContents(srcDir, dstDir, skipFile) {
  if (!fs.existsSync(srcDir)) return
  fs.mkdirSync(dstDir, { recursive: true })
  for (const e of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (skipFile && e.name === skipFile) continue
    const s = path.join(srcDir, e.name)
    const d = path.join(dstDir, e.name)
    if (e.isDirectory()) copyDirContents(s, d)
    else if (e.isFile()) copyFileDedup(s, d)
  }
}

function isPathInsideDir(filePath, parentDir) {
  if (!filePath || !parentDir) return false
  const rel = path.relative(path.resolve(parentDir), path.resolve(filePath))
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function rewriteStringsRecursive(val, fn) {
  if (typeof val === 'string') return fn(val)
  if (Array.isArray(val)) {
    let changed = false
    const next = val.map((item) => {
      const r = rewriteStringsRecursive(item, fn)
      if (r !== item) changed = true
      return r
    })
    return changed ? next : val
  }
  if (val && typeof val === 'object') {
    let changed = false
    const next = {}
    for (const [k, v] of Object.entries(val)) {
      const r = rewriteStringsRecursive(v, fn)
      if (r !== v) changed = true
      next[k] = r
    }
    return changed ? next : val
  }
  return val
}

function listAvailableWorkspaces(ctx, sessionId = '') {
  const dshHome = getDshHome()
  const out = []
  const wr = ctx && typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : null
  if (wr && typeof wr.list === 'function') {
    for (const ws of wr.list()) {
      if (!ws || !ws.id || !ws.path) continue
      const sids = Array.isArray(ws.sessionIds) ? ws.sessionIds : []
      out.push({
        id: ws.id,
        title: (typeof ws.title === 'string' && ws.title.trim()) ? ws.title.trim() : path.basename(ws.path),
        path: ws.path,
        sessionCount: sids.length,
        hasSession: Boolean(sessionId && sids.includes(sessionId)),
      })
    }
    if (out.length > 0) return out
  }

  const wsJsonPath = path.join(dshHome, 'storages', 'workspace.json')
  if (fs.existsSync(wsJsonPath)) {
    const raw = JSON.parse(fs.readFileSync(wsJsonPath, 'utf8'))
    const ids = Array.isArray(raw?.global?.workspaceIds) ? raw.global.workspaceIds : Object.keys(raw?.tables?.workspaces || {})
    for (const id of ids) {
      const w = raw?.tables?.workspaces?.[id]
      if (!w || !w.path) continue
      const sids = Array.isArray(w.sessionIds) ? w.sessionIds : []
      out.push({
        id,
        title: (typeof w.title === 'string' && w.title.trim()) ? w.title.trim() : path.basename(w.path),
        path: w.path,
        sessionCount: sids.length,
        hasSession: Boolean(sessionId && sids.includes(sessionId)),
      })
    }
  }
  return out
}

function updateWorkspaceJsonFallback(dshHome, sessionId, targetWorkspaceId) {
  const wsJsonPath = path.join(dshHome, 'storages', 'workspace.json')
  if (!fs.existsSync(wsJsonPath)) return false
  const data = JSON.parse(fs.readFileSync(wsJsonPath, 'utf8'))
  const table = data?.tables?.workspaces
  if (!table || !table[targetWorkspaceId]) return false
  const nowIso = new Date().toISOString()
  for (const [id, w] of Object.entries(table)) {
    if (!w || !Array.isArray(w.sessionIds)) continue
    if (id !== targetWorkspaceId && w.sessionIds.includes(sessionId)) {
      w.sessionIds = w.sessionIds.filter((s) => s !== sessionId)
      w.updatedAt = nowIso
    }
  }
  const target = table[targetWorkspaceId]
  const cur = Array.isArray(target.sessionIds) ? target.sessionIds : []
  target.sessionIds = [sessionId, ...cur.filter((s) => s !== sessionId)]
  target.updatedAt = nowIso
  const tmp = `${wsJsonPath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, wsJsonPath)
  return true
}

export async function moveSessionToWorkspace(ctx, { sessionId, targetWorkspaceId, copyReferencedFiles = true }) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }
  if (typeof targetWorkspaceId !== 'string' || !targetWorkspaceId.trim()) {
    const err = new Error('缺少目标工作区 ID')
    err.statusCode = 400
    throw err
  }

  const dshHome = getDshHome()
  const workspaces = listAvailableWorkspaces(ctx, sessionId)
  const targetInfo = workspaces.find((w) => w.id === targetWorkspaceId)
  if (!targetInfo) {
    const err = new Error(`未找到目标工作区：${targetWorkspaceId}`)
    err.statusCode = 404
    throw err
  }
  const targetCwd = path.resolve(targetInfo.path)
  if (!fs.existsSync(targetCwd)) {
    fs.mkdirSync(targetCwd, { recursive: true })
  }

  // 1) Block moving while an agent is actively running; unload idle fiber if mounted
  const agents = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
  const agent = agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  if (agent !== undefined) {
    if (agent.status === 'running') {
      const err = new Error('该对话正在运行中，请等待输出完成或停止后再移动')
      err.statusCode = 409
      throw err
    }
    const fiber = agent.ctx && agent.ctx.fiber
    if (fiber && typeof fiber._unload === 'function') {
      try { await fiber._unload() } catch {}
    }
  }

  const sessionsSvc = ctx && typeof ctx.get === 'function' ? ctx.get('sessions') : null
  const liveEntry = sessionsSvc && sessionsSvc.store && typeof sessionsSvc.store.get === 'function'
    ? sessionsSvc.store.get(sessionId)
    : undefined
  if (liveEntry && typeof liveEntry.detach === 'function') {
    liveEntry.detach()
  }

  // 2) Locate source session directory on disk
  const sp = ctx && typeof ctx.get === 'function' ? ctx.get('sessionPersistence') : null
  let srcDir = resolveLocatedSessionDir(sp, sessionId)
  if (!srcDir || !isSafeSessionDir(srcDir, sessionId, dshHome) || !fs.existsSync(srcDir)) {
    srcDir = null
    const sessionsRoot = path.join(dshHome, 'sessions')
    if (fs.existsSync(sessionsRoot)) {
      for (const proj of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
        if (!proj.isDirectory()) continue
        const cand = path.join(sessionsRoot, proj.name, sessionId)
        if (isSafeSessionDir(cand, sessionId, dshHome) && fs.existsSync(path.join(cand, 'session.v4.jsonl.zstd'))) {
          srcDir = cand
          break
        }
      }
    }
  }
  if (!srcDir) {
    const err = new Error(`未在磁盘找到会话日志：${sessionId}`)
    err.statusCode = 404
    throw err
  }
  const srcZst = path.join(srcDir, 'session.v4.jsonl.zstd')
  if (!fs.existsSync(srcZst)) {
    const err = new Error('仅支持移动 DSH v4 格式的会话日志（未找到 session.v4.jsonl.zstd）')
    err.statusCode = 400
    throw err
  }

  // 3) Read & decompress session header + events
  const rawBuf = fs.readFileSync(srcZst)
  const decTxt = decompressMultiFrameZstd(rawBuf, dshHome)
  const rawLines = decTxt.split(/\r?\n/).filter(Boolean)
  if (rawLines.length === 0) {
    const err = new Error('会话日志为空，无法移动')
    err.statusCode = 500
    throw err
  }
  const parsed = rawLines.map((l) => JSON.parse(l))
  const header = parsed[0]
  if (!header || header.type !== 'session') {
    const err = new Error('会话文件头异常，取消移动')
    err.statusCode = 500
    throw err
  }
  const oldCwd = typeof header.cwd === 'string' && header.cwd ? path.resolve(header.cwd) : ''
  const newPKey = encodeDshProjectKey(targetCwd)
  const dstDir = path.join(dshHome, 'sessions', newPKey, sessionId)
  const sameLocation = path.resolve(srcDir).toLowerCase() === path.resolve(dstDir).toLowerCase()

  if (sameLocation && targetInfo.hasSession) {
    return {
      sessionId,
      alreadyThere: true,
      toWorkspace: { id: targetInfo.id, title: targetInfo.title, path: targetCwd },
      copiedFiles: 0,
      rewrittenPaths: 0,
      liveAttached: true,
    }
  }

  header.cwd = targetCwd
  const events = parsed.slice(1)

  // 4) Optionally copy referenced files from oldCwd into targetCwd\_历史导入\ and rewrite paths
  let copiedFiles = 0
  let rewrittenPaths = 0
  const absMap = new Map()
  const atMap = new Map()
  const shortSid = sessionId.replace(/^(?:import|session)-/, '').slice(0, 8)

  const computeDestForOldFile = (absOldFile) => {
    const relFromOld = path.relative(oldCwd, absOldFile)
    const parts = relFromOld.split(/[\\/]+/).filter(Boolean)
    // Preserve `_历史导入/...` hierarchy cleanly without double nesting
    if (parts[0] === '_历史导入' && parts.length >= 2) {
      return path.join(targetCwd, ...parts)
    }
    return path.join(targetCwd, '_历史导入', `moved_${shortSid}`, ...parts)
  }

  if (copyReferencedFiles && oldCwd && oldCwd.toLowerCase() !== targetCwd.toLowerCase()) {
    const scanStr = (str) => {
      // Relative @refs inside oldCwd
      for (const m of str.matchAll(/@(?:"([^"\r\n]+)"|([^\s"',;<>|()（）\r\n]+))/g)) {
        const tok = m[0]
        const rel = m[1] || m[2]
        if (!rel || atMap.has(tok)) continue
        if (/^[A-Za-z]:[\\/]|^\\\\|^https?:|^deepseek-ai/i.test(rel)) continue
        const resolvedOld = path.resolve(oldCwd, rel)
        if (isPathInsideDir(resolvedOld, oldCwd) && fs.existsSync(resolvedOld) && fs.statSync(resolvedOld).isFile()) {
          const dst = computeDestForOldFile(resolvedOld)
          if (copyFileDedup(resolvedOld, dst)) copiedFiles++
          const newRel = path.relative(targetCwd, dst).replace(/\\/g, '/')
          atMap.set(tok, `@"${newRel}"`)
        }
      }
      // Absolute paths inside oldCwd
      const oldWinPrefix = escapeRegExpStr(oldCwd)
      const oldSlashPrefix = escapeRegExpStr(oldCwd.replace(/\\/g, '/'))
      const absRe = new RegExp(`(?:${oldWinPrefix}|${oldSlashPrefix})(?:\\\\|\\/)[^"'<>|\\r\\n)\`]+`, 'gi')
      for (const m of str.matchAll(absRe)) {
        let cand = m[0].replace(/[.,;!?，。；！？]+$/, '')
        while (cand.endsWith(')') && (cand.match(/\(/g) || []).length < (cand.match(/\)/g) || []).length) {
          cand = cand.slice(0, -1)
        }
        const winCand = cand.replace(/\//g, '\\')
        const k = winCand.toLowerCase()
        if (absMap.has(k)) continue
        if (isPathInsideDir(winCand, oldCwd) && fs.existsSync(winCand) && fs.statSync(winCand).isFile()) {
          const dst = computeDestForOldFile(winCand)
          if (copyFileDedup(winCand, dst)) copiedFiles++
          absMap.set(k, { oldWin: winCand, newWin: dst })
        }
      }
    }

    for (const ev of events) {
      rewriteStringsRecursive(ev, (s) => { scanStr(s); return s })
    }
  }

  const sortedAt = [...atMap.entries()].sort((a, b) => b[0].length - a[0].length)
  const sortedAbs = [...absMap.values()].sort((a, b) => b.oldWin.length - a.oldWin.length)

  const updatedEvents = (sortedAt.length > 0 || sortedAbs.length > 0)
    ? events.map((ev) => rewriteStringsRecursive(ev, (s) => {
      let out = s
      for (const [oldTok, newTok] of sortedAt) {
        if (out.includes(oldTok)) {
          const next = out.split(oldTok).join(newTok)
          if (next !== out) { rewrittenPaths++; out = next }
        }
      }
      for (const { oldWin, newWin } of sortedAbs) {
        const reSlash = new RegExp(escapeRegExpStr(oldWin.replace(/\\/g, '/')), 'gi')
        if (reSlash.test(out)) out = out.replace(reSlash, () => { rewrittenPaths++; return newWin.replace(/\\/g, '/') })
        const reWin = new RegExp(escapeRegExpStr(oldWin), 'gi')
        if (reWin.test(out)) out = out.replace(reWin, () => { rewrittenPaths++; return newWin })
      }
      return out
    }))
    : events

  // 5) Repackage into verified 2-frame checksummed zstd & write atomically to target projectKey dir
  const headerLine = JSON.stringify(header)
  const eventLines = updatedEvents.map((e) => JSON.stringify(e))
  const f1 = zlib.zstdCompressSync(Buffer.from(headerLine + '\n', 'utf8'), ZSTD_CHECKSUM_OPTS)
  const f2 = zlib.zstdCompressSync(Buffer.from(eventLines.join('\n') + '\n', 'utf8'), ZSTD_CHECKSUM_OPTS)
  const zstBuf = Buffer.concat([f1, f2])

  const decF1 = zlib.zstdDecompressSync(zstBuf.subarray(0, f1.length))
  if (decF1.length === 0 || decF1.indexOf(10) !== decF1.length - 1) {
    throw new Error('新会话 Frame #1 校验失败，已中止移动')
  }
  const verifyLines = decompressMultiFrameZstd(zstBuf, dshHome).split(/\r?\n/).filter(Boolean)
  if (verifyLines.length !== 1 + eventLines.length) {
    throw new Error('新会话解压行数校验失败，已中止移动')
  }

  fs.mkdirSync(dstDir, { recursive: true })
  const dstZst = path.join(dstDir, 'session.v4.jsonl.zstd')
  const tmpZst = `${dstZst}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmpZst, zstBuf)
  fs.renameSync(tmpZst, dstZst)

  if (!sameLocation) {
    copyDirContents(srcDir, dstDir, 'session.v4.jsonl.zstd')
    removeDirStrictly(srcDir)
  }

  // Clear stale projcache so cwd / summary rebuilds cleanly
  try {
    const cacheFile = path.join(dshHome, 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
    if (fs.existsSync(cacheFile)) fs.unlinkSync(cacheFile)
  } catch {}

  // 6) Reconcile workspaceRegistry + SQLite session index + UI events
  let liveAttached = false
  let needsReload = false
  const wr = ctx && typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : null
  const sq = ctx && typeof ctx.get === 'function' ? ctx.get('sessionQuery') : null

  if (wr && typeof wr.list === 'function') {
    let targetWsObj = null
    for (const ws of wr.list()) {
      if (!ws) continue
      if (ws.id === targetWorkspaceId) {
        targetWsObj = ws
        continue
      }
      if (Array.isArray(ws.sessionIds) && ws.sessionIds.includes(sessionId) && typeof ws.detachSession === 'function') {
        try { await ws.detachSession(sessionId) } catch {}
      }
    }
    if (sq && typeof sq.listSessions === 'function') {
      try { await sq.listSessions() } catch {}
    }
    if (targetWsObj && typeof targetWsObj.attachSession === 'function') {
      try {
        await targetWsObj.attachSession(sessionId)
        liveAttached = true
      } catch (attachErr) {
        console.warn('[dsh-chatgpt-look] live attachSession fallback to workspace.json:', attachErr)
        updateWorkspaceJsonFallback(dshHome, sessionId, targetWorkspaceId)
        needsReload = true
      }
    } else {
      updateWorkspaceJsonFallback(dshHome, sessionId, targetWorkspaceId)
      needsReload = true
    }
  } else {
    updateWorkspaceJsonFallback(dshHome, sessionId, targetWorkspaceId)
    needsReload = true
  }

  if (sq && typeof sq.listSessions === 'function') {
    try { await sq.listSessions() } catch {}
  }

  return {
    sessionId,
    fromCwd: oldCwd,
    toWorkspace: { id: targetInfo.id, title: targetInfo.title, path: targetCwd },
    copiedFiles,
    rewrittenPaths,
    liveAttached,
    needsReload,
  }
}

// ── Desktop application restart helper ──────────────────────────────────────
let lastRestartScheduledAt = 0

function inspectActiveDesktopTasks(ctx) {
  const activeAgents = []
  let activeJobCount = 0
  try {
    const agentsSvc = typeof ctx.get === 'function' ? ctx.get('agents') : ctx.agents
    const jobsSvc = typeof ctx.get === 'function' ? ctx.get('jobs') : ctx.jobs
    const sessionsSvc = typeof ctx.get === 'function' ? ctx.get('sessions') : ctx.sessions
    const liveAgents = agentsSvc && typeof agentsSvc.list === 'function' ? agentsSvc.list() : []

    const countRunningJobs = (agentId) => {
      if (!jobsSvc || typeof jobsSvc.list !== 'function') return 0
      try {
        const list = jobsSvc.list(agentId)
        if (!Array.isArray(list)) return 0
        return list.filter((j) => j && (j.status === 'running' || j.status === 'stopping')).length
      } catch {
        return 0
      }
    }

    activeJobCount += countRunningJobs(undefined)
    for (const ag of liveAgents) {
      if (!ag) continue
      const isBusy = ag.status === 'running'
        || (Array.isArray(ag.inbox?.nextTurn) && ag.inbox.nextTurn.length > 0)
        || (Array.isArray(ag.inbox?.nextStep) && ag.inbox.nextStep.length > 0)
      if (isBusy) {
        let title = ''
        try {
          const sess = sessionsSvc && typeof sessionsSvc.get === 'function' ? sessionsSvc.get(ag.id) : null
          title = (sess && sess.header && typeof sess.header.title === 'string' && sess.header.title.trim()) || ''
        } catch {}
        activeAgents.push({ id: ag.id, title: title || ag.id })
      }
      activeJobCount += countRunningJobs(ag.id)
    }
  } catch {}
  return {
    activeAgents,
    activeJobCount,
    hasActiveTasks: activeAgents.length > 0 || activeJobCount > 0,
  }
}

export function splitCommandLineArgs(cmdLine) {
  if (typeof cmdLine !== 'string') return []
  const args = []
  let cur = ''
  let inQuotes = false
  let hasToken = false
  for (let i = 0; i < cmdLine.length; i++) {
    const ch = cmdLine[i]
    if (ch === '"') {
      hasToken = true
      if (inQuotes && cmdLine[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (!inQuotes && /\s/.test(ch)) {
      if (hasToken) {
        args.push(cur)
        cur = ''
        hasToken = false
      }
    } else {
      cur += ch
      hasToken = true
    }
  }
  if (hasToken) args.push(cur)
  return args
}

export function extractPreservedLaunchArgs(cmdLine) {
  const tokens = splitCommandLineArgs(cmdLine)
  if (tokens.length <= 1) return []
  const rawArgs = tokens.slice(1)
  const kept = []
  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i]
    if (!arg) continue
    // Drop internal Electron/Chromium child flags if accidentally present
    if (/^--(type|expose-internals|inspect|inspect-brk|mojo-|field-trial|variations-|enable-sandbox|lang=|device-scale-factor=|num-raster-threads=|renderer-client-id=|launch-time-ticks=|metrics-shmem-handle=|service-sandbox-type=|utility-sub-type=)/i.test(arg)) {
      continue
    }
    if (/^\/prefetch:/i.test(arg)) continue
    kept.push(arg)
  }
  return kept
}

function isLikelyDesktopExe(execPath) {
  if (typeof execPath !== 'string' || !execPath.trim()) return false
  const base = path.basename(execPath).toLowerCase()
  if (base === 'node.exe' || base === 'node') return false
  return true
}

function execFileText(file, args, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 512 * 1024 }, (err, stdout) => {
      if (err) reject(err)
      else resolve(String(stdout || ''))
    })
  })
}

async function resolveWin32DesktopTarget() {
  const fallbackExe = isLikelyDesktopExe(process.execPath) ? process.execPath : ''
  const parentPid = Number.isInteger(process.ppid) && process.ppid > 0 ? process.ppid : 0
  let mainPid = parentPid
  let exePath = fallbackExe
  let cmdLine = ''

  try {
    const psLines = [
      "$ProgressPreference = 'SilentlyContinue'",
      `$ppid = ${parentPid}`,
      `$fallback = '${fallbackExe.replace(/'/g, "''")}'`,
      `$parent = if ($ppid -gt 0) { Get-CimInstance Win32_Process -Filter "ProcessId=$ppid" -ErrorAction SilentlyContinue } else { $null }`,
      `if ($parent -and $parent.ExecutablePath -and ($parent.CommandLine -notmatch '--type=' -and $parent.CommandLine -notmatch '--expose-internals')) {`,
      `  $target = $parent`,
      `} elseif ($fallback) {`,
      `  $target = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -eq $fallback -and ($_.CommandLine -notmatch '--type=') -and ($_.CommandLine -notmatch '--expose-internals') } | Select-Object -First 1`,
      `} else { $target = $null }`,
      `if ($target) { [PSCustomObject]@{ pid = [int]$target.ProcessId; exe = [string]$target.ExecutablePath; cmd = [string]$target.CommandLine } | ConvertTo-Json -Compress }`,
    ].join('\n')
    const encoded = Buffer.from(psLines, 'utf16le').toString('base64')
    const out = (await execFileText('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded,
    ], 3500)).trim()
    if (out) {
      const info = JSON.parse(out)
      if (info && typeof info.exe === 'string' && info.exe.trim()) exePath = info.exe.trim()
      if (info && typeof info.pid === 'number' && info.pid > 0) mainPid = info.pid
      if (info && typeof info.cmd === 'string') cmdLine = info.cmd
    }
  } catch {}

  if (!exePath || !fs.existsSync(exePath)) {
    return { supported: false, reason: '未能定位 DeepSeek Harness 桌面可执行文件' }
  }
  const launchArgs = extractPreservedLaunchArgs(cmdLine)
  return {
    supported: true,
    platform: 'win32',
    mainPid,
    hostPid: process.pid,
    exePath,
    launchArgs,
  }
}

export function buildWin32RestartScript({ mainPid, hostPid, exePath, launchArgs }) {
  const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`
  const quoteWinArg = (a) => {
    const s = String(a)
    if (!s || /[\s"]/.test(s)) return `"${s.replace(/"/g, '\\"')}"`
    return s
  }
  const argsArrayExpr = Array.isArray(launchArgs) && launchArgs.length > 0
    ? `@(${launchArgs.map((a) => psQuote(quoteWinArg(a))).join(', ')})`
    : '@()'
  return [
    "$ProgressPreference = 'SilentlyContinue'",
    "$ErrorActionPreference = 'SilentlyContinue'",
    'Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue',
    'Remove-Item Env:DSH_DESKTOP_NODE_EXECUTABLE -ErrorAction SilentlyContinue',
    `$mainPid = ${Number(mainPid) || 0}`,
    `$hostPid = ${Number(hostPid) || 0}`,
    `$exePath = ${psQuote(exePath)}`,
    `$launchArgs = ${argsArrayExpr}`,
    'Start-Sleep -Milliseconds 350',
    '$all = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue',
    '$killIds = New-Object System.Collections.Generic.HashSet[int]',
    'if ($mainPid -gt 0 -and $mainPid -ne $PID) { [void]$killIds.Add($mainPid) }',
    'if ($hostPid -gt 0 -and $hostPid -ne $PID) { [void]$killIds.Add($hostPid) }',
    'foreach ($p in $all) {',
    '  $id = [int]$p.ProcessId',
    '  if ($id -eq $PID) { continue }',
    '  if ($p.ExecutablePath -and ($p.ExecutablePath -ieq $exePath)) { [void]$killIds.Add($id) }',
    '  elseif (($mainPid -gt 0 -and [int]$p.ParentProcessId -eq $mainPid) -or ($hostPid -gt 0 -and [int]$p.ParentProcessId -eq $hostPid)) { [void]$killIds.Add($id) }',
    '}',
    'if ($mainPid -gt 0 -and $mainPid -ne $PID) { Stop-Process -Id $mainPid -Force -ErrorAction SilentlyContinue }',
    'Start-Sleep -Milliseconds 250',
    'foreach ($id in $killIds) {',
    '  if ($id -ne $PID) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }',
    '}',
    '$deadline = (Get-Date).AddSeconds(10)',
    'while ((Get-Date) -lt $deadline) {',
    '  $rem = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessId -ne $PID -and $_.ExecutablePath -and ($_.ExecutablePath -ieq $exePath) })',
    '  if ($rem.Count -eq 0) { break }',
    '  foreach ($r in $rem) { Stop-Process -Id ([int]$r.ProcessId) -Force -ErrorAction SilentlyContinue }',
    '  Start-Sleep -Milliseconds 200',
    '}',
    'Start-Sleep -Milliseconds 400',
    'if ($launchArgs.Count -gt 0) {',
    '  Start-Process -FilePath $exePath -ArgumentList $launchArgs',
    '} else {',
    '  Start-Process -FilePath $exePath',
    '}',
  ].join('\n')
}

function makeCleanRestartEnv() {
  const cleanEnv = { ...process.env }
  delete cleanEnv.ELECTRON_RUN_AS_NODE
  delete cleanEnv.DSH_DESKTOP_NODE_EXECUTABLE
  return cleanEnv
}

async function scheduleDesktopRestart() {
  const now = Date.now()
  if (now - lastRestartScheduledAt < 5000) {
    return { alreadyScheduled: true, platform: process.platform }
  }

  if (process.platform === 'win32') {
    const target = await resolveWin32DesktopTarget()
    if (!target.supported) {
      const err = new Error(target.reason || '当前非桌面端运行模式，无法自动重启')
      err.statusCode = 400
      throw err
    }
    const script = buildWin32RestartScript(target)
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    lastRestartScheduledAt = now
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      {
        env: makeCleanRestartEnv(),
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
      },
    )
    child.unref()
    return { alreadyScheduled: false, platform: 'win32', exePath: target.exePath, preservedArgs: target.launchArgs.length }
  }

  if (process.platform === 'darwin') {
    if (!isLikelyDesktopExe(process.execPath)) {
      const err = new Error('当前非桌面端运行模式，无法自动重启')
      err.statusCode = 400
      throw err
    }
    const mainPid = Number.isInteger(process.ppid) && process.ppid > 0 ? process.ppid : 0
    const appIdx = process.execPath.indexOf('.app/')
    const appBundle = appIdx > 0 ? process.execPath.slice(0, appIdx + 4) : ''
    const relaunchCmd = appBundle
      ? `open -n "${appBundle.replace(/"/g, '\\"')}"`
      : `"${process.execPath.replace(/"/g, '\\"')}" >/dev/null 2>&1 &`
    const shScript = [
      'unset ELECTRON_RUN_AS_NODE DSH_DESKTOP_NODE_EXECUTABLE',
      'sleep 0.35',
      mainPid > 0 ? `kill -TERM ${mainPid} 2>/dev/null || true` : ':',
      mainPid > 0 ? `i=0; while kill -0 ${mainPid} 2>/dev/null && [ $i -lt 40 ]; do sleep 0.2; i=$((i+1)); done` : ':',
      mainPid > 0 ? `kill -KILL ${mainPid} 2>/dev/null || true` : ':',
      'sleep 0.4',
      relaunchCmd,
    ].join('; ')
    lastRestartScheduledAt = now
    const child = spawn('/bin/sh', ['-c', shScript], {
      env: makeCleanRestartEnv(),
      detached: true,
      stdio: 'ignore',
    })
    child.unref()
    return { alreadyScheduled: false, platform: 'darwin' }
  }

  if (!isLikelyDesktopExe(process.execPath)) {
    const err = new Error('当前非桌面端运行模式，无法自动重启')
    err.statusCode = 400
    throw err
  }
  const mainPid = Number.isInteger(process.ppid) && process.ppid > 0 ? process.ppid : 0
  const shScript = [
    'unset ELECTRON_RUN_AS_NODE DSH_DESKTOP_NODE_EXECUTABLE',
    'sleep 0.35',
    mainPid > 0 ? `kill -TERM ${mainPid} 2>/dev/null || true` : ':',
    mainPid > 0 ? `i=0; while kill -0 ${mainPid} 2>/dev/null && [ $i -lt 40 ]; do sleep 0.2; i=$((i+1)); done` : ':',
    mainPid > 0 ? `kill -KILL ${mainPid} 2>/dev/null || true` : ':',
    'sleep 0.4',
    `nohup "${process.execPath.replace(/"/g, '\\"')}" >/dev/null 2>&1 &`,
  ].join('; ')
  lastRestartScheduledAt = now
  const child = spawn('/bin/sh', ['-c', shScript], {
    env: makeCleanRestartEnv(),
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  return { alreadyScheduled: false, platform: process.platform }
}

// ── Session Handoff summary builder ─────────────────────────────────────────
function extractTextFromEventContent(content) {
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    const parts = []
    for (const part of content) {
      if (typeof part === 'string') {
        if (part.trim()) parts.push(part.trim())
      } else if (part && typeof part === 'object') {
        if (part.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
          parts.push(part.text.trim())
        } else if (part.type === 'file' && typeof part.path === 'string') {
          parts.push(`[文件: ${part.path}]`)
        } else if (part.type === 'image') {
          parts.push('[图片]')
        }
      }
    }
    return parts.join('\n').trim()
  }
  if (content && typeof content === 'object' && typeof content.text === 'string') {
    return content.text.trim()
  }
  return ''
}

function compactHandoffSnippet(text, maxChars) {
  const cleaned = String(text || '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxChars) return cleaned
  const head = Math.max(80, Math.floor(maxChars * 0.62))
  const tail = Math.max(40, maxChars - head - 12)
  return `${cleaned.slice(0, head).trim()}\n……（已精简）……\n${cleaned.slice(cleaned.length - tail).trim()}`
}

function collectExistingWorkspaceFiles(texts, cwd) {
  if (!cwd || !fs.existsSync(cwd)) return []
  const found = new Set()
  const extRe = /\.(?:md|txt|json|yml|yaml|js|mjs|cjs|ts|tsx|py|ps1|cmd|bat|html|css|docx|xlsx|pdf|png|jpg|jpeg|webp)$/i
  const pathPattern = /(?:[A-Za-z]:[\\/][^\s"'`<>|)\]]+|@[^\s"'`<>|)\]]+)/g

  for (const txt of texts) {
    if (typeof txt !== 'string' || !txt) continue
    const matches = txt.match(pathPattern)
    if (!matches) continue
    for (let raw of matches) {
      raw = raw.replace(/[.,;:!?。，；：！？]+$/, '')
      let candidate = raw.startsWith('@') ? raw.slice(1) : raw
      if (!candidate || candidate.length > 260) continue
      if (!path.isAbsolute(candidate)) candidate = path.resolve(cwd, candidate)
      else candidate = path.resolve(candidate)
      if (!extRe.test(candidate)) continue
      if (!isPathInsideDir(candidate, cwd)) continue
      if (path.basename(candidate).toLowerCase() === 'agents.md') continue
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          found.add(path.relative(cwd, candidate).replace(/\\/g, '/'))
          if (found.size >= 8) return Array.from(found)
        }
      } catch {}
    }
  }
  return Array.from(found)
}

export function buildHandoffPrompt({
  sessionTitle,
  workspaceTitle,
  cwd,
  hasAgentsMd,
  focusNote,
  turns,
  referencedFiles,
}) {
  const lines = []
  const safeTitle = sessionTitle || '未命名对话'
  const safeWs = workspaceTitle || (cwd ? path.basename(cwd) : '当前工作区')
  lines.push(`【会话交接】承接旧对话「${safeTitle}」（工作区：${safeWs}）`)
  lines.push('')

  const trimmedFocus = typeof focusNote === 'string' ? focusNote.trim() : ''
  if (trimmedFocus) {
    lines.push('## 本次接续目标与待办')
    lines.push(trimmedFocus)
    lines.push('')
  }

  lines.push('## 工作区与参考档案')
  if (cwd) lines.push(`- 工作区路径：\`${cwd}\``)
  if (hasAgentsMd) {
    lines.push('- 工作区记忆档案：`AGENTS.md`（请结合当前工作区 `AGENTS.md` 中的最新进度与红线继续推进）')
  }
  if (Array.isArray(referencedFiles) && referencedFiles.length > 0) {
    lines.push(`- 旧对话关联文件：${referencedFiles.map((f) => `\`${f}\``).join('、')}`)
  }
  lines.push('')

  if (Array.isArray(turns) && turns.length > 0) {
    lines.push('## 上一阶段脉络与结论摘录')
    const picked = []
    if (turns.length <= 5) {
      for (const t of turns) picked.push(t)
    } else {
      picked.push({ ...turns[0], tag: '起始背景' })
      for (const t of turns.slice(-4)) picked.push(t)
    }

    let budget = 2200
    for (let i = 0; i < picked.length && budget > 120; i++) {
      const item = picked[i]
      const label = item.tag || `第 ${item.index} 轮`
      const uBudget = Math.min(260, Math.floor(budget * 0.35))
      const aBudget = Math.min(480, Math.floor(budget * 0.65))
      const uSnap = compactHandoffSnippet(item.user, uBudget)
      const aSnap = compactHandoffSnippet(item.assistant, aBudget)
      if (!uSnap && !aSnap) continue
      const block = [`### ${label}`]
      if (uSnap) block.push(`- 用户：${uSnap.replace(/\n+/g, ' ')}`)
      if (aSnap) block.push(`- 结论：${aSnap.replace(/\n+/g, '\n  ')}`)
      const blockText = block.join('\n')
      lines.push(blockText)
      budget -= blockText.length
    }
    lines.push('')
  }

  lines.push(
    trimmedFocus
      ? '请先基于以上交接上下文与工作区档案对齐状态，直接开始处理「本次接续目标与待办」（无需复述历史）。'
      : '请先基于以上交接上下文与工作区档案对齐当前进度，简明确认待办事项后等待我发出具体指令。',
  )
  return lines.join('\n')
}

export async function prepareSessionHandoff(ctx, { sessionId, focusNote = '' }) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }

  const dshHome = getDshHome()
  const workspaces = listAvailableWorkspaces(ctx, sessionId)
  const ownerWs = workspaces.find((w) => w.hasSession) || null

  const agents = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
  const agent = agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  const isRunning = Boolean(agent && agent.status === 'running')

  // Locate session.v4.jsonl.zstd on disk
  const sp = ctx && typeof ctx.get === 'function' ? ctx.get('sessionPersistence') : null
  let srcDir = resolveLocatedSessionDir(sp, sessionId)
  if (!srcDir || !isSafeSessionDir(srcDir, sessionId, dshHome) || !fs.existsSync(srcDir)) {
    srcDir = null
    const sessionsRoot = path.join(dshHome, 'sessions')
    if (fs.existsSync(sessionsRoot)) {
      for (const proj of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
        if (!proj.isDirectory()) continue
        const cand = path.join(sessionsRoot, proj.name, sessionId)
        if (isSafeSessionDir(cand, sessionId, dshHome) && fs.existsSync(path.join(cand, 'session.v4.jsonl.zstd'))) {
          srcDir = cand
          break
        }
      }
    }
  }

  let headerCwd = ownerWs ? ownerWs.path : ''
  let sessionTitle = ''
  const turns = []
  const rawTextsForFiles = []

  if (srcDir) {
    const srcZst = path.join(srcDir, 'session.v4.jsonl.zstd')
    if (fs.existsSync(srcZst)) {
      const rawBuf = fs.readFileSync(srcZst)
      const decTxt = decompressMultiFrameZstd(rawBuf, dshHome)
      const rawLines = decTxt.split(/\r?\n/).filter(Boolean)
      const events = []
      for (const line of rawLines) {
        try { events.push(JSON.parse(line)) } catch {}
      }

      if (events[0] && events[0].type === 'session' && typeof events[0].cwd === 'string' && events[0].cwd) {
        headerCwd = events[0].cwd
      }

      // Collect replaced/pruned seq ranges via surfaceOp: replace
      const replacedSeqs = new Set()
      for (const ev of events) {
        if (!ev || typeof ev !== 'object') continue
        const evTitle = (ev.data && typeof ev.data.title === 'string' && ev.data.title.trim())
          || (typeof ev.title === 'string' && ev.title.trim())
          || ''
        if (ev.type === 'session/title' && evTitle) {
          sessionTitle = evTitle
        } else if (ev.type === 'session/summary' && evTitle && !sessionTitle) {
          sessionTitle = evTitle
        }
        const op = ev.surfaceOp
        if (op && typeof op === 'object' && op.op === 'replace' && typeof op.startSeq === 'number' && typeof op.endSeq === 'number') {
          for (let s = op.startSeq; s <= op.endSeq; s++) replacedSeqs.add(s)
        }
      }

      // Also skip visually deleted records from deleted store
      const deletedRec = loadDeletedStore().sessions[sessionId] || null
      const deletedUserSeqs = new Set(
        Array.isArray(deletedRec?.users) ? deletedRec.users.map((u) => u && u.seq).filter((n) => typeof n === 'number') : [],
      )

      let curTurn = null
      let turnIndex = 0
      for (const ev of events) {
        if (!ev || typeof ev !== 'object') continue
        if (typeof ev.seq === 'number' && replacedSeqs.has(ev.seq)) continue
        if (ev.type === 'user/message') {
          if (typeof ev.seq === 'number' && deletedUserSeqs.has(ev.seq)) continue
          const rawContent = ev.data?.message?.content ?? ev.data?.content ?? ev.content ?? ev.message?.content ?? ev.text
          const txt = extractTextFromEventContent(rawContent)
          if (!txt || txt === DELETED_STUB_TEXT) continue
          rawTextsForFiles.push(txt)
          turnIndex++
          curTurn = { index: turnIndex, user: txt, assistant: '' }
          turns.push(curTurn)
        } else if (ev.type === 'assistant/message') {
          const rawContent = ev.data?.message?.content ?? ev.data?.content ?? ev.content ?? ev.message?.content ?? ev.text
          const txt = extractTextFromEventContent(rawContent)
          if (!txt || txt === DELETED_STUB_TEXT) continue
          rawTextsForFiles.push(txt)
          if (!curTurn) {
            turnIndex++
            curTurn = { index: turnIndex, user: '', assistant: txt }
            turns.push(curTurn)
          } else {
            // Keep the latest substantive assistant text for this turn (or append concise steps)
            curTurn.assistant = txt
          }
        }
      }
    }
  }

  const resolvedCwd = headerCwd ? path.resolve(headerCwd) : ''
  const matchedWs = ownerWs || workspaces.find((w) => resolvedCwd && path.resolve(w.path).toLowerCase() === resolvedCwd.toLowerCase()) || null
  const hasAgentsMd = Boolean(resolvedCwd && fs.existsSync(path.join(resolvedCwd, 'AGENTS.md')))
  const referencedFiles = collectExistingWorkspaceFiles(rawTextsForFiles.slice(-24), resolvedCwd)
  const effectiveTitle = sessionTitle || (turns[0]?.user ? compactHandoffSnippet(turns[0].user, 40).replace(/\n+/g, ' ') : sessionId)

  const handoffPrompt = buildHandoffPrompt({
    sessionTitle: effectiveTitle,
    workspaceTitle: matchedWs ? matchedWs.title : (resolvedCwd ? path.basename(resolvedCwd) : ''),
    cwd: resolvedCwd,
    hasAgentsMd,
    focusNote,
    turns,
    referencedFiles,
  })

  return {
    sourceSessionId: sessionId,
    sessionTitle: effectiveTitle,
    workspaceId: matchedWs ? matchedWs.id : '',
    workspaceTitle: matchedWs ? matchedWs.title : (resolvedCwd ? path.basename(resolvedCwd) : ''),
    cwd: resolvedCwd,
    hasAgentsMd,
    isRunning,
    turnCount: turns.length,
    referencedFiles,
    handoffPrompt,
  }
}

// ── DSH Route Admission Helper (DSH >= 0.2.3 auth:'required' + legacy gate) ─
export function admissionFacts(req) {
  const host = (req && req.headers && req.headers.host) || 'localhost'
  const scheme = req && req.socket && req.socket.encrypted === true ? 'https' : 'http'
  let url
  try {
    url = new URL((req && req.url) || '/', `${scheme}://${host}`).href
  } catch {
    url = `${scheme}://localhost/`
  }
  return {
    method: (req && req.method) || 'GET',
    headers: (req && req.headers) || {},
    socket: req && req.socket,
    url,
  }
}

export function checkRouteAdmission(req, gateCtx, fallbackCtx) {
  const hostCtx = gateCtx || fallbackCtx
  if (!hostCtx || typeof hostCtx.get !== 'function') return null
  const connection = hostCtx.get('connection')
  if (connection === undefined) {
    // Fail closed when host exposes connection service lazily or during disposal,
    // except in minimal unit-test mocks where no connection service is expected.
    return null
  }
  if (typeof connection.requestRejection === 'function') {
    try {
      const rejection = connection.requestRejection(req)
      if (typeof rejection === 'number') return rejection
      return null
    } catch {
      return 403
    }
  }
  if (typeof connection.admit === 'function') {
    // Only invoke connection.admit when gateCtx (which declares connection.authentication) is ready;
    // otherwise on DSH >= 0.2.3 webServer's native `auth: 'required'` already enforced authorization.
    if (!gateCtx) return null
    try {
      const answer = connection.admit(admissionFacts(req))
      if (answer && typeof answer.rejection === 'number') return answer.rejection
      if (answer === undefined) return 403
      return null
    } catch {
      return 403
    }
  }
  return null
}

function sendAdmissionRejection(res, status) {
  res.writeHead(status, JSON_HEADERS)
  res.end(JSON.stringify({
    ok: false,
    error: status === 401
      ? 'Authentication required'
      : status === 503
        ? 'Host connection service unavailable'
        : 'Request denied by DSH route admission',
  }))
}

export function apply(ctx) {
  let gateCtx
  ctx.inject(['connection', 'connection.authentication'], (loginCtx) => {
    gateCtx = loginCtx
    return () => {
      if (gateCtx === loginCtx) gateCtx = undefined
    }
  })

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const disposers = []
      const disposeAll = () => { for (const d of disposers.splice(0).reverse()) d() }

      const registerAdmittedRoute = (route) => {
        const innerHandler = route.handler
        const wrapped = {
          ...route,
          auth: 'required',
          handler: async (req, res) => {
            const rejectedStatus = checkRouteAdmission(req, gateCtx, ctx)
            if (typeof rejectedStatus === 'number') {
              sendAdmissionRejection(res, rejectedStatus)
              return
            }
            return innerHandler(req, res)
          },
        }
        disposers.push(webCtx.webServer.register(wrapped))
      }

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/open-external',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const target = normalizeTargetPath(body.path, body.cwd)
            if (!target) {
              res.writeHead(400, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: 'Missing or invalid path' }))
              return
            }
            if (!fs.existsSync(target)) {
              res.writeHead(404, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: `File not found: ${target}` }))
              return
            }
            openWithSystemDefault(target)
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, path: target }))
          } catch (err) {
            res.writeHead(500, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/deleted',
        handler: async (req, res) => {
          if (req.method !== 'GET') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const store = loadDeletedStore()
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, sessions: store.sessions }))
          } catch (err) {
            res.writeHead(500, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/delete-message',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const kind = body.kind === 'user' || body.kind === 'assistant' ? body.kind : null
            if (!sessionId || !kind) {
              res.writeHead(400, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: 'Missing sessionId or valid kind (user|assistant)' }))
              return
            }
            const params = {
              sessionId,
              kind,
              ...(typeof body.turn === 'number' ? { turn: body.turn } : {}),
              ...(typeof body.seq === 'number' ? { seq: body.seq } : {}),
              ...(typeof body.nodeKey === 'string' && body.nodeKey ? { nodeKey: body.nodeKey } : {}),
              ...(typeof body.messageId === 'string' && body.messageId ? { messageId: body.messageId } : {}),
            }

            // 1) Persist visual deletion marker first (always succeeds & survives restarts)
            const sessionRecord = recordDeletion(params)

            // 2) Prune from LLM context via native append-only surfaceOp: replace (best-effort, never crashes)
            let contextResult = { pruned: false, reason: 'skipped' }
            try {
              contextResult = await pruneContextInSession(ctx, params)
            } catch (pruneErr) {
              console.warn('[dsh-chatgpt-look] context prune warning:', pruneErr)
              contextResult = { pruned: false, reason: String((pruneErr && pruneErr.message) || pruneErr) }
            }

            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, sessionRecord, context: contextResult }))
          } catch (err) {
            res.writeHead(500, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/purge-session',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            if (!sessionId) {
              res.writeHead(400, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: 'Missing sessionId' }))
              return
            }
            const result = await purgeArchivedSession(ctx, sessionId)
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, ...result }))
          } catch (err) {
            const code = typeof err?.statusCode === 'number' ? err.statusCode : 500
            res.writeHead(code, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/workspaces',
        handler: async (req, res) => {
          if (req.method !== 'GET') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const urlObj = new URL(req.url || '/api-chatgpt-look/workspaces', 'http://localhost')
            const sessionId = (urlObj.searchParams.get('sessionId') || '').trim()
            const workspaces = listAvailableWorkspaces(ctx, sessionId)
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, workspaces }))
          } catch (err) {
            res.writeHead(500, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/move-session',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const targetWorkspaceId = typeof body.targetWorkspaceId === 'string' ? body.targetWorkspaceId.trim() : ''
            const copyReferencedFiles = body.copyReferencedFiles !== false
            if (!sessionId || !targetWorkspaceId) {
              res.writeHead(400, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: 'Missing sessionId or targetWorkspaceId' }))
              return
            }
            const result = await moveSessionToWorkspace(ctx, { sessionId, targetWorkspaceId, copyReferencedFiles })
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, ...result }))
          } catch (err) {
            const code = typeof err?.statusCode === 'number' ? err.statusCode : 500
            res.writeHead(code, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/prepare-handoff',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const focusNote = typeof body.focusNote === 'string' ? body.focusNote : ''
            if (!sessionId) {
              res.writeHead(400, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: 'Missing sessionId' }))
              return
            }
            const result = await prepareSessionHandoff(ctx, { sessionId, focusNote })
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, ...result }))
          } catch (err) {
            const code = typeof err?.statusCode === 'number' ? err.statusCode : 500
            res.writeHead(code, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/config',
        handler: async (req, res) => {
          if (req.method === 'GET') {
            try {
              const config = loadConfigStore()
              res.writeHead(200, JSON_HEADERS)
              res.end(JSON.stringify({ ok: true, config }))
            } catch (err) {
              res.writeHead(500, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
            }
            return
          }
          if (req.method === 'POST') {
            try {
              const body = await readJsonBody(req)
              const payload = body && typeof body === 'object' && body.config && typeof body.config === 'object'
                ? body.config
                : body
              const config = saveConfigStore(payload)
              res.writeHead(200, JSON_HEADERS)
              res.end(JSON.stringify({ ok: true, config }))
            } catch (err) {
              res.writeHead(500, JSON_HEADERS)
              res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
            }
            return
          }
          res.writeHead(405, JSON_HEADERS)
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/restart-status',
        handler: async (req, res) => {
          if (req.method !== 'GET') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const tasks = inspectActiveDesktopTasks(ctx)
            const supported = isLikelyDesktopExe(process.execPath)
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({
              ok: true,
              supported,
              platform: process.platform,
              ...tasks,
            }))
          } catch (err) {
            res.writeHead(500, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/restart-app',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
            return
          }
          try {
            const body = await readJsonBody(req)
            const force = body && body.force === true
            const tasks = inspectActiveDesktopTasks(ctx)
            if (tasks.hasActiveTasks && !force) {
              res.writeHead(409, JSON_HEADERS)
              res.end(JSON.stringify({
                ok: false,
                code: 'ACTIVE_TASKS',
                ...tasks,
                error: '当前有正在运行中的对话或后台任务，确认强制重启后再继续',
              }))
              return
            }
            const result = await scheduleDesktopRestart()
            res.writeHead(200, JSON_HEADERS)
            res.end(JSON.stringify({ ok: true, ...result }))
          } catch (err) {
            const code = typeof err?.statusCode === 'number' ? err.statusCode : 500
            res.writeHead(code, JSON_HEADERS)
            res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
          }
        },
      })

      return disposeAll
    })
  })
}
