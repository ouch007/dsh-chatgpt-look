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
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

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
      messageActions: {
        enabled: true,
        hideFeedbackButtons: true,
        deleteUserMessage: true,
        deleteAssistantMessage: true,
        confirmBeforeDelete: true,
      },
      archivedPurgeMenu: true,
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
        sidebarHeaderFontSize: 14,
      },
      layout: {
        contentWidthMode: 'fixed',
        contentWidth: 1400,
        paragraphTop: 20,
        paragraphBottom: 4,
        headingTop: 24,
        headingBottom: 8,
        listIndent: 33,
        messageGap: 12,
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
  const rma = rf.messageActions && typeof rf.messageActions === 'object' ? rf.messageActions : {}
  const ra = raw.appearance && typeof raw.appearance === 'object' ? raw.appearance : {}
  const rt = ra.typography && typeof ra.typography === 'object' ? ra.typography : {}
  const rl = ra.layout && typeof ra.layout === 'object' ? ra.layout : {}
  const rc = ra.colors && typeof ra.colors === 'object' ? ra.colors : {}

  const widthMode = rl.contentWidthMode === 'full' || rl.contentWidthMode === 'native' || rl.contentWidthMode === 'fixed'
    ? rl.contentWidthMode
    : d.appearance.layout.contentWidthMode

  return {
    version: 1,
    features: {
      ctrlClickOpenExternal: pickBool(rf.ctrlClickOpenExternal, d.features.ctrlClickOpenExternal),
      messageActions: {
        enabled: pickBool(rma.enabled, d.features.messageActions.enabled),
        hideFeedbackButtons: pickBool(rma.hideFeedbackButtons, d.features.messageActions.hideFeedbackButtons),
        deleteUserMessage: pickBool(rma.deleteUserMessage, d.features.messageActions.deleteUserMessage),
        deleteAssistantMessage: pickBool(rma.deleteAssistantMessage, d.features.messageActions.deleteAssistantMessage),
        confirmBeforeDelete: pickBool(rma.confirmBeforeDelete, d.features.messageActions.confirmBeforeDelete),
      },
      archivedPurgeMenu: pickBool(rf.archivedPurgeMenu, d.features.archivedPurgeMenu),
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
        sidebarHeaderFontSize: clampNum(rt.sidebarHeaderFontSize, 11, 20, d.appearance.typography.sidebarHeaderFontSize),
      },
      layout: {
        contentWidthMode: widthMode,
        contentWidth: clampNum(rl.contentWidth, 720, 2400, d.appearance.layout.contentWidth),
        paragraphTop: clampNum(rl.paragraphTop, 2, 44, d.appearance.layout.paragraphTop),
        paragraphBottom: clampNum(rl.paragraphBottom, 0, 28, d.appearance.layout.paragraphBottom),
        headingTop: clampNum(rl.headingTop, 6, 48, d.appearance.layout.headingTop),
        headingBottom: clampNum(rl.headingBottom, 0, 28, d.appearance.layout.headingBottom),
        listIndent: clampNum(rl.listIndent, 14, 52, d.appearance.layout.listIndent),
        messageGap: clampNum(rl.messageGap, 0, 44, d.appearance.layout.messageGap),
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

export function apply(ctx) {
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const disposers = []
      const disposeAll = () => { for (const d of disposers.splice(0).reverse()) d() }

      disposers.push(webCtx.webServer.register({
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
      }))

      disposers.push(webCtx.webServer.register({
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
      }))

      disposers.push(webCtx.webServer.register({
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
      }))

      disposers.push(webCtx.webServer.register({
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
      }))

      disposers.push(webCtx.webServer.register({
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
      }))

      return disposeAll
    })
  })
}
