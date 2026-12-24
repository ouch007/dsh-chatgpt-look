/**
 * Host half of the ChatGPT-look bundle.
 *
 * Provides lightweight authenticated routes on the DSH webServer:
 *   1. GET  /api-chatgpt-look/deleted
 *      Returns persisted hidden/deleted message records per session.
 *   2. POST /api-chatgpt-look/delete-message
 *      Records a deleted user prompt or assistant reply (persisted locally) AND
 *      prunes it from the model-visible context using DSH's native append-only
 *      `surfaceOp: { op: 'replace', startSeq, endSeq }` mechanism (zero log
 *      rewriting, safe on both live and cold sessions).
 *   3. POST /api-chatgpt-look/truncate-from-turn
 *      Truncates a conversation from a target user turn onward for in-place
 *      prompt editing & resending.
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
 *      true-moves exclusive referenced workspace files/images while keeping
 *      shared/protected files in place, rewrites links, repackages into verified
 *      2-frame checksummed zstd, moves the session directory, and reconciles
 *      workspaceRegistry / workspace.json and SQLite search index.
 *   8. POST /api-chatgpt-look/prepare-handoff
 *      Reads clean session metadata (cwd, title, turnCount, latestSeq, AGENTS.md)
 *      via multi-frame zstd decompression so the client can stream a handoff card
 *      and open a fresh session seamlessly.
 *   9. POST /api-chatgpt-look/export-handoff-archive
 *      Exports the full zero-truncation text-only conversation archive (.md) into
 *      `<workspace>/.dsh-handoff-archive/` excluding handoff extraction turns and
 *      deleted messages.
 *
 * All routes enforce DSH host route admission (`auth: 'required'` on DSH
 * >= 0.2.3 plus `connection.requestRejection` / `connection.admit` fallback).
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createRequire } from 'node:module'

const _require = createRequire(import.meta.url)
const ZSTD_CHECKSUM_OPTS = { params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 } }

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' }
const MAX_BODY_BYTES = 64 * 1024
const CONFIG_MAX_BODY_BYTES = 512 * 1024
const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
const DELETED_STUB_TEXT = '[deleted]'
const SURFACE_EVENT_TYPES = new Set([
  'system/message',
  'developer/message',
  'user/message',
  'assistant/message',
  'tool/result',
])

function makeTmpPath(filePath) {
  return `${filePath}.tmp.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}`
}

function writeTextAtomic(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = makeTmpPath(filePath)
  try {
    fs.writeFileSync(tmp, text, 'utf8')
    fs.renameSync(tmp, filePath)
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp) } catch {}
    throw err
  }
}

function writeJsonAtomic(filePath, data) {
  writeTextAtomic(filePath, JSON.stringify(data, null, 2) + '\n')
}

function writeBufAtomic(filePath, buf) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = makeTmpPath(filePath)
  try {
    fs.writeFileSync(tmp, buf)
    fs.renameSync(tmp, filePath)
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp) } catch {}
    throw err
  }
}

function clearSessionProjCacheFile(dshHome, sessionId) {
  try {
    const cacheFile = path.join(dshHome, 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
    if (fs.existsSync(cacheFile)) {
      fs.unlinkSync(cacheFile)
      return true
    }
  } catch {}
  return false
}

function readLiveSessionEvents(liveSession) {
  const allEvents = []
  const total = typeof liveSession.length === 'number' ? liveSession.length : (liveSession.log?.length ?? 0)
  for (let i = 0; i < total; i++) {
    const ev = typeof liveSession.eventAt === 'function' ? liveSession.eventAt(i) : liveSession.log?.[i]
    if (ev) allEvents.push(ev)
  }
  return allEvents
}

function computeNextSeq(events) {
  let maxSeq = -1
  for (const ev of events) {
    if (ev && typeof ev.seq === 'number' && ev.seq > maxSeq) maxSeq = ev.seq
  }
  return Math.max(events.length, maxSeq + 1)
}

function sendJson(res, status, data) {
  res.writeHead(status, JSON_HEADERS)
  res.end(JSON.stringify(data))
}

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

export const DEFAULT_HANDOFF_TEMPLATES = Object.freeze({
  creativeExtract: [
    '请基于截至目前的全部对话，整理一份【创意交接卡】，用于带入新对话窗口无缝续接。',
    '',
    '【核心规则】',
    '1. 禁止干瘪的公文式概括：不要把具体的审美、视角、画面感或思路压成“高级、有创意、有深度”等空洞形容词。',
    '2. 禁止替我拍板：对话中我未明确确认的想法，不得强行总结为“已定方案”，必须如实保留其开放性。',
    '3. 精准留白：只提取有价值的信息，不要编造未聊过的内容；直接输出交接卡正文，不加任何开场白或结束语。',
    '4. 忽略交接元噪音：若对话末尾存在此前发送过的交接提炼指令、预览重试或服务重启系统提示，请完全忽略，只提炼真实创作讨论内容。',
    '',
    '请按以下 5 个板块输出（某板块若对话未涉及，简要标注“暂无”即可）：',
    '',
    '## 1. 任务背景与前置边界',
    '我们在做什么、面向什么对象/媒介，以及已提到的硬性约束（如时长、预算、篇幅、平台特性、甲方诉求、工具限制等）。',
    '',
    '## 2. 审美调性与核心感觉',
    '用具体、可感知的语言描述目前探索出的风格质感、情绪节奏、视觉/语言气质或思辨切口（我们在找什么“味道”）。',
    '',
    '## 3. 高光原摘锚点（一字不改）',
    '从对话中**原样摘录 2～4 处最对味、最具代表性的原始片段**（可以是金句、画面/镜头描述、核心洞察、跑出好效果的提示词配方、精妙观点或结构片段），用于给新窗口校准水准，每段后可附一句话点明其价值。',
    '',
    '## 4. 方案状态分层',
    '- **已锁定的共识**：仅限我明确认可或反复推进的核心设定/结构/方向（若仍在发散期则如实写“尚未锁定”）。',
    '- **开放备选池**：保留碰撞过、有潜力但尚未拍板的创意方向、意象、视角、备选结构或假设，保持开放状态，不要擅自合并删减。',
    '- **明确雷区与排除项**：我明确否决、反感或与当前方向明显冲突的套路、风格、表达或做法。',
    '',
    '## 5. 当前焦点与下一步切口',
    '我们刚刚推进到哪一步、正在纠结什么具体卡点，以及最自然可以继续深入的 1～2 个方向。',
  ].join('\n'),
  creativeWrapper: [
    '这是一份从上一阶段带过来的【创意交接卡】，请你完整吸收后再接棒：',
    '1. 以「高光原摘锚点」和「审美调性」校准你的表达质感、洞察深度与风格水准，不要滑回模板化套话；',
    '2. 尊重「开放备选池」的未定稿状态，不要擅自替我定论，同时严守「明确雷区」；',
    '3. 请仅用 3～5 句话简短确认你已接住当前调性与焦点，不要提前长篇扩写，等我下达具体指令。',
    '',
    '---',
    '{{交接卡正文}}',
  ].join('\n'),
  logicExtract: [
    '请基于截至目前的全部对话，整理一份【逻辑交接卡】，用于带入新对话窗口无缝续接。',
    '',
    '【核心规则】',
    '1. 事实与猜测严格分离：只把已验证的信息写成事实，未经验证的推断必须明确标注为“待验证假设”。',
    '2. 保留精确凭据：文件路径、软件/模型版本、报错原文、字段名、公式、核心参数等关键标识必须原样保留，禁止模糊概括。',
    '3. 重点保留“已踩过的坑”，避免新窗口重复兜圈；直接输出交接卡正文，不加任何开场白或结束语。',
    '4. 忽略交接元噪音：若对话中存在此前发送过的交接提炼指令、重试记录或服务重启系统提示，除非用户明确讨论排查该问题，否则一律忽略，不要将其写成业务卡点。',
    '',
    '请按以下 5 个板块输出（某板块若对话未涉及，简要标注“暂无”即可）：',
    '',
    '## 1. 核心目标与硬性约束',
    '要解决的最终问题、验收标准，以及环境/业务前提（如系统与软件版本、工作区路径、表格口径、技术栈或不可更改的限制）。',
    '',
    '## 2. 已确认事实与当前状态',
    '- 涉及的核心对象（关键文件、组件、表格结构、工作流节点或配置项）及精确路径/名称。',
    '- 已经完成的改动、已确立的规则/方案、已复现的稳定现象。',
    '',
    '## 3. 关键原始凭据（原样保留）',
    '摘录最核心的报错信息、日志片段、关键公式/代码接口、核心参数配置或异常输入输出样本，确保新窗口无需重新猜测细节。',
    '',
    '## 4. 已排除路径与未解卡点',
    '- **已证伪/无效的尝试**：明确列出已经试过但失败或被否决的方法及其原因（防止新窗口重复建议）。',
    '- **当前卡点与待验证假设**：目前卡在哪里、怀疑的可能根因是什么。',
    '',
    '## 5. 下一步可执行动作',
    '按优先级列出接下来最应该做的 1～3 步具体动作（先排查什么、先修改什么、如何验证）。',
  ].join('\n'),
  logicWrapper: [
    '这是一份从上一阶段带过来的【逻辑交接卡】，请你严格基于其中的事实接棒：',
    '1. 以「已确认事实」和「关键原始凭据」为基准，不要脑补未提供的文件、环境或数据；',
    '2. 严禁重复推荐「已排除路径」中已经失败或被否决的方案；',
    '3. 请先用 3～5 行简短确认你对当前卡点的理解及建议的第一步动作，等我确认后再执行。',
    '',
    '---',
    '{{交接卡正文}}',
  ].join('\n'),
})

export function createDefaultConfig() {
  return {
    version: 1,
    features: {
      hideFeedbackButtons: true,
      deleteMessage: true,
      archivedPurgeMenu: true,
      sessionMoveMenu: true,
      sessionHandoffMenu: true,
      sidebarPluginsOnly: true,
      reorderPluginGroups: true,
      collapseLongPrompt: true,
      longPasteToFile: true,
      writingBlock: true,
      codeBlockEnhance: true,
      inChatSearch: true,
      editPrompt: true,
      selectionComments: true,
      imageViewerEnhance: true,
    },
    handoff: {
      mode: 'logic',
      saveArchiveMd: true,
      templates: {
        creativeExtract: DEFAULT_HANDOFF_TEMPLATES.creativeExtract,
        creativeWrapper: DEFAULT_HANDOFF_TEMPLATES.creativeWrapper,
        logicExtract: DEFAULT_HANDOFF_TEMPLATES.logicExtract,
        logicWrapper: DEFAULT_HANDOFF_TEMPLATES.logicWrapper,
      },
    },
    appearance: {
      enabled: true,
      typography: {
        answerFontSize: 20,
        answerLineHeight: 1.65,
        answerFontWeight: 430,
        promptFontSize: 18,
        composerFontSize: 18,
        sidebarItemFontSize: 13,
      },
      layout: {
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

function pickHandoffMode(val, fallback) {
  return val === 'creative' || val === 'logic' ? val : fallback
}

function pickTemplateText(val, fallback, legacyDefault = null) {
  if (typeof val !== 'string') return fallback
  const cleaned = val.replace(/\r\n/g, '\n')
  if (!cleaned.trim()) return fallback
  // Seamlessly migrate untouched v1 default prompts to latest default (preserves any custom edits)
  if (legacyDefault && cleaned.trim() === legacyDefault.trim()) return fallback
  return cleaned.length > 24000 ? cleaned.slice(0, 24000) : cleaned
}

const LEGACY_V1_CREATIVE_EXTRACT = DEFAULT_HANDOFF_TEMPLATES.creativeExtract.replace(
  '\n4. 忽略交接元噪音：若对话末尾存在此前发送过的交接提炼指令、预览重试或服务重启系统提示，请完全忽略，只提炼真实创作讨论内容。',
  '',
)
const LEGACY_V1_LOGIC_EXTRACT = DEFAULT_HANDOFF_TEMPLATES.logicExtract.replace(
  '\n4. 忽略交接元噪音：若对话中存在此前发送过的交接提炼指令、重试记录或服务重启系统提示，除非用户明确讨论排查该问题，否则一律忽略，不要将其写成业务卡点。',
  '',
)

export function normalizeConfig(raw) {
  const d = createDefaultConfig()
  if (!raw || typeof raw !== 'object') return d
  const rf = raw.features && typeof raw.features === 'object' ? raw.features : {}
  const rma = rf.messageActions && typeof rf.messageActions === 'object' ? rf.messageActions : null
  const rh = raw.handoff && typeof raw.handoff === 'object' ? raw.handoff : {}
  const rht = rh.templates && typeof rh.templates === 'object' ? rh.templates : {}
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

  return {
    version: 1,
    features: {
      hideFeedbackButtons,
      deleteMessage,
      archivedPurgeMenu: pickBool(rf.archivedPurgeMenu, d.features.archivedPurgeMenu),
      sessionMoveMenu: pickBool(rf.sessionMoveMenu, d.features.sessionMoveMenu),
      sessionHandoffMenu: pickBool(rf.sessionHandoffMenu, d.features.sessionHandoffMenu),
      sidebarPluginsOnly: pickBool(rf.sidebarPluginsOnly, d.features.sidebarPluginsOnly),
      reorderPluginGroups: pickBool(rf.reorderPluginGroups, d.features.reorderPluginGroups),
      collapseLongPrompt: pickBool(rf.collapseLongPrompt, d.features.collapseLongPrompt),
      longPasteToFile: pickBool(rf.longPasteToFile, d.features.longPasteToFile),
      writingBlock: pickBool(rf.writingBlock, d.features.writingBlock),
      codeBlockEnhance: pickBool(rf.codeBlockEnhance, d.features.codeBlockEnhance),
      inChatSearch: pickBool(rf.inChatSearch, d.features.inChatSearch),
      editPrompt: pickBool(rf.editPrompt, d.features.editPrompt),
      selectionComments: pickBool(rf.selectionComments, d.features.selectionComments),
      imageViewerEnhance: pickBool(rf.imageViewerEnhance, d.features.imageViewerEnhance),
    },
    handoff: {
      mode: pickHandoffMode(rh.mode, d.handoff.mode),
      saveArchiveMd: pickBool(rh.saveArchiveMd, d.handoff.saveArchiveMd),
      templates: {
        creativeExtract: pickTemplateText(rht.creativeExtract, d.handoff.templates.creativeExtract, LEGACY_V1_CREATIVE_EXTRACT),
        creativeWrapper: pickTemplateText(rht.creativeWrapper, d.handoff.templates.creativeWrapper),
        logicExtract: pickTemplateText(rht.logicExtract, d.handoff.templates.logicExtract, LEGACY_V1_LOGIC_EXTRACT),
        logicWrapper: pickTemplateText(rht.logicWrapper, d.handoff.templates.logicWrapper),
      },
    },
    appearance: {
      enabled: pickBool(ra.enabled, d.appearance.enabled),
      typography: {
        answerFontSize: clampNum(rt.answerFontSize, 13, 28, d.appearance.typography.answerFontSize),
        answerLineHeight: clampNum(rt.answerLineHeight, 1.25, 2.2, d.appearance.typography.answerLineHeight, 2),
        answerFontWeight: clampNum(rt.answerFontWeight, 350, 600, d.appearance.typography.answerFontWeight),
        promptFontSize: clampNum(rt.promptFontSize, 12, 26, d.appearance.typography.promptFontSize),
        composerFontSize: clampNum(rt.composerFontSize, 12, 24, d.appearance.typography.composerFontSize),
        sidebarItemFontSize: clampNum(rt.sidebarItemFontSize, 11, 18, d.appearance.typography.sidebarItemFontSize),
      },
      layout: {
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
  writeJsonAtomic(cfgPath, normalized)
  return normalized
}

async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  let total = 0
  const chunks = []
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) {
      const err = new Error('Request body too large')
      err.statusCode = 413
      throw err
    }
    chunks.push(buf)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    const err = new Error('Invalid JSON request body')
    err.statusCode = 400
    throw err
  }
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
  writeJsonAtomic(storePath, store)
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
  const matchedSet = new Set(matched)
  const slices = []
  let curSlice = []
  for (const s of surfaceNodes) {
    if (matchedSet.has(s)) {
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
  if (!sessionId || !SESSION_ID_RE.test(sessionId)) return { pruned: false, reason: 'invalid sessionId' }

  // Block mutating session context while agent is actively streaming
  const agentsSvc = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
  const activeAgent = agentsSvc && typeof agentsSvc.get === 'function' ? agentsSvc.get(sessionId) : undefined
  if (activeAgent && activeAgent.status === 'running') {
    const err = new Error('当前对话正在生成中，请先停止生成后再删除消息')
    err.statusCode = 409
    throw err
  }

  // 1) Live session already loaded in Host memory -> append directly (zero disk race!)
  const sessionsSvc = ctx.get('sessions')
  const liveSession = typeof sessionsSvc?.get === 'function' ? sessionsSvc.get(sessionId) : undefined
  if (liveSession && liveSession.surface && typeof liveSession.append === 'function') {
    const surfaceNodes = [...liveSession.surface.nodes]
    const allEvents = readLiveSessionEvents(liveSession)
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
    let nextSeq = computeNextSeq(events)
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
    clearSessionProjCacheFile(getDshHome(), sessionId)
    return { pruned: true, mode: 'cold', replacedCount: batch.length }
  } finally {
    if (typeof handle.close === 'function') await handle.close()
  }
}

function recordBulkTurnDeletions(sessionId, turns, extraUserEntry) {
  const store = loadDeletedStore()
  if (!store.sessions[sessionId]) store.sessions[sessionId] = { users: [], assistants: [] }
  const bucket = store.sessions[sessionId]
  if (!Array.isArray(bucket.users)) bucket.users = []
  if (!Array.isArray(bucket.assistants)) bucket.assistants = []
  const now = Date.now()

  const turnSet = new Set(turns.filter((t) => typeof t === 'number' && Number.isFinite(t)))
  if (extraUserEntry && typeof extraUserEntry.turn === 'number') turnSet.add(extraUserEntry.turn)

  for (const t of turnSet) {
    if (!bucket.users.some((u) => u.turn === t)) {
      bucket.users.push({
        turn: t,
        bulk: true,
        ...(extraUserEntry && extraUserEntry.turn === t && typeof extraUserEntry.seq === 'number' ? { seq: extraUserEntry.seq } : {}),
        ...(extraUserEntry && extraUserEntry.turn === t && typeof extraUserEntry.nodeKey === 'string' && extraUserEntry.nodeKey ? { nodeKey: extraUserEntry.nodeKey } : {}),
        deletedAt: now,
      })
    }
    if (!bucket.assistants.some((a) => a.turn === t)) {
      bucket.assistants.push({ turn: t, deletedAt: now })
    }
  }
  if (extraUserEntry && typeof extraUserEntry.turn !== 'number') {
    const exists = bucket.users.some((u) =>
      (typeof extraUserEntry.seq === 'number' && u.seq === extraUserEntry.seq)
      || (typeof extraUserEntry.nodeKey === 'string' && extraUserEntry.nodeKey && u.nodeKey === extraUserEntry.nodeKey),
    )
    if (!exists) {
      bucket.users.push({
        ...(typeof extraUserEntry.seq === 'number' ? { seq: extraUserEntry.seq } : {}),
        ...(typeof extraUserEntry.nodeKey === 'string' && extraUserEntry.nodeKey ? { nodeKey: extraUserEntry.nodeKey } : {}),
        deletedAt: now,
      })
    }
  }
  saveDeletedStore(store)
  return store.sessions[sessionId]
}

function collectTurnsFromEvents(events, targetTurn, targetSeq) {
  const turns = new Set()
  let resolvedTurn = typeof targetTurn === 'number' ? targetTurn : null
  if (resolvedTurn === null && typeof targetSeq === 'number') {
    const ev = events.find((e) => e && e.seq === targetSeq)
    if (ev && typeof ev.data?.turn === 'number') resolvedTurn = ev.data.turn
    else {
      // Infer turn from nearest preceding turn/start
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i]
        if (e && e.seq <= targetSeq && e.type === 'turn/start' && typeof e.data?.turn === 'number') {
          resolvedTurn = e.data.turn
          break
        }
      }
    }
  }
  if (resolvedTurn !== null) turns.add(resolvedTurn)
  for (const ev of events) {
    if (!ev || !ev.data) continue
    const t = typeof ev.data.turn === 'number' ? ev.data.turn : null
    if (t !== null && resolvedTurn !== null && t >= resolvedTurn) turns.add(t)
  }
  return { resolvedTurn, turns: [...turns].sort((a, b) => a - b) }
}

export async function truncateSessionFromTurn(ctx, { sessionId, turn, seq, nodeKey }) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }
  // Block if session is actively running
  try {
    const agentsSvc = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
    if (agentsSvc && typeof agentsSvc.get === 'function') {
      const ag = agentsSvc.get(sessionId)
      if (ag && ag.status === 'running') {
        const err = new Error('当前对话正在生成中，请先停止生成后再编辑重发')
        err.statusCode = 409
        throw err
      }
    }
  } catch (err) {
    if (err && err.statusCode) throw err
  }

  const sessionsSvc = ctx && typeof ctx.get === 'function' ? ctx.get('sessions') : null
  const liveSession = typeof sessionsSvc?.get === 'function' ? sessionsSvc.get(sessionId) : undefined

  if (liveSession && liveSession.surface && typeof liveSession.append === 'function') {
    const curEvents = readLiveSessionEvents(liveSession)
    const { resolvedTurn, turns } = collectTurnsFromEvents(curEvents, turn, seq)
    const sessionRecord = recordBulkTurnDeletions(sessionId, turns, { turn: resolvedTurn ?? turn, seq, nodeKey })
    let replacedCount = 0
    for (const t of turns) {
      for (const kind of ['user', 'assistant']) {
        const curSurface = [...liveSession.surface.nodes]
        const spec = buildReplacementSpec(curEvents, curSurface, {
          kind,
          turn: t,
          ...(kind === 'user' && t === resolvedTurn && typeof seq === 'number' ? { seq } : {}),
        })
        if (spec.skipped) continue
        const items = spec.batch || [spec]
        for (const item of items) {
          const prevLen = typeof liveSession.length === 'number' ? liveSession.length : (liveSession.log?.length ?? curEvents.length)
          liveSession.append(item.type, item.data, {
            surfaceOp: item.surfaceOp,
            sourceEventSeqs: item.sourceEventSeqs,
          })
          const nextLen = typeof liveSession.length === 'number' ? liveSession.length : (liveSession.log?.length ?? prevLen)
          for (let i = prevLen; i < nextLen; i++) {
            const ev = typeof liveSession.eventAt === 'function' ? liveSession.eventAt(i) : liveSession.log?.[i]
            if (ev) curEvents.push(ev)
          }
          replacedCount += 1
        }
      }
    }
    return { sessionRecord, prunedTurns: turns, replacedCount, mode: 'live' }
  }

  // Cold session fallback
  const sp = ctx && typeof ctx.get === 'function' ? ctx.get('sessionPersistence') : null
  if (!sp || typeof sp.open !== 'function') {
    const turns = typeof turn === 'number' ? [turn] : []
    const sessionRecord = recordBulkTurnDeletions(sessionId, turns, { turn, seq, nodeKey })
    return { sessionRecord, prunedTurns: turns, replacedCount: 0, mode: 'visual-only' }
  }
  const handle = await sp.open(sessionId, 'write')
  try {
    const rawRead = await handle.read()
    const events = Array.isArray(rawRead) ? rawRead : (Array.isArray(rawRead?.events) ? rawRead.events : [])
    const { resolvedTurn, turns } = collectTurnsFromEvents(events, turn, seq)
    const sessionRecord = recordBulkTurnDeletions(sessionId, turns, { turn: resolvedTurn ?? turn, seq, nodeKey })
    const batch = []
    let nextSeq = computeNextSeq(events)
    const now = Date.now()
    const workingEvents = [...events]
    for (const t of turns) {
      for (const kind of ['user', 'assistant']) {
        const surfaceNodes = computeSurfaceNodes(workingEvents)
        const spec = buildReplacementSpec(workingEvents, surfaceNodes, {
          kind,
          turn: t,
          ...(kind === 'user' && t === resolvedTurn && typeof seq === 'number' ? { seq } : {}),
        })
        if (spec.skipped) continue
        const items = spec.batch || [spec]
        for (const item of items) {
          const evObj = {
            type: item.type,
            seq: nextSeq++,
            time: now,
            data: item.data,
            surfaceOp: item.surfaceOp,
            sourceEventSeqs: item.sourceEventSeqs,
          }
          batch.push(evObj)
          workingEvents.push(evObj)
        }
      }
    }
    if (batch.length > 0) {
      await handle.append(batch)
      if (typeof handle.flush === 'function') await handle.flush()
      clearSessionProjCacheFile(getDshHome(), sessionId)
    }
    return { sessionRecord, prunedTurns: turns, replacedCount: batch.length, mode: 'cold' }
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
  writeJsonAtomic(importsPath, data)
  return true
}

function findSessionDirOnDisk(ctx, sessionId, dshHome, requireZstd = false) {
  const sp = ctx && typeof ctx.get === 'function' ? ctx.get('sessionPersistence') : null
  const located = resolveLocatedSessionDir(sp, sessionId)
  if (located && isSafeSessionDir(located, sessionId, dshHome) && fs.existsSync(located)) {
    if (!requireZstd || fs.existsSync(path.join(located, 'session.v4.jsonl.zstd'))) {
      return located
    }
  }
  const sessionsRoot = path.join(dshHome, 'sessions')
  if (fs.existsSync(sessionsRoot)) {
    for (const proj of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
      if (!proj.isDirectory()) continue
      const cand = path.join(sessionsRoot, proj.name, sessionId)
      if (!isSafeSessionDir(cand, sessionId, dshHome)) continue
      if (requireZstd ? fs.existsSync(path.join(cand, 'session.v4.jsonl.zstd')) : fs.existsSync(cand)) {
        return cand
      }
    }
  }
  return null
}

async function ensureSessionIdleAndDetached(ctx, sessionId, busyMsg) {
  const agents = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
  const agent = agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  if (agent !== undefined) {
    if (agent.status === 'running') {
      const err = new Error(busyMsg)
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
}

async function purgeArchivedSession(ctx, sessionId) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }

  const dshHome = getDshHome()
  const wr = ctx.get('workspaceRegistry')
  if (!wr || !Array.isArray(wr.archivedSessionIds)) {
    const err = new Error('工作区归档服务暂未就绪，为保护活跃会话已取消彻底删除')
    err.statusCode = 503
    throw err
  }
  if (!wr.archivedSessionIds.includes(sessionId)) {
    const err = new Error('仅支持彻底删除已归档的对话，请先将该对话归档后再删除')
    err.statusCode = 409
    throw err
  }

  // 1) Refuse if a live agent is actively running; otherwise unload idle fiber & detach
  await ensureSessionIdleAndDetached(ctx, sessionId, '该对话仍有任务正在运行，请先停止后再删除')

  // 2) Remove session log artifacts on disk FIRST (verify removable before updating workspace state)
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

  // 3) Detach from all workspaces BEFORE unarchiving so it never flashes in an active workspace
  let detachedWorkspaces = 0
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

  // 4) Clean projection cache, deleted-message marker store, and dsh-chat-import registry
  const cleanedProjCache = clearSessionProjCacheFile(dshHome, sessionId)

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
  writeJsonAtomic(wsJsonPath, data)
  return true
}

const PROTECTED_WORKSPACE_ROOT_FILES = new Set([
  'agents.md',
  'claude.md',
  '.stignore',
  '.gitignore',
  '.gitattributes',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'readme.md',
  'license',
])

const PROTECTED_WORKSPACE_DIR_SEGMENTS = new Set([
  '.git',
  'node_modules',
  '.stfolder',
  '.dsh',
  '.vscode',
  '.idea',
])

function isProtectedWorkspaceFile(absFile, workspaceDir) {
  if (!absFile || !workspaceDir) return true
  const rel = path.relative(path.resolve(workspaceDir), path.resolve(absFile))
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return true
  const parts = rel.split(/[\\/]+/).filter(Boolean)
  if (parts.length === 0) return true
  for (const seg of parts) {
    if (PROTECTED_WORKSPACE_DIR_SEGMENTS.has(seg.toLowerCase())) return true
  }
  if (parts.length === 1 && PROTECTED_WORKSPACE_ROOT_FILES.has(parts[0].toLowerCase())) {
    return true
  }
  return false
}

function filesHaveIdenticalContent(fileA, fileB) {
  try {
    const stA = fs.statSync(fileA)
    const stB = fs.statSync(fileB)
    if (!stA.isFile() || !stB.isFile() || stA.size !== stB.size) return false
    if (stA.size === 0) return true
    const fdA = fs.openSync(fileA, 'r')
    const fdB = fs.openSync(fileB, 'r')
    try {
      const chunkSize = 64 * 1024
      const bufA = Buffer.allocUnsafe(chunkSize)
      const bufB = Buffer.allocUnsafe(chunkSize)
      let pos = 0
      while (pos < stA.size) {
        const toRead = Math.min(chunkSize, stA.size - pos)
        const nA = fs.readSync(fdA, bufA, 0, toRead, pos)
        const nB = fs.readSync(fdB, bufB, 0, toRead, pos)
        if (nA !== nB) return false
        if (Buffer.compare(bufA.subarray(0, nA), bufB.subarray(0, nB)) !== 0) return false
        pos += nA
      }
      return true
    } finally {
      fs.closeSync(fdA)
      fs.closeSync(fdB)
    }
  } catch {
    return false
  }
}

function pruneEmptyParentDirs(startDir, stopRootDir) {
  const rootAbs = path.resolve(stopRootDir)
  let cur = path.resolve(startDir)
  while (isPathInsideDir(cur, rootAbs)) {
    try {
      const entries = fs.readdirSync(cur)
      if (entries.length > 0) break
      fs.rmdirSync(cur)
    } catch {
      break
    }
    const parent = path.dirname(cur)
    if (!parent || parent === cur) break
    cur = parent
  }
}

async function findFilesReferencedByOtherSessions(oldCwd, excludeSessionId, candidateAbsFiles, dshHome) {
  const sharedKeys = new Set()
  if (!oldCwd || !Array.isArray(candidateAbsFiles) || candidateAbsFiles.length === 0) {
    return sharedKeys
  }

  const sessionsRoot = path.join(dshHome, 'sessions')
  if (!fs.existsSync(sessionsRoot)) return sharedKeys

  const candidatePKeys = new Set([encodeDshProjectKey(oldCwd).toLowerCase()])
  try {
    const realOld = fs.realpathSync(oldCwd)
    candidatePKeys.add(encodeDshProjectKey(realOld).toLowerCase())
  } catch {}

  const siblingZstFiles = []
  try {
    for (const projEntry of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
      if (!projEntry.isDirectory()) continue
      if (!candidatePKeys.has(projEntry.name.toLowerCase())) continue
      const projDir = path.join(sessionsRoot, projEntry.name)
      for (const sessEntry of fs.readdirSync(projDir, { withFileTypes: true })) {
        if (!sessEntry.isDirectory()) continue
        if (sessEntry.name === excludeSessionId) continue
        const zst = path.join(projDir, sessEntry.name, 'session.v4.jsonl.zstd')
        if (fs.existsSync(zst)) siblingZstFiles.push(zst)
      }
    }
  } catch {
    // Fail safe: if we cannot enumerate sibling sessions, keep all candidates in place
    for (const f of candidateAbsFiles) sharedKeys.add(path.resolve(f).toLowerCase())
    return sharedKeys
  }

  if (siblingZstFiles.length === 0) return sharedKeys

  const needles = candidateAbsFiles.map((absFile) => {
    const resolved = path.resolve(absFile)
    const key = resolved.toLowerCase()
    const baseLower = path.basename(resolved).toLowerCase()
    const absSlash = resolved.replace(/\\/g, '/').toLowerCase()
    const relSlash = path.relative(path.resolve(oldCwd), resolved).replace(/\\/g, '/').toLowerCase()
    const relRe = relSlash
      ? new RegExp(`(?:^|[\\s"'@(/\`\\[=:])${escapeRegExpStr(relSlash)}(?=$|[\\s"')\\]\`,;!?，。；！？#?])`)
      : null
    return { key, baseLower, absSlash, relRe }
  })

  for (let i = 0; i < siblingZstFiles.length; i++) {
    if (sharedKeys.size >= needles.length) break
    if (i > 0 && i % 4 === 0) {
      await new Promise((r) => setImmediate(r))
    }
    const zstPath = siblingZstFiles[i]
    let text = ''
    try {
      const raw = await fs.promises.readFile(zstPath)
      text = decompressMultiFrameZstd(raw, dshHome)
    } catch {
      // Fail safe: unreadable sibling session -> mark all remaining candidates as shared
      for (const n of needles) sharedKeys.add(n.key)
      break
    }
    const lowerText = text.toLowerCase()
    const maybeHits = needles.filter((n) => !sharedKeys.has(n.key) && lowerText.includes(n.baseLower))
    if (maybeHits.length === 0) continue
    const norm = lowerText.replace(/\\\\/g, '/').replace(/\\/g, '/')
    for (const n of maybeHits) {
      if (norm.includes(n.absSlash) || (n.relRe && n.relRe.test(norm))) {
        sharedKeys.add(n.key)
      }
    }
  }

  return sharedKeys
}

export async function moveSessionToWorkspace(ctx, { sessionId, targetWorkspaceId, moveReferencedFiles, copyReferencedFiles = true }) {
  const shouldMoveFiles = moveReferencedFiles !== undefined
    ? Boolean(moveReferencedFiles)
    : copyReferencedFiles !== false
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
  let targetCwd = path.resolve(targetInfo.path)
  if (!fs.existsSync(targetCwd)) {
    fs.mkdirSync(targetCwd, { recursive: true })
  }
  try { targetCwd = fs.realpathSync(targetCwd) } catch {}

  // 1) Block moving while an agent is actively running; unload idle fiber & detach
  await ensureSessionIdleAndDetached(ctx, sessionId, '该对话正在运行中，请等待输出完成或停止后再移动')

  // 2) Locate source session directory on disk
  const srcDir = findSessionDirOnDisk(ctx, sessionId, dshHome, true)
  if (!srcDir) {
    const err = new Error(`未在磁盘找到会话日志：${sessionId}`)
    err.statusCode = 404
    throw err
  }
  const srcZst = path.join(srcDir, 'session.v4.jsonl.zstd')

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
  let oldCwd = typeof header.cwd === 'string' && header.cwd ? path.resolve(header.cwd) : ''
  if (oldCwd && fs.existsSync(oldCwd)) {
    try { oldCwd = fs.realpathSync(oldCwd) } catch {}
  }
  const newPKey = encodeDshProjectKey(targetCwd)
  const dstDir = path.join(dshHome, 'sessions', newPKey, sessionId)
  const sameLocation = path.resolve(srcDir).toLowerCase() === path.resolve(dstDir).toLowerCase()

  if (sameLocation && targetInfo.hasSession) {
    return {
      sessionId,
      alreadyThere: true,
      toWorkspace: { id: targetInfo.id, title: targetInfo.title, path: targetCwd },
      movedFiles: 0,
      keptSharedFiles: 0,
      copiedFiles: 0,
      rewrittenPaths: 0,
      liveAttached: true,
      needsReload: false,
    }
  }

  header.cwd = targetCwd
  const events = parsed.slice(1)

  // 4) Optionally true-move (cut) exclusive old-workspace files into targetCwd & rewrite paths;
  //    shared files (referenced by sibling sessions in oldCwd or protected workspace files) stay in place.
  let movedFiles = 0
  let keptSharedFiles = 0
  let rewrittenPaths = 0
  const absMap = new Map()
  const atMap = new Map()
  const filesToRemoveAfterCommit = []
  const stagedDestFiles = []
  const shortSid = sessionId.replace(/^(?:import|session)-/, '').slice(0, 8)

  const resolveMoveDest = (absOldFile) => {
    const relFromOld = path.relative(oldCwd, absOldFile)
    const parts = relFromOld.split(/[\\/]+/).filter(Boolean)
    const primary = path.join(targetCwd, ...parts)
    if (!fs.existsSync(primary)) {
      return { dst: primary, identical: false }
    }
    if (filesHaveIdenticalContent(absOldFile, primary)) {
      return { dst: primary, identical: true }
    }
    let fallback = path.join(targetCwd, '_移入文件', `moved_${shortSid}`, ...parts)
    if (fs.existsSync(fallback)) {
      if (filesHaveIdenticalContent(absOldFile, fallback)) {
        return { dst: fallback, identical: true }
      }
      const dir = path.dirname(fallback)
      const ext = path.extname(fallback)
      const base = path.basename(fallback, ext)
      for (let idx = 2; idx < 1000; idx++) {
        const cand = path.join(dir, `${base}_${idx}${ext}`)
        if (!fs.existsSync(cand)) { fallback = cand; break }
        if (filesHaveIdenticalContent(absOldFile, cand)) return { dst: cand, identical: true }
      }
    }
    return { dst: fallback, identical: false }
  }

  try {
  if (shouldMoveFiles && oldCwd && oldCwd.toLowerCase() !== targetCwd.toLowerCase()) {
    // 4a) Discover all candidate files strictly inside oldCwd (and not already inside targetCwd)
    const candidateByKey = new Map() // key -> { absOld, atTokens: Set<string>, absMentions: Set<string> }
    const registerCandidate = (absFile, { atToken, absMention }) => {
      const resolved = path.resolve(absFile)
      if (!isPathInsideDir(resolved, oldCwd)) return
      if (isPathInsideDir(resolved, targetCwd)) return
      if (!fs.existsSync(resolved)) return
      try {
        if (!fs.statSync(resolved).isFile()) return
      } catch {
        return
      }
      const k = resolved.toLowerCase()
      let entry = candidateByKey.get(k)
      if (!entry) {
        entry = { absOld: resolved, atTokens: new Set(), absMentions: new Set() }
        candidateByKey.set(k, entry)
      }
      if (atToken) entry.atTokens.add(atToken)
      if (absMention) entry.absMentions.add(absMention)
    }

    const oldWinPrefix = escapeRegExpStr(oldCwd)
    const oldSlashPrefix = escapeRegExpStr(oldCwd.replace(/\\/g, '/'))
    const absRe = new RegExp(`(?:${oldWinPrefix}|${oldSlashPrefix})(?:\\\\|\\/)[^"'<>|\\r\\n)\`]+`, 'gi')

    const scanStr = (str) => {
      for (const m of str.matchAll(/@(?:"([^"\r\n]+)"|([^\s"',;<>|()（）\r\n]+))/g)) {
        const tok = m[0]
        const rel = m[1] || m[2]
        if (!rel) continue
        if (/^[A-Za-z]:[\\/]|^\\\\|^https?:|^deepseek-ai/i.test(rel)) continue
        const resolvedOld = path.resolve(oldCwd, rel)
        registerCandidate(resolvedOld, { atToken: tok })
      }
      for (const m of str.matchAll(absRe)) {
        let cand = m[0].replace(/[.,;!?，。；！？]+$/, '')
        while (cand.endsWith(')') && (cand.match(/\(/g) || []).length < (cand.match(/\)/g) || []).length) {
          cand = cand.slice(0, -1)
        }
        const winCand = cand.replace(/\//g, '\\')
        registerCandidate(winCand, { absMention: winCand })
      }
    }

    for (const ev of events) {
      rewriteStringsRecursive(ev, (s) => { scanStr(s); return s })
    }

    // 4b) Split candidates into protected/shared vs exclusive
    const nonProtectedCandidates = []
    const protectedKeys = new Set()
    for (const [k, entry] of candidateByKey.entries()) {
      if (isProtectedWorkspaceFile(entry.absOld, oldCwd)) {
        protectedKeys.add(k)
      } else {
        nonProtectedCandidates.push(entry.absOld)
      }
    }

    const siblingSharedKeys = await findFilesReferencedByOtherSessions(oldCwd, sessionId, nonProtectedCandidates, dshHome)

    // 4c) Stage exclusive files to targetCwd (deleted from oldCwd only after session commit);
    //     keep shared/protected files in place and rewrite relative @refs to absolute path.
    for (const [k, entry] of candidateByKey.entries()) {
      const isShared = protectedKeys.has(k) || siblingSharedKeys.has(k)
      if (isShared) {
        keptSharedFiles++
        const absSlash = entry.absOld.replace(/\\/g, '/')
        for (const tok of entry.atTokens) {
          atMap.set(tok, `@"${absSlash}"`)
        }
        continue
      }

      const { dst, identical } = resolveMoveDest(entry.absOld)
      if (!identical) {
        fs.mkdirSync(path.dirname(dst), { recursive: true })
        fs.copyFileSync(entry.absOld, dst)
        stagedDestFiles.push(dst)
        // Verify copied size before scheduling source removal
        if (fs.statSync(dst).size !== fs.statSync(entry.absOld).size) {
          throw new Error(`文件迁移完整性校验失败：${entry.absOld}`)
        }
      }
      movedFiles++
      if (path.resolve(entry.absOld).toLowerCase() !== path.resolve(dst).toLowerCase()) {
        filesToRemoveAfterCommit.push(entry.absOld)
      }

      const newRel = path.relative(targetCwd, dst).replace(/\\/g, '/')
      for (const tok of entry.atTokens) {
        atMap.set(tok, `@"${newRel}"`)
      }
      absMap.set(k, { oldWin: entry.absOld, newWin: dst })
    }
  }

  const sortedAt = [...atMap.entries()].sort((a, b) => b[0].length - a[0].length)
  const PATH_END_BOUNDARY = '(?=$|[\\s"\'<>|)\\]`,;!?，。；！？#?])'
  const compiledAbs = [...absMap.values()]
    .sort((a, b) => b.oldWin.length - a.oldWin.length)
    .map(({ oldWin, newWin }) => {
      const oldSlash = oldWin.replace(/\\/g, '/')
      const newSlash = newWin.replace(/\\/g, '/')
      return {
        newWin,
        newSlash,
        reSlash: new RegExp(escapeRegExpStr(oldSlash) + PATH_END_BOUNDARY, 'gi'),
        reWin: new RegExp(escapeRegExpStr(oldWin) + PATH_END_BOUNDARY, 'gi'),
      }
    })

  const updatedEvents = (sortedAt.length > 0 || compiledAbs.length > 0)
    ? events.map((ev) => rewriteStringsRecursive(ev, (s) => {
      let out = s
      for (const [oldTok, newTok] of sortedAt) {
        if (out.includes(oldTok)) {
          const next = out.split(oldTok).join(newTok)
          if (next !== out) { rewrittenPaths++; out = next }
        }
      }
      if (compiledAbs.length > 0 && (out.includes('\\') || out.includes('/'))) {
        for (const { reSlash, newSlash, reWin, newWin } of compiledAbs) {
          reSlash.lastIndex = 0
          if (reSlash.test(out)) {
            reSlash.lastIndex = 0
            out = out.replace(reSlash, () => { rewrittenPaths++; return newSlash })
          }
          reWin.lastIndex = 0
          if (reWin.test(out)) {
            reWin.lastIndex = 0
            out = out.replace(reWin, () => { rewrittenPaths++; return newWin })
          }
        }
      }
      return out
    }))
    : events

  // 5) Repackage into verified 2-frame checksummed zstd & write atomically to target projectKey dir
  const headerLine = JSON.stringify(header)
  const eventLines = updatedEvents.map((e) => JSON.stringify(e))
  const f1 = zlib.zstdCompressSync(Buffer.from(headerLine + '\n', 'utf8'), ZSTD_CHECKSUM_OPTS)
  const f2Payload = eventLines.length > 0 ? eventLines.join('\n') + '\n' : ''
  const f2 = zlib.zstdCompressSync(Buffer.from(f2Payload, 'utf8'), ZSTD_CHECKSUM_OPTS)
  const zstBuf = Buffer.concat([f1, f2])

  const decF1 = zlib.zstdDecompressSync(zstBuf.subarray(0, f1.length))
  if (decF1.length === 0 || decF1.indexOf(10) !== decF1.length - 1) {
    throw new Error('新会话 Frame #1 校验失败，已中止移动')
  }
  const decF2 = zlib.zstdDecompressSync(zstBuf.subarray(f1.length))
  let f2LineCount = 0
  for (let i = 0; i < decF2.length; i++) {
    if (decF2[i] === 10) f2LineCount++
  }
  if (f2LineCount !== eventLines.length) {
    throw new Error('新会话解压行数校验失败，已中止移动')
  }

  const dstZst = path.join(dstDir, 'session.v4.jsonl.zstd')
  writeBufAtomic(dstZst, zstBuf)
  } catch (stageErr) {
    // Rollback newly copied files in targetCwd if staging or session commit failed
    for (const staged of stagedDestFiles) {
      try {
        if (fs.existsSync(staged)) fs.unlinkSync(staged)
        pruneEmptyParentDirs(path.dirname(staged), targetCwd)
      } catch {}
    }
    throw stageErr
  }

  if (!sameLocation) {
    copyDirContents(srcDir, dstDir, 'session.v4.jsonl.zstd')
    removeDirStrictly(srcDir)
  }

  // 5b) Commit cut: remove original exclusive files from oldCwd & prune empty subdirs
  for (const srcFile of filesToRemoveAfterCommit) {
    try {
      if (fs.existsSync(srcFile)) fs.unlinkSync(srcFile)
      pruneEmptyParentDirs(path.dirname(srcFile), oldCwd)
    } catch {}
  }

  // Clear stale projcache so cwd / summary rebuilds cleanly
  clearSessionProjCacheFile(dshHome, sessionId)
  try {
    const projCache = ctx && typeof ctx.get === 'function' ? ctx.get('sessionProjectionCache') : null
    if (projCache && projCache.table && typeof projCache.table.delete === 'function') {
      await projCache.table.delete(sessionId)
    }
  } catch {}

  // 6) Reconcile workspaceRegistry (invalidating stale cached cwd) + SQLite session index + UI feed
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

    // Invalidate WorkspaceRegistry's cached header/path for this session so attachSession
    // re-reads the updated header.cwd from disk and emits live domain/changed to the UI.
    const wrTargets = [wr]
    try {
      for (const sym of Object.getOwnPropertySymbols(wr)) {
        const inner = wr[sym]
        if (inner && typeof inner === 'object' && inner !== wr && inner.headers instanceof Map) {
          wrTargets.push(inner)
        }
      }
    } catch {}
    for (const targetWr of wrTargets) {
      try { if (targetWr.headers && typeof targetWr.headers.delete === 'function') targetWr.headers.delete(sessionId) } catch {}
      try { if (targetWr.sessionPaths && typeof targetWr.sessionPaths.delete === 'function') targetWr.sessionPaths.delete(sessionId) } catch {}
      try { if (targetWr.missingSessionPaths && typeof targetWr.missingSessionPaths.delete === 'function') targetWr.missingSessionPaths.delete(sessionId) } catch {}
      try { if (targetWr.invalidSessionPaths && typeof targetWr.invalidSessionPaths.delete === 'function') targetWr.invalidSessionPaths.delete(sessionId) } catch {}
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

  const updatedWorkspaces = []
  if (wr && typeof wr.list === 'function') {
    try {
      for (const ws of wr.list()) {
        if (!ws || !ws.id) continue
        updatedWorkspaces.push({
          workspaceId: ws.id,
          path: ws.path,
          title: ws.title,
          sessionIds: Array.isArray(ws.sessionIds) ? [...ws.sessionIds] : [],
          createdAt: ws.createdAt,
          updatedAt: ws.updatedAt,
        })
      }
    } catch {}
  }

  return {
    sessionId,
    fromCwd: oldCwd,
    toWorkspace: { id: targetInfo.id, title: targetInfo.title, path: targetCwd },
    movedFiles,
    keptSharedFiles,
    copiedFiles: movedFiles,
    rewrittenPaths,
    liveAttached,
    needsReload,
    updatedWorkspaces,
  }
}

// ── Session Handoff metadata & full Markdown archive exporter ───────────────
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

function stripSystemReminders(text) {
  return String(text || '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim()
}

export function cleanHandoffTitle(rawTitle) {
  let s = String(rawTitle || '').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!s) return '未命名对话'

  // Iteratively strip legacy/nested handoff prefixes
  const prefixPatterns = [
    /^\[续\]\s*/,
    /^续[｜|:：]\s*/,
    /^【会话交接】\s*(?:承接旧对话)?\s*[「『《"“]?\s*/,
    /^承接旧对话\s*[「『《"“]?\s*/,
  ]
  for (let pass = 0; pass < 8; pass++) {
    const before = s
    for (const re of prefixPatterns) {
      s = s.replace(re, '').trim()
    }
    if (s === before) break
  }

  // If title itself was auto-generated from the handoff wrapper intro, discard the boilerplate
  if (/^这是一份从上一阶段带过来的【(?:创意|逻辑)交接卡】/.test(s)) {
    return '未命名对话'
  }

  // Remove dangling/unbalanced outer quotes or brackets (e.g. leading 「 without closing 」)
  const pairs = [
    ['「', '」'],
    ['『', '』'],
    ['《', '》'],
    ['“', '”'],
    ['【', '】'],
    ['（', '）'],
    ['"', '"'],
    ["'", "'"],
  ]
  for (let pass = 0; pass < 6; pass++) {
    const before = s
    s = s.trim()
    for (const [open, close] of pairs) {
      if (open === close) {
        const count = s.split(open).length - 1
        if (count % 2 === 1) {
          if (s.startsWith(open)) s = s.slice(1).trim()
          else if (s.endsWith(close)) s = s.slice(0, -1).trim()
        }
      } else {
        const openCount = s.split(open).length - 1
        const closeCount = s.split(close).length - 1
        if (s.startsWith(open) && openCount > closeCount) {
          s = s.slice(1).trim()
        }
        if (s.endsWith(close) && closeCount > openCount) {
          s = s.slice(0, -1).trim()
        }
        // Also unwrap full matching outer quote pair like 「主题」
        if (s.startsWith(open) && s.endsWith(close) && openCount === 1 && closeCount === 1 && s.length > 2) {
          s = s.slice(1, -1).trim()
        }
      }
    }
    s = s.replace(/^[｜|:：\-—]+|[｜|:：\-—]+$/g, '').trim()
    if (s === before) break
  }

  return s || '未命名对话'
}

const BUILTIN_EXTRACT_PREFIXES = [
  '请基于截至目前的全部对话，整理一份【创意交接卡】',
  '请基于截至目前的全部对话，整理一份【逻辑交接卡】',
]

function getHandoffExtractSignatures() {
  const sigs = [...BUILTIN_EXTRACT_PREFIXES]
  try {
    const cfg = loadConfigStore()
    const tpls = cfg && cfg.handoff && cfg.handoff.templates
    for (const key of ['creativeExtract', 'logicExtract']) {
      const txt = tpls && typeof tpls[key] === 'string' ? tpls[key].trim() : ''
      if (txt.length >= 16) {
        const head = txt.split('\n')[0].trim().slice(0, 36)
        if (head.length >= 12 && !sigs.includes(head)) sigs.push(head)
      }
    }
  } catch {}
  return sigs
}

function isHandoffExtractionPrompt(text, signatures) {
  const t = String(text || '').trim()
  if (!t) return false
  for (const sig of signatures) {
    if (t.startsWith(sig)) return true
  }
  return false
}

function sanitizeArchiveFileSlug(title, fallback) {
  const cleaned = cleanHandoffTitle(title)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 40)
    .trim()
  return cleaned || String(fallback || 'session').slice(0, 24)
}

function formatArchiveTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function readCleanSessionLog(ctx, sessionId, { excludeAfterSeq = null, excludeSeqs = null, skipHandoffTurns = true, metadataOnly = false } = {}) {
  const dshHome = getDshHome()
  const workspaces = listAvailableWorkspaces(ctx, sessionId)
  const ownerWs = workspaces.find((w) => w.hasSession) || null

  const agents = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
  const agent = agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  const isRunning = Boolean(agent && agent.status === 'running')

  // Locate session.v4.jsonl.zstd on disk
  const srcDir = findSessionDirOnDisk(ctx, sessionId, dshHome, true)

  let headerCwd = ownerWs ? ownerWs.path : ''
  let sessionTitle = ''
  let latestSeq = -1
  let turnCount = 0
  let firstUserFallback = ''
  const turns = []
  const extractSignatures = skipHandoffTurns ? getHandoffExtractSignatures() : []
  const excludeSeqSet = new Set(
    Array.isArray(excludeSeqs) ? excludeSeqs.filter((n) => typeof n === 'number' && Number.isFinite(n)) : [],
  )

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
        if (typeof ev.seq === 'number' && ev.seq > latestSeq) latestSeq = ev.seq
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

      // Skip visually deleted records from deleted store (both users and assistants, by seq / turn / messageId)
      const deletedRec = loadDeletedStore().sessions[sessionId] || null
      const deletedUserSeqs = new Set(
        Array.isArray(deletedRec?.users) ? deletedRec.users.map((u) => u && u.seq).filter((n) => typeof n === 'number') : [],
      )
      const deletedUserTurns = new Set(
        Array.isArray(deletedRec?.users)
          ? deletedRec.users.filter((u) => u && u.bulk && typeof u.turn === 'number').map((u) => u.turn)
          : [],
      )
      const deletedAsstSeqs = new Set(
        Array.isArray(deletedRec?.assistants) ? deletedRec.assistants.map((a) => a && a.seq).filter((n) => typeof n === 'number') : [],
      )
      const deletedAsstTurns = new Set(
        Array.isArray(deletedRec?.assistants) ? deletedRec.assistants.map((a) => a && a.turn).filter((n) => typeof n === 'number') : [],
      )
      const deletedAsstMsgIds = new Set(
        Array.isArray(deletedRec?.assistants) ? deletedRec.assistants.map((a) => a && a.messageId).filter((s) => typeof s === 'string' && s) : [],
      )

      const hasCutoff = typeof excludeAfterSeq === 'number' && Number.isFinite(excludeAfterSeq) && excludeAfterSeq >= 0
      let curTurn = null
      let skipCurrentTurn = false
      let turnIndex = 0
      for (const ev of events) {
        if (!ev || typeof ev !== 'object') continue
        if (typeof ev.seq === 'number' && replacedSeqs.has(ev.seq)) continue
        if (hasCutoff && typeof ev.seq === 'number' && ev.seq > excludeAfterSeq) continue
        const evTurn = typeof ev.data?.turn === 'number' ? ev.data.turn : null
        if (ev.type === 'user/message') {
          if ((typeof ev.seq === 'number' && deletedUserSeqs.has(ev.seq)) || (evTurn !== null && deletedUserTurns.has(evTurn))) {
            skipCurrentTurn = true
            curTurn = null
            continue
          }
          const rawContent = ev.data?.message?.content ?? ev.data?.content ?? ev.content ?? ev.message?.content ?? ev.text
          const txt = stripSystemReminders(extractTextFromEventContent(rawContent))
          if (!txt || txt === DELETED_STUB_TEXT) continue
          if (skipHandoffTurns && ((typeof ev.seq === 'number' && excludeSeqSet.has(ev.seq)) || isHandoffExtractionPrompt(txt, extractSignatures))) {
            skipCurrentTurn = true
            curTurn = null
            continue
          }
          skipCurrentTurn = false
          turnIndex++
          turnCount++
          if (!firstUserFallback) firstUserFallback = txt.replace(/\s+/g, ' ').slice(0, 40).trim()
          if (!metadataOnly) {
            curTurn = { index: turnIndex, user: txt, assistantParts: [] }
            turns.push(curTurn)
          }
        } else if (ev.type === 'assistant/message') {
          if (skipCurrentTurn) continue
          const msgId = ev.data?.message?.id
          if (
            (typeof ev.seq === 'number' && deletedAsstSeqs.has(ev.seq))
            || (evTurn !== null && deletedAsstTurns.has(evTurn))
            || (typeof msgId === 'string' && msgId && deletedAsstMsgIds.has(msgId))
          ) {
            continue
          }
          if (metadataOnly) {
            if (turnIndex === 0) {
              turnIndex++
              turnCount++
            }
            continue
          }
          const rawContent = ev.data?.message?.content ?? ev.data?.content ?? ev.content ?? ev.message?.content ?? ev.text
          const txt = stripSystemReminders(extractTextFromEventContent(rawContent))
          if (!txt || txt === DELETED_STUB_TEXT) continue
          if (!curTurn) {
            turnIndex++
            turnCount++
            curTurn = { index: turnIndex, user: '', assistantParts: [txt] }
            turns.push(curTurn)
          } else {
            curTurn.assistantParts.push(txt)
          }
        }
      }
    }
  }

  const resolvedCwd = headerCwd ? path.resolve(headerCwd) : ''
  const matchedWs = ownerWs || workspaces.find((w) => resolvedCwd && path.resolve(w.path).toLowerCase() === resolvedCwd.toLowerCase()) || null
  const hasAgentsMd = Boolean(resolvedCwd && fs.existsSync(path.join(resolvedCwd, 'AGENTS.md')))
  const fallbackTitle = firstUserFallback || sessionId
  const rawEffectiveTitle = sessionTitle || fallbackTitle || sessionId
  const effectiveTitle = cleanHandoffTitle(rawEffectiveTitle)

  return {
    sourceSessionId: sessionId,
    sessionTitle: effectiveTitle,
    rawSessionTitle: rawEffectiveTitle,
    workspaceId: matchedWs ? matchedWs.id : '',
    workspaceTitle: matchedWs ? matchedWs.title : (resolvedCwd ? path.basename(resolvedCwd) : ''),
    cwd: resolvedCwd,
    hasAgentsMd,
    isRunning,
    turnCount,
    latestSeq,
    turns,
  }
}

export async function prepareSessionHandoff(ctx, { sessionId }) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }
  const info = readCleanSessionLog(ctx, sessionId, { skipHandoffTurns: true, metadataOnly: true })
  return {
    sourceSessionId: info.sourceSessionId,
    sessionTitle: info.sessionTitle,
    rawSessionTitle: info.rawSessionTitle,
    workspaceId: info.workspaceId,
    workspaceTitle: info.workspaceTitle,
    cwd: info.cwd,
    hasAgentsMd: info.hasAgentsMd,
    isRunning: info.isRunning,
    turnCount: info.turnCount,
    latestSeq: info.latestSeq,
  }
}

export async function exportHandoffArchive(ctx, { sessionId, excludeAfterSeq = null, excludeSeqs = null, mode = 'logic' }) {
  if (!SESSION_ID_RE.test(sessionId)) {
    const err = new Error(`非法的会话 ID：${sessionId}`)
    err.statusCode = 400
    throw err
  }
  const info = readCleanSessionLog(ctx, sessionId, { excludeAfterSeq, excludeSeqs, skipHandoffTurns: true })
  if (!info.cwd || !fs.existsSync(info.cwd)) {
    const err = new Error('未找到有效的工作区目录，无法写入完整历史原档')
    err.statusCode = 400
    throw err
  }

  const archiveDir = path.join(info.cwd, '.dsh-handoff-archive')
  fs.mkdirSync(archiveDir, { recursive: true })

  const now = new Date()
  const stamp = formatArchiveTimestamp(now)
  const slug = sanitizeArchiveFileSlug(info.sessionTitle, sessionId)
  let fileName = `${stamp}-${slug}.md`
  let archivePath = path.join(archiveDir, fileName)
  if (fs.existsSync(archivePath)) {
    fileName = `${stamp}-${slug}-${sessionId.slice(-6)}.md`
    archivePath = path.join(archiveDir, fileName)
    for (let idx = 2; fs.existsSync(archivePath) && idx < 1000; idx++) {
      fileName = `${stamp}-${slug}-${sessionId.slice(-6)}-${idx}.md`
      archivePath = path.join(archiveDir, fileName)
    }
  }

  const modeLabel = mode === 'creative' ? '创意模式' : '逻辑模式'
  const lines = [
    `# 对话完整原档：${info.sessionTitle}`,
    '',
    `- **源会话 ID**：\`${info.sourceSessionId}\``,
    `- **所属工作区**：${info.workspaceTitle || path.basename(info.cwd)} (\`${info.cwd}\`)`,
    `- **交接模式**：${modeLabel}`,
    `- **归档时间**：${now.toLocaleString('zh-CN', { hour12: false })}`,
    `- **有效轮次**：共 ${info.turns.length} 轮（不含交接提炼轮与已删除消息，全文零截断）`,
    '',
    '---',
    '',
  ]

  for (const t of info.turns) {
    lines.push(`## 第 ${t.index} 轮`)
    lines.push('')
    if (t.user) {
      lines.push('### 用户')
      lines.push('')
      lines.push(t.user)
      lines.push('')
    }
    const assistantFull = Array.isArray(t.assistantParts) ? t.assistantParts.filter(Boolean).join('\n\n') : ''
    if (assistantFull) {
      lines.push('### 助手')
      lines.push('')
      lines.push(assistantFull)
      lines.push('')
    }
    lines.push('---')
    lines.push('')
  }

  const content = lines.join('\n')
  writeTextAtomic(archivePath, content)
  const relativePath = path.relative(info.cwd, archivePath).replace(/\\/g, '/')

  return {
    archivePath,
    relativePath,
    fileName,
    turnCount: info.turns.length,
    bytes: Buffer.byteLength(content, 'utf8'),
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
    // On DSH >= 0.2.3 webServer's native `auth: 'required'` enforces authorization;
    // when connection service is absent (e.g. unit-test mocks), delegate to host auth.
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
        path: '/api-chatgpt-look/deleted',
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const store = loadDeletedStore()
            sendJson(res, 200, { ok: true, sessions: store.sessions })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/delete-message',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const kind = body.kind === 'user' || body.kind === 'assistant' ? body.kind : null
            if (!sessionId || !SESSION_ID_RE.test(sessionId) || !kind) {
              return sendJson(res, 400, { ok: false, error: 'Invalid sessionId or kind (user|assistant)' })
            }
            const agentsSvc = ctx && typeof ctx.get === 'function' ? ctx.get('agents') : null
            const activeAgent = agentsSvc && typeof agentsSvc.get === 'function' ? agentsSvc.get(sessionId) : undefined
            if (activeAgent && activeAgent.status === 'running') {
              return sendJson(res, 409, { ok: false, error: '当前对话正在生成中，请先停止生成后再删除消息' })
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

            sendJson(res, 200, { ok: true, sessionRecord, context: contextResult })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/truncate-from-turn',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const turn = typeof body.turn === 'number' && Number.isFinite(body.turn) ? body.turn : undefined
            const seq = typeof body.seq === 'number' && Number.isFinite(body.seq) ? body.seq : undefined
            const nodeKey = typeof body.nodeKey === 'string' && body.nodeKey ? body.nodeKey : undefined
            if (!sessionId || (turn === undefined && seq === undefined)) {
              return sendJson(res, 400, { ok: false, error: 'Missing sessionId or turn/seq' })
            }
            const result = await truncateSessionFromTurn(ctx, { sessionId, turn, seq, nodeKey })
            sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/purge-session',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            if (!sessionId) return sendJson(res, 400, { ok: false, error: 'Missing sessionId' })
            const result = await purgeArchivedSession(ctx, sessionId)
            sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/workspaces',
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const urlObj = new URL(req.url || '/api-chatgpt-look/workspaces', 'http://localhost')
            const sessionId = (urlObj.searchParams.get('sessionId') || '').trim()
            const workspaces = listAvailableWorkspaces(ctx, sessionId)
            sendJson(res, 200, { ok: true, workspaces })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/move-session',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const targetWorkspaceId = typeof body.targetWorkspaceId === 'string' ? body.targetWorkspaceId.trim() : ''
            const moveReferencedFiles = body.moveReferencedFiles !== undefined
              ? body.moveReferencedFiles !== false
              : body.copyReferencedFiles !== false
            if (!sessionId || !targetWorkspaceId) {
              return sendJson(res, 400, { ok: false, error: 'Missing sessionId or targetWorkspaceId' })
            }
            const result = await moveSessionToWorkspace(ctx, { sessionId, targetWorkspaceId, moveReferencedFiles })
            sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/prepare-handoff',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            if (!sessionId) return sendJson(res, 400, { ok: false, error: 'Missing sessionId' })
            const result = await prepareSessionHandoff(ctx, { sessionId })
            sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })

      registerAdmittedRoute({
        kind: 'exact',
        path: '/api-chatgpt-look/export-handoff-archive',
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed' })
          try {
            const body = await readJsonBody(req)
            const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
            const excludeAfterSeq = typeof body.excludeAfterSeq === 'number' && Number.isFinite(body.excludeAfterSeq)
              ? body.excludeAfterSeq
              : null
            const excludeSeqs = Array.isArray(body.excludeSeqs)
              ? body.excludeSeqs.filter((n) => typeof n === 'number' && Number.isFinite(n))
              : null
            const mode = body.mode === 'creative' ? 'creative' : 'logic'
            if (!sessionId) return sendJson(res, 400, { ok: false, error: 'Missing sessionId' })
            const result = await exportHandoffArchive(ctx, { sessionId, excludeAfterSeq, excludeSeqs, mode })
            sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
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
              sendJson(res, 200, { ok: true, config })
            } catch (err) {
              sendJson(res, 500, { ok: false, error: String((err && err.message) || err) })
            }
            return
          }
          if (req.method === 'POST') {
            try {
              const body = await readJsonBody(req, CONFIG_MAX_BODY_BYTES)
              const payload = body && typeof body === 'object' && body.config && typeof body.config === 'object'
                ? body.config
                : body
              const config = saveConfigStore(payload)
              sendJson(res, 200, { ok: true, config })
            } catch (err) {
              sendJson(res, typeof err?.statusCode === 'number' ? err.statusCode : 500, { ok: false, error: String((err && err.message) || err) })
            }
            return
          }
          sendJson(res, 405, { ok: false, error: 'Method not allowed' })
        },
      })

      return disposeAll
    })
  })
}
