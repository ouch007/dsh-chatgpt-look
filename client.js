/**
 * ChatGPT reading layout & UX enhancements for the DSH Web GUI — client bundle.
 *
 * All visual parameters and feature toggles are persisted in
 * `$DSH_HOME/chatgpt-look-config.json` (mirrored to localStorage for zero-flash
 * startup) and configurable live inside "设置 → 插件 → dsh-chatgpt-look"
 * (`plugins.bundle.config` slot), surviving DSH client upgrades cleanly.
 */

window.__ModuleLoader__.load({
  id: 'dsh-chatgpt-look',
  factory(require) {
    let React = null
    try {
      React = typeof require === 'function' ? require('react') : null
    } catch {}

    const PLUGIN_ID = 'dsh-chatgpt-look'
    const CONFIG_CACHE_KEY = 'dsh.chatgpt-look.config.v1'
    const WIDTH_OWNED_KEY = 'dsh.chatgpt-look.widthOwned'
    const DELETED_CACHE_KEY = 'dsh.chatgpt-look.deleted.v1'
    const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
    const FIXED_PROMPT_MAX_WIDTH_PCT = 60
    const FIXED_CORNER_RADIUS_PX = 22

    const DEFAULT_HANDOFF_TEMPLATES = Object.freeze({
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

    const HANDOFF_MODE_META = Object.freeze({
      creative: {
        label: '🎨 创意模式',
        short: '创意模式',
        hint: '适用：剧本/策划/TVC提案/分镜/AI提示词/UI审美/文学艺术探讨',
      },
      logic: {
        label: '⚙️ 逻辑模式',
        short: '逻辑模式',
        hint: '适用：开发/排错/表格/工程落地/技术管线/知识库',
      },
    })

    // ── Config schema, normalization & defaults ─────────────────────────────
    function createDefaultConfig() {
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

    function normalizeConfig(raw) {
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

    function loadConfigCacheLocal() {
      try {
        const raw = localStorage.getItem(CONFIG_CACHE_KEY)
        if (!raw) return createDefaultConfig()
        return normalizeConfig(JSON.parse(raw))
      } catch {
        return createDefaultConfig()
      }
    }

    function saveConfigCacheLocal(cfg) {
      try {
        localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(cfg))
      } catch {}
    }

    function createConfigStore() {
      let current = loadConfigCacheLocal()
      let saveStatus = 'idle' // 'idle' | 'saving' | 'saved' | 'error'
      let saveError = ''
      let saveTimer = 0
      let localRevision = 0
      let saveSeq = 0
      let disposed = false
      const listeners = new Set()
      const statusListeners = new Set()

      const notify = () => {
        for (const fn of listeners) {
          try { fn(current) } catch {}
        }
      }
      const notifyStatus = () => {
        const snap = { status: saveStatus, error: saveError }
        for (const fn of statusListeners) {
          try { fn(snap) } catch {}
        }
      }

      const persistToHost = async (snapshot) => {
        if (disposed) return
        const seq = ++saveSeq
        saveStatus = 'saving'
        saveError = ''
        notifyStatus()
        try {
          const resp = await fetch('/api-chatgpt-look/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config: snapshot }),
          })
          const data = await resp.json().catch(() => null)
          if (disposed || seq !== saveSeq) return
          if (!resp.ok || !data || !data.ok) {
            throw new Error((data && data.error) || `HTTP ${resp.status}`)
          }
          saveStatus = 'saved'
          saveError = ''
          notifyStatus()
        } catch (err) {
          if (disposed || seq !== saveSeq) return
          saveStatus = 'error'
          saveError = String((err && err.message) || err)
          notifyStatus()
        }
      }

      const update = (updater, { immediate = false } = {}) => {
        localRevision++
        const draft = typeof updater === 'function' ? updater(current) : updater
        current = normalizeConfig(draft)
        saveConfigCacheLocal(current)
        notify()
        if (saveTimer) {
          clearTimeout(saveTimer)
          saveTimer = 0
        }
        if (immediate) {
          persistToHost(current)
        } else {
          saveTimer = setTimeout(() => {
            saveTimer = 0
            persistToHost(current)
          }, 260)
        }
        return current
      }

      const syncFromHost = async () => {
        const revAtStart = localRevision
        try {
          const resp = await fetch('/api-chatgpt-look/config')
          const data = await resp.json().catch(() => null)
          if (disposed || localRevision !== revAtStart || !resp.ok || !data || !data.ok || !data.config) return
          current = normalizeConfig(data.config)
          saveConfigCacheLocal(current)
          notify()
        } catch {}
      }

      return {
        getSnapshot: () => current,
        get: () => current,
        update,
        syncFromHost,
        subscribe: (fn) => {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        getSaveStatus: () => ({ status: saveStatus, error: saveError }),
        subscribeStatus: (fn) => {
          statusListeners.add(fn)
          return () => { statusListeners.delete(fn) }
        },
        dispose: () => {
          disposed = true
          if (saveTimer) {
            clearTimeout(saveTimer)
            saveTimer = 0
          }
          listeners.clear()
          statusListeners.clear()
        },
      }
    }

    // ── Dynamic CSS generator ───────────────────────────────────────────────
    function hexToRgb(hex) {
      const clean = HEX_COLOR_RE.test(hex) ? hex.slice(1) : '1b1b1b'
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ]
    }

    function hexToRgba(hex, alpha) {
      const [r, g, b] = hexToRgb(hex)
      return `rgba(${r}, ${g}, ${b}, ${alpha})`
    }

    const BASE_PLUGIN_CSS = `
/* --- Message delete button, confirmation dialog, toast & settings UI ------ */
[data-chatgpt-look-deleted="1"] {
  display: none !important;
}

.dsh-cl-del-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.65));
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
  flex-shrink: 0;
}

.dsh-cl-del-btn:hover {
  color: #d93025;
  background: rgba(217, 48, 37, 0.09);
}

.dsh-cl-del-btn:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, #5e6ad2);
  outline-offset: 1px;
}

.dsh-cl-confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(2px);
}

.dsh-cl-confirm-dialog {
  width: min(380px, calc(100vw - 32px));
  padding: 20px 22px 18px;
  border-radius: 14px;
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.2);
  font-family: var(--dsh-font-family-text, sans-serif);
}

.dsh-cl-confirm-title {
  margin: 0 0 8px;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
}

.dsh-cl-confirm-desc {
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.74));
}

.dsh-cl-confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.dsh-cl-confirm-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: transparent;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  transition: background-color 120ms ease, opacity 120ms ease;
}

.dsh-cl-confirm-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(27, 27, 27, 0.06));
}

.dsh-cl-confirm-btn-danger {
  border-color: #d93025;
  background: #d93025;
  color: #ffffff;
}

.dsh-cl-confirm-btn-danger:hover {
  background: #b8251c;
  border-color: #b8251c;
}

.dsh-cl-confirm-btn-primary {
  border-color: var(--dsw-alias-brand-primary, #5e6ad2);
  background: var(--dsw-alias-brand-primary, #5e6ad2);
  color: #ffffff;
}

.dsh-cl-confirm-btn-primary:hover {
  filter: brightness(0.94);
}

.dsh-cl-confirm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.dsh-cl-move-dialog {
  width: min(460px, calc(100vw - 32px));
}

.dsh-cl-move-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: min(320px, 48vh);
  overflow-y: auto;
  margin: 0 0 14px;
  padding: 2px;
}

.dsh-cl-move-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.02));
  color: var(--dsw-alias-label-primary, #1b1b1b);
  text-align: left;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.dsh-cl-move-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(27, 27, 27, 0.06));
}

.dsh-cl-move-item-active {
  border-color: var(--dsw-alias-brand-primary, #5e6ad2);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #5e6ad2) 10%, transparent);
}

.dsh-cl-move-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  font-size: 13.5px;
  font-weight: 600;
}

.dsh-cl-move-item-count {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.6));
}

.dsh-cl-move-item-path {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.62));
  word-break: break-all;
}

.dsh-cl-move-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 16px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
  cursor: pointer;
  user-select: none;
}

.dsh-cl-move-check input {
  margin-top: 2px;
  cursor: pointer;
}

.dsh-cl-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 100000;
  max-width: min(440px, calc(100vw - 32px));
  padding: 9px 14px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.45;
  font-family: var(--dsh-font-family-text, sans-serif);
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
  pointer-events: none;
}

.dsh-cl-toast-error {
  border-color: rgba(217, 48, 37, 0.45);
  color: #b8251c;
}

/* --- Plugin Settings Panel (mounted in plugins.bundle.config) ------------- */
.dsh-cl-cfg {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-size: 13px;
  line-height: 1.5;
}

.dsh-cl-cfg-toolbar-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.dsh-cl-cfg-badge {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.65));
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
}

.dsh-cl-cfg-badge-err {
  color: #b8251c;
  background: rgba(217, 48, 37, 0.1);
}

.dsh-cl-cfg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.16));
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}

.dsh-cl-cfg-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

.dsh-cl-cfg-card {
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.02));
  overflow: hidden;
}

.dsh-cl-cfg-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.08));
}

.dsh-cl-cfg-card-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-cl-cfg-card-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.62));
}

.dsh-cl-cfg-card-body {
  display: flex;
  flex-direction: column;
}

.dsh-cl-cfg-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
}

.dsh-cl-cfg-row:last-child {
  border-bottom: none;
}

.dsh-cl-cfg-row-disabled {
  opacity: 0.48;
  pointer-events: none;
}

.dsh-cl-cfg-label-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-cl-cfg-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-cl-cfg-hint {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.62));
}

.dsh-cl-cfg-ctrl {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.dsh-cl-cfg-switch {
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: none;
  padding: 0;
  cursor: pointer;
  background: var(--dsw-alias-border-l3, rgba(27, 27, 27, 0.24));
  transition: background-color 140ms ease;
  flex-shrink: 0;
}

.dsh-cl-cfg-switch[aria-checked="true"] {
  background: var(--dsw-alias-brand-primary, #5e6ad2);
}

.dsh-cl-cfg-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
  transition: transform 140ms ease;
}

.dsh-cl-cfg-switch[aria-checked="true"] .dsh-cl-cfg-switch-thumb {
  transform: translateX(16px);
}

.dsh-cl-cfg-reset-mini {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.55));
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.dsh-cl-cfg-reset-mini:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-cl-cfg-reset-mini:disabled {
  opacity: 0.22;
  cursor: default;
}

.dsh-cl-cfg-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.08));
  gap: 2px;
}

.dsh-cl-cfg-seg-btn {
  height: 24px;
  padding: 0 9px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-cl-cfg-seg-btn-active {
  background: var(--dsw-alias-bg-overlay, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

.dsh-cl-cfg-color-swatch {
  width: 28px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.2));
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  overflow: hidden;
}

.dsh-cl-cfg-hex {
  width: 78px;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.18));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}

.dsh-cl-cfg-chevron {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.55));
}

.dsh-cl-cfg-btn-primary {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-brand-primary, #5e6ad2);
  background: var(--dsw-alias-brand-primary, #5e6ad2);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: filter 120ms ease, opacity 120ms ease;
}

.dsh-cl-cfg-btn-primary:hover {
  filter: brightness(0.94);
}

/* --- Floating live appearance drawer (mounted on document.body) ----------- */
.dsh-cl-drawer {
  position: fixed;
  top: 56px;
  right: 16px;
  z-index: 99980;
  width: min(356px, calc(100vw - 24px));
  max-height: calc(100vh - 80px);
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.2);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12.5px;
  overflow: hidden;
}

.dsh-cl-drawer-collapsed {
  width: auto;
  max-height: none;
}

.dsh-cl-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.08));
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.025));
  cursor: move;
  user-select: none;
  flex-shrink: 0;
}

.dsh-cl-drawer-collapsed .dsh-cl-drawer-head {
  border-bottom: none;
}

.dsh-cl-drawer-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-cl-drawer-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.dsh-cl-drawer-badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(94, 106, 210, 0.12);
  color: var(--dsw-alias-brand-primary, #5e6ad2);
  white-space: nowrap;
}

.dsh-cl-drawer-head-btns {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.dsh-cl-drawer-icon-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.7));
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.dsh-cl-drawer-icon-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.07));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-drawer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.08));
  flex-shrink: 0;
}

.dsh-cl-drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 10px 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dsh-cl-drawer-sec {
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.09));
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.02));
  overflow: hidden;
}

.dsh-cl-drawer-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
}

.dsh-cl-drawer-sec-body {
  display: flex;
  flex-direction: column;
}

.dsh-cl-drawer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.05));
}

.dsh-cl-drawer-row:last-child {
  border-bottom: none;
}

.dsh-cl-drawer-row-label {
  font-size: 12px;
  color: var(--dsw-alias-label-primary, inherit);
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-cl-drawer-range {
  width: 100px;
  accent-color: var(--dsw-alias-brand-primary, #5e6ad2);
  cursor: pointer;
}

.dsh-cl-drawer-val {
  min-width: 42px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, inherit);
}

/* --- Session Handoff Dialog ----------------------------------------------- */
.dsh-cl-handoff-dialog {
  width: min(630px, calc(100vw - 32px));
}

.dsh-cl-handoff-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 12px;
}

.dsh-cl-handoff-chip {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
}

.dsh-cl-handoff-chip-ok {
  background: rgba(52, 122, 86, 0.12);
  color: #266343;
}

.dsh-cl-handoff-chip-warn {
  background: rgba(217, 48, 37, 0.12);
  color: #b8251c;
}

.dsh-cl-handoff-mode-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  margin: 0 0 12px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.035));
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.12));
}

.dsh-cl-handoff-mode-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-cl-handoff-mode-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  margin-right: 2px;
}

.dsh-cl-handoff-mode-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.18));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.dsh-cl-handoff-mode-opt input[type="radio"] {
  margin: 0;
  accent-color: var(--dsw-focus-ring-color, #5e6ad2);
  cursor: pointer;
}

.dsh-cl-handoff-mode-opt.is-active {
  border-color: var(--dsw-focus-ring-color, #5e6ad2);
  background: rgba(94, 106, 210, 0.1);
  color: var(--dsw-focus-ring-color, #4752b8);
}

.dsh-cl-handoff-mode-opt.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dsh-cl-handoff-mode-hint {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.72));
}

.dsh-cl-handoff-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0 0 12px;
}

.dsh-cl-handoff-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.8));
}

.dsh-cl-handoff-status {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--dsw-focus-ring-color, #5e6ad2);
}

.dsh-cl-handoff-status.is-error {
  color: #c62828;
}

.dsh-cl-handoff-banner {
  padding: 8px 10px;
  margin: 0 0 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.5;
  background: rgba(217, 48, 37, 0.09);
  border: 1px solid rgba(217, 48, 37, 0.28);
  color: #b8251c;
}

.dsh-cl-handoff-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.18));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12.5px;
  line-height: 1.55;
  resize: vertical;
  min-height: 220px;
  max-height: 46vh;
}

.dsh-cl-handoff-textarea:focus {
  outline: 2px solid var(--dsw-focus-ring-color, #5e6ad2);
  outline-offset: -1px;
}

.dsh-cl-handoff-checks {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 14px;
}

.dsh-cl-handoff-checks .dsh-cl-move-check {
  margin: 0;
}

/* --- Settings Handoff Prompt Template Editor ------------------------------ */
.dsh-cl-tpl-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  margin-top: 6px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.12));
  background: var(--dsw-alias-bg-base, rgba(255, 255, 255, 0.55));
}

.dsh-cl-tpl-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-cl-tpl-tab-group {
  display: inline-flex;
  gap: 6px;
}

.dsh-cl-tpl-tab {
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-cl-tpl-tab.is-active {
  border-color: var(--dsw-focus-ring-color, #5e6ad2);
  background: rgba(94, 106, 210, 0.12);
  color: var(--dsw-focus-ring-color, #4752b8);
}

.dsh-cl-tpl-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dsh-cl-tpl-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-tpl-hint {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.65));
}

.dsh-cl-tpl-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12px;
  line-height: 1.5;
  resize: vertical;
}

.dsh-cl-tpl-textarea:focus {
  outline: 2px solid var(--dsw-focus-ring-color, #5e6ad2);
  outline-offset: -1px;
}

/* --- F1: Collapsible long user prompt bubble ------------------------------ */
[data-message-bubble][data-cl-bubble-collapsed="1"] {
  position: relative !important;
  max-height: 360px !important;
  overflow: hidden !important;
}

[data-message-bubble][data-cl-bubble-collapsed="0"] {
  position: relative !important;
  max-height: none !important;
  overflow: visible !important;
}

.dsh-cl-bubble-toggle-bar {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  pointer-events: none;
  z-index: 2;
}

[data-message-bubble][data-cl-bubble-collapsed="1"] > .dsh-cl-bubble-toggle-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 36px 16px 10px;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    var(--dsw-specific-bubble, #dedad3) 56%,
    var(--dsw-specific-bubble, #dedad3) 100%
  );
  border-bottom-left-radius: inherit;
  border-bottom-right-radius: inherit;
}

[data-message-bubble][data-cl-bubble-collapsed="0"] > .dsh-cl-bubble-toggle-bar {
  position: static;
  padding: 8px 0 0;
  background: none;
}

.dsh-cl-bubble-toggle-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px;
  margin-left: -4px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: color 0.14s ease, background 0.14s ease;
}

.dsh-cl-bubble-toggle-btn:hover {
  color: var(--dsw-alias-label-primary, #1b1b1b);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

/* --- Sent annotation stripped user bubble body ---------------------------- */
.dsh-cl-md-raw {
  display: none !important;
}

.dsh-cl-md-view {
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  font-weight: inherit;
  color: inherit;
  word-break: break-word;
}

.dsh-cl-md-view > :first-child { margin-top: 0 !important; }
.dsh-cl-md-view > :last-child { margin-bottom: 0 !important; }

.dsh-cl-md-view p {
  margin: 0.45em 0;
  white-space: pre-wrap;
}

/* --- Long paste .txt file preview/edit modal ------------------------------ */
.dsh-cl-txt-dialog {
  width: min(680px, calc(100vw - 36px));
  max-height: calc(100vh - 72px);
  display: flex;
  flex-direction: column;
}

.dsh-cl-txt-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0 0 10px;
  font-size: 12.5px;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.72));
}

.dsh-cl-txt-area {
  width: 100%;
  min-height: 260px;
  max-height: 55vh;
  box-sizing: border-box;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: var(--dsw-alias-bg-base, #e8e5df);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 13.5px;
  line-height: 1.65;
  resize: vertical;
  outline: none;
  margin-bottom: 14px;
}

.dsh-cl-txt-area:focus {
  border-color: var(--dsw-focus-ring-color, #5e6ad2);
}

/* --- F2: ChatGPT-style Writing Block & Email Block ------------------------ */
.dsh-cl-wblock {
  margin-top: 14px;
  margin-bottom: 10px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.11));
  background: var(--dsw-alias-bg-layer-1, #f3f1ed);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  overflow: hidden;
  font-family: var(--dsh-font-family-text, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif);
}

.dsh-cl-wblock-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px 6px 18px;
  min-height: 36px;
}

.dsh-cl-wblock-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.58));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  user-select: none;
}

.dsh-cl-wblock-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.dsh-cl-wblock-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 28px;
  height: 28px;
  padding: 0 7px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.72));
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.dsh-cl-wblock-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-wblock-btn.is-copied {
  color: #1f8a4c;
}

.dsh-cl-wblock-body {
  padding: 4px 20px 18px;
  font-size: var(--dsh-content-font-size, 18px);
  line-height: 1.68;
  font-weight: 430;
  word-break: break-word;
}

.dsh-cl-wblock-body > :first-child { margin-top: 0 !important; }
.dsh-cl-wblock-body > :last-child { margin-bottom: 0 !important; }

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body p {
  margin: 0.72em 0 !important;
  white-space: pre-wrap;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body :is(h1, h2, h3, h4) {
  margin: 1em 0 0.45em !important;
  font-weight: 650 !important;
  line-height: 1.4 !important;
}
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body h1 { font-size: 1.18em !important; }
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body h2 { font-size: 1.1em !important; }
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body :is(h3, h4) { font-size: 1.03em !important; }

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body :is(ul, ol) {
  margin: 0.65em 0 !important;
  padding-left: 1.5em !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body li {
  margin: 0.25em 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body blockquote {
  margin: 0.7em 0 !important;
  padding-left: 14px;
  border-left: 2.5px solid var(--dsw-alias-border-l3, rgba(27, 27, 27, 0.22));
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] .dsh-cl-wblock-body hr {
  margin: 0.9em 0 !important;
  border: none;
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
}

.dsh-cl-wblock-email-meta {
  padding: 2px 20px 0;
}

.dsh-cl-wblock-email-to {
  padding: 6px 0 10px;
  font-size: 13.5px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.6));
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.09));
}

.dsh-cl-wblock-email-subject {
  padding: 11px 0 12px;
  font-size: calc(var(--dsh-content-font-size, 18px) * 1.02);
  font-weight: 560;
  line-height: 1.45;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.09));
  margin-bottom: 10px;
}

.dsh-cl-email-addr {
  text-decoration: underline dotted var(--dsw-alias-border-l3, rgba(27, 27, 27, 0.35));
  text-underline-offset: 3px;
}

/* --- F6: Code block soft-wrap & collapsible long code --------------------- */
.dsh-cl-code-tools {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  margin-right: 4px;
  flex-shrink: 0;
}

.dsh-cl-code-tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.72));
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 11.5px;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.dsh-cl-code-tool-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-code-tool-btn.is-active {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.08));
  border-color: var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-weight: 500;
}

.md-code-block[data-cl-code-wrap="1"] [data-code-block-content],
.md-code-block[data-cl-code-wrap="1"] pre,
.md-code-block[data-cl-code-wrap="1"] code {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere !important;
  word-break: break-word !important;
}

.md-code-block[data-cl-code-collapsed="1"] [data-code-block-content] {
  position: relative !important;
  max-height: 420px !important;
  overflow: hidden !important;
}

.dsh-cl-code-expand-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 26px 12px 10px;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    var(--dsw-alias-markdown-code-block, #dcd9d2) 55%,
    var(--dsw-alias-markdown-code-block, #dcd9d2) 100%
  );
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 3;
}

.md-code-block:not([data-cl-code-collapsed="1"]) .dsh-cl-code-expand-bar {
  display: none;
}

.dsh-cl-code-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.18));
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.dsh-cl-code-expand-btn:hover {
  border-color: var(--dsw-alias-border-l4, rgba(27, 27, 27, 0.3));
}

/* --- F8: In-place user prompt edit & resend ------------------------------- */
.dsh-cl-edit-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  cursor: pointer;
  vertical-align: middle;
  transition: opacity 0.14s ease, background 0.14s ease;
}

.dsh-cl-edit-btn:hover {
  opacity: 1;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

.dsh-cl-edit-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(680px, 100%);
  min-width: min(420px, 72vw);
  padding: 12px 14px;
  border-radius: 18px;
  border: 1.5px solid var(--dsw-focus-ring-color, #5e6ad2);
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.1);
}

.dsh-cl-edit-textarea {
  width: 100%;
  min-height: 88px;
  max-height: 420px;
  box-sizing: border-box;
  padding: 4px 2px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 15px;
  line-height: 1.6;
  resize: vertical;
}

.dsh-cl-edit-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.dsh-cl-edit-hint {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.58));
}

.dsh-cl-edit-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

/* --- F10: In-conversation Ctrl+F floating search bar ---------------------- */
.dsh-cl-find-bar {
  position: fixed;
  top: 52px;
  right: 22px;
  z-index: 2147483050;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 12px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: var(--dsw-alias-bg-overlay, #f4f2ef);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 13px;
}

.dsh-cl-find-input {
  width: 210px;
  height: 28px;
  padding: 0 6px;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 13px;
}

.dsh-cl-find-count {
  min-width: 54px;
  text-align: center;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.58));
  font-variant-numeric: tabular-nums;
  user-select: none;
}

.dsh-cl-find-count.is-empty {
  color: #c53929;
}

.dsh-cl-find-sep {
  width: 1px;
  height: 16px;
  background: var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.12));
}

.dsh-cl-find-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 26px;
  padding: 0 5px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.76));
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}

.dsh-cl-find-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.07));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-find-btn.is-active {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.1));
  color: var(--dsw-alias-brand-primary, #5e6ad2);
}

.dsh-cl-find-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

::highlight(dsh-cl-find-all) {
  background-color: rgba(255, 214, 70, 0.48);
  color: inherit;
}

::highlight(dsh-cl-find-current) {
  background-color: rgba(255, 149, 0, 0.78);
  color: #111111;
}

/* --- F2+: Writing Block selection "Ask for changes" floating bar ---------- */
body.dsh-cl-wblock-selecting [data-selection-action-bar] {
  display: none !important;
}

::highlight(dsh-cl-ask-edit) {
  background-color: rgba(124, 134, 214, 0.28);
  color: inherit;
}

.dsh-cl-ask-pop {
  position: fixed;
  z-index: 2147483060;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-overlay, #f7f6f3);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
  font-family: var(--dsh-font-family-text, sans-serif);
  transform: translate(-50%, -100%);
}

.dsh-cl-ask-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-cl-ask-trigger:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
}

.dsh-cl-ask-form {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 5px 4px 14px;
  width: min(360px, calc(100vw - 32px));
}

.dsh-cl-ask-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 13.5px;
}

.dsh-cl-ask-send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: var(--dsw-alias-label-primary, #1b1b1b);
  color: var(--dsw-alias-bg-overlay, #ffffff);
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 0.14s ease, transform 0.12s ease;
}

.dsh-cl-ask-send:disabled {
  opacity: 0.35;
  cursor: default;
}

.dsh-cl-ask-send:hover:not(:disabled) {
  opacity: 0.86;
}

/* --- F15: Selection annotation action, numbered cards & highlights -------- */
.dsh-cl-sel-annotate-btn {
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font: var(--dsw-font-xs-13, 500 13px/1.4 var(--dsh-font-family-text, sans-serif));
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-left: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.13));
  border-radius: 0;
  padding: 5px 11px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dsh-cl-sel-annotate-btn:focus-visible,
.dsh-cl-sel-annotate-btn:hover {
  background: var(--dsw-alias-button-floating-hover, rgba(0, 0, 0, 0.06));
}

::highlight(dsh-cl-anno-draft) {
  background-color: rgba(88, 132, 232, 0.34);
  color: inherit;
}

::highlight(dsh-cl-anno-hover) {
  background-color: rgba(66, 133, 244, 0.32);
  color: inherit;
}

::highlight(dsh-cl-anno-focus) {
  background-color: rgba(66, 133, 244, 0.42);
  color: inherit;
}

/* Visually enable native send arrow when queued annotation cards exist even if editor text is empty */
[data-composer-card].dsh-cl-has-anno button[disabled][aria-label*="发送"],
[data-composer-card].dsh-cl-has-anno button[disabled][aria-label*="Send" i] {
  opacity: 1 !important;
  cursor: pointer !important;
  filter: none !important;
}

.dsh-cl-anno-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 12px 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.08));
  font-family: var(--dsh-font-family-text, sans-serif);
}

.dsh-cl-sent-anno-row {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
  width: 100%;
  margin-bottom: 6px;
  font-family: var(--dsh-font-family-text, sans-serif);
}

[data-message-bubble][data-cl-bubble-empty-after-anno="1"]:not([data-cl-editing="1"]) {
  display: none !important;
}

.dsh-cl-anno-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.04));
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  user-select: none;
  transition: background 0.12s ease, border-color 0.12s ease;
}

.dsh-cl-anno-pill:hover,
.dsh-cl-anno-pill.is-open {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.075));
  border-color: var(--dsw-alias-border-l3, rgba(27, 27, 27, 0.24));
}

/* Native blue quote (原生蓝) click-to-jump cursor + 1:1 mirror inside stripped bubbles */
[data-quote-preview-text] {
  cursor: pointer;
}

[data-quote-preview-text]:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.dsh-cl-native-blue-quote {
  box-sizing: border-box;
  vertical-align: baseline;
  max-width: min(80%, 300px);
  color: var(--dsw-alias-state-business-primary, #3b63d9);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.45;
  align-items: baseline;
  gap: 4px;
  margin: 0;
  padding: 0;
  display: inline-flex;
  cursor: pointer;
}

.dsh-cl-native-blue-quote-mark {
  flex-shrink: 0;
  transform: translateY(2px);
}

.dsh-cl-native-blue-quote-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-cl-native-blue-quote:hover .dsh-cl-native-blue-quote-text {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.dsh-cl-quote-hovercard {
  position: fixed;
  z-index: 2147483080;
  max-width: min(440px, calc(100vw - 32px));
  max-height: 260px;
  overflow-y: auto;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.15));
  background: var(--dsw-alias-bg-overlay, #f5f4f0);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 14px;
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  pointer-events: none;
}

.dsh-cl-iv-apply-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: 999px;
  background: #1f9d55;
  color: #ffffff;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: opacity 0.14s ease;
}

.dsh-cl-iv-apply-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.dsh-cl-iv-apply-btn:disabled {
  opacity: 0.36;
  cursor: default;
}

.dsh-cl-anno-chip-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: #2d7ff9;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.dsh-cl-anno-chip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.55));
  font-size: 11px;
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-cl-anno-chip-x:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.09));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-anno-menu-item {
  width: 100%;
  padding: 7px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: inherit;
  font-size: 13px;
  text-align: center;
  cursor: pointer;
}

.dsh-cl-anno-menu-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

.dsh-cl-anno-menu-item.is-danger {
  color: #b52c1f;
}

.dsh-cl-anno-popover {
  position: fixed;
  z-index: 2147483070;
  width: min(400px, calc(100vw - 32px));
  max-height: 360px;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-overlay, #f5f4f0);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.18);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 13px;
  line-height: 1.5;
  overflow: hidden;
}

.dsh-cl-anno-popover-list {
  overflow-y: auto;
  padding: 6px;
}

.dsh-cl-anno-item {
  padding: 10px 12px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.12s ease;
}

.dsh-cl-anno-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.07));
}

.dsh-cl-anno-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 500;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.65));
  margin-bottom: 4px;
}

.dsh-cl-anno-item-acts {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.dsh-cl-anno-item-quote {
  color: var(--dsw-alias-label-primary, #1b1b1b);
  white-space: pre-wrap;
  word-break: break-word;
}

.dsh-cl-anno-item-note {
  margin-top: 5px;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.78));
  font-size: 12.5px;
  white-space: pre-wrap;
}

.dsh-cl-anno-popover-foot {
  display: flex;
  justify-content: flex-end;
  padding: 8px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.09));
}

/* Floating comment editor card (matches ChatGPT Fig 2: textarea + trash / cancel / save) */
.dsh-cl-anno-editor {
  position: fixed;
  z-index: 2147483075;
  width: min(320px, calc(100vw - 32px));
  padding: 12px 12px 10px;
  border-radius: 16px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-overlay, #f5f4f0);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: var(--dsh-font-family-text, sans-serif);
}

.dsh-cl-anno-editor-ta {
  width: 100%;
  min-height: 44px;
  max-height: 150px;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.5;
  box-sizing: border-box;
}

.dsh-cl-anno-editor-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-cl-anno-editor-btns {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dsh-cl-anno-editor-cancel {
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  border: none;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-cl-anno-editor-save {
  height: 28px;
  padding: 0 13px;
  border-radius: 999px;
  border: none;
  background: var(--dsw-alias-label-primary, #1b1b1b);
  color: var(--dsw-alias-bg-overlay, #ffffff);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-cl-anno-editor-save:hover { opacity: 0.88; }

/* Lightweight floating blue numbered badge anchored at end of annotated text (mounted only when annotations exist) */
.dsh-cl-anno-badges-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 40;
}

.dsh-cl-anno-badge {
  position: fixed;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border: 1.5px solid #ffffff;
  border-radius: 999px 999px 999px 4px;
  background: #3b7be5;
  color: #ffffff;
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(59, 123, 229, 0.35);
  transform: translate(4px, -75%);
  transition: transform 0.12s ease, background 0.12s ease;
}

.dsh-cl-anno-badge:hover {
  background: #2b68cf;
  transform: translate(4px, -75%) scale(1.08);
}

/* --- F17: Clean horizontal card grid for multi-image & single-image replies - */
.dsh-cl-img-group {
  display: inline-flex !important;
  vertical-align: top;
  align-items: center;
  justify-content: center;
  margin-top: 8px !important;
  margin-bottom: 10px !important;
  margin-right: 10px !important;
  box-sizing: border-box;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.1));
  background: rgba(0, 0, 0, 0.045);
  transition: border-color 140ms ease, transform 140ms ease;
}

body[data-ds-dark-theme] .dsh-cl-img-group {
  background: rgba(255, 255, 255, 0.05);
}

.dsh-cl-img-group:hover {
  border-color: var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.22));
}

.dsh-cl-img-group[data-cl-img-cols="2"] {
  width: calc(50% - 6px);
  max-width: 340px;
  height: 290px;
}

.dsh-cl-img-group[data-cl-img-cols="3"] {
  width: calc(33.333% - 8px);
  max-width: 280px;
  height: 230px;
}

.dsh-cl-img-group[data-cl-img-cols="2"]:last-of-type,
.dsh-cl-img-group[data-cl-img-last="1"] {
  margin-right: 0 !important;
}

.dsh-cl-img-group > button[class*="imageButton"] {
  display: flex !important;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  cursor: zoom-in;
}

.dsh-cl-img-group > button[class*="imageButton"] img {
  width: 100%;
  height: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 13px;
  background: transparent !important;
}

/* Multiple images inside the same <p> paragraph */
.dsh-cl-img-inline-row {
  display: flex !important;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 10px;
  margin: 10px 0 12px !important;
}

.dsh-cl-img-inline-row > button[class*="imageButton"] {
  flex: 1 1 200px;
  max-width: 340px;
  height: 250px;
  display: flex !important;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.1));
  background: rgba(0, 0, 0, 0.045);
  cursor: zoom-in;
}

body[data-ds-dark-theme] .dsh-cl-img-inline-row > button[class*="imageButton"] {
  background: rgba(255, 255, 255, 0.05);
}

.dsh-cl-img-inline-row > button[class*="imageButton"] img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 13px;
  background: transparent !important;
}

/* Single standalone image polish (rounded card with subtle mat for transparent PNGs) */
.dsh-cl-img-single {
  display: inline-flex !important;
  max-width: min(480px, 100%);
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.1));
  background: rgba(0, 0, 0, 0.04);
  margin: 10px 0 12px !important;
}

body[data-ds-dark-theme] .dsh-cl-img-single {
  background: rgba(255, 255, 255, 0.045);
}

.dsh-cl-img-single > button[class*="imageButton"] {
  display: block;
  width: 100%;
  padding: 0;
  cursor: zoom-in;
}

.dsh-cl-img-single > button[class*="imageButton"] img {
  display: block;
  max-width: 100%;
  max-height: 400px;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 13px;
  background: transparent !important;
}

/* --- Enhanced Markdown Table Card + Top Action Bar (Copy / CSV / Fullscreen) */
.dsh-cl-tbl-head {
  position: sticky;
  left: 0;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 36px;
  padding: 0 12px 0 16px;
  background: var(--dsw-alias-markdown-code-block-banner, rgba(0, 0, 0, 0.035));
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.09));
  font-family: var(--dsh-font-family-text, sans-serif);
  user-select: none;
}

body[data-ds-dark-theme] .dsh-cl-tbl-head {
  background: rgba(255, 255, 255, 0.045);
}

.dsh-cl-tbl-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.68));
}

.dsh-cl-tbl-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.dsh-cl-tbl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.65));
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.dsh-cl-tbl-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.07));
  color: var(--dsw-alias-label-primary, #1b1b1b);
}

.dsh-cl-tbl-btn.is-done {
  color: #1f8b4c;
}

/* Fullscreen table preview modal */
.dsh-cl-tbl-modal {
  position: fixed;
  inset: 0;
  z-index: 2147483150;
  background: rgba(16, 16, 18, 0.62);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  font-family: var(--dsh-font-family-text, sans-serif);
}

.dsh-cl-tbl-modal-card {
  width: min(1280px, 94vw);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.16));
  background: var(--dsw-alias-bg-overlay, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.28);
  overflow: hidden;
}

.dsh-cl-tbl-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px 10px 18px;
  background: var(--dsw-alias-markdown-code-block-banner, rgba(0, 0, 0, 0.035));
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.1));
}

.dsh-cl-tbl-modal-body {
  flex: 1 1 auto;
  overflow: auto;
  padding: 0;
}

.dsh-cl-tbl-modal-body table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14.5px;
  line-height: 1.6;
}

.dsh-cl-tbl-modal-body th,
.dsh-cl-tbl-modal-body td {
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.09));
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.06));
  vertical-align: top;
}

.dsh-cl-tbl-modal-body th:last-child,
.dsh-cl-tbl-modal-body td:last-child {
  border-right: none;
}

.dsh-cl-tbl-modal-body thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--dsw-alias-bg-layer-1, #f6f6f7);
  font-weight: 650;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
}

.dsh-cl-tbl-modal-body tbody tr:last-child td {
  border-bottom: none;
}

/* --- F18: Lightweight fullscreen Image Viewer, 7-in-1 Annotator & Comments - */
.dsh-cl-iv-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483200;
  background: rgba(18, 18, 20, 0.84);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  user-select: none;
  font-family: var(--dsh-font-family-text, sans-serif);
}

.dsh-cl-iv-close {
  position: fixed;
  top: 18px;
  right: 20px;
  z-index: 5;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 50%;
  background: rgba(34, 34, 38, 0.82);
  color: #f4f4f6;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.14s ease;
}

.dsh-cl-iv-close:hover {
  background: rgba(58, 58, 64, 0.95);
}

.dsh-cl-iv-counter {
  position: fixed;
  top: 22px;
  left: 22px;
  z-index: 5;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(34, 34, 38, 0.72);
  color: rgba(255, 255, 255, 0.86);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.dsh-cl-iv-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 56px 40px 132px;
  box-sizing: border-box;
}

.dsh-cl-iv-frame {
  position: relative;
  display: inline-block;
  transform-origin: center center;
  will-change: transform;
  line-height: 0;
}

.dsh-cl-iv-img {
  display: block;
  max-width: min(86vw, 1500px);
  max-height: calc(100vh - 200px);
  border-radius: 12px;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.45);
  pointer-events: none;
}

.dsh-cl-iv-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 12px;
  touch-action: none;
}

.dsh-cl-iv-pins {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.dsh-cl-iv-pin {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid #ffffff;
  background: #d93829;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
}

.dsh-cl-iv-pin-pop {
  position: fixed;
  z-index: 2147483220;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 12px;
  border-radius: 12px;
  border: 1px solid rgba(0, 0, 0, 0.14);
  background: #f5f4f0;
  color: #1b1b1b;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  width: min(300px, calc(100vw - 32px));
}

.dsh-cl-iv-pin-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 28px;
  border: none;
  outline: none;
  background: transparent;
  color: #1b1b1b;
  font-size: 13px;
}

.dsh-cl-iv-text-editor {
  position: fixed;
  z-index: 2147483220;
  min-width: 120px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1.5px solid #d93829;
  background: rgba(255, 255, 255, 0.94);
  color: #1b1b1b;
  font-size: 15px;
  font-weight: 600;
  outline: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
}

.dsh-cl-iv-dock {
  position: fixed;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: min(620px, calc(100vw - 32px));
  pointer-events: none;
}

.dsh-cl-iv-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  background: #f3f2ee;
  color: #1b1b1b;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.28);
  position: relative;
}

.dsh-cl-iv-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 34px;
  height: 32px;
  padding: 0 9px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: #242424;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.12s ease;
}

.dsh-cl-iv-tool:hover:not(:disabled) {
  background: rgba(0, 0, 0, 0.06);
}

.dsh-cl-iv-tool.is-active {
  background: rgba(0, 0, 0, 0.1);
}

.dsh-cl-iv-tool:disabled {
  opacity: 0.32;
  cursor: default;
}

.dsh-cl-iv-sep {
  width: 1px;
  height: 18px;
  background: rgba(0, 0, 0, 0.14);
  margin: 0 2px;
}

.dsh-cl-iv-color-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid rgba(0, 0, 0, 0.18);
  display: inline-block;
}

.dsh-cl-iv-subpop {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 999px;
  background: #f5f4f0;
  border: 1px solid rgba(0, 0, 0, 0.12);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.26);
}

.dsh-cl-iv-composer {
  pointer-events: auto;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 16px;
  border-radius: 999px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  background: #f5f4f0;
  color: #1b1b1b;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  box-sizing: border-box;
}

.dsh-cl-iv-composer-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  border: none;
  outline: none;
  background: transparent;
  color: #1b1b1b;
  font-family: inherit;
  font-size: 13.5px;
}

.dsh-cl-iv-composer-badge {
  font-size: 11.5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(217, 56, 41, 0.12);
  color: #b52c1f;
  white-space: nowrap;
  flex-shrink: 0;
}
`

    function buildRuntimeCss(cfg) {
      const chunks = []

      // Feature: hide built-in Like ("好的回答") / Dislike ("有问题的回答") buttons
      if (cfg.features.hideFeedbackButtons) {
        chunks.push(`
/* --- Hide built-in message feedback (Like / Dislike) buttons -------------- */
[data-clock="end"] button[aria-pressed],
[data-clock="end"] button[aria-label="好的回答"],
[data-clock="end"] button[aria-label="有问题的回答"],
[data-clock="end"] button[aria-label="Good response"],
[data-clock="end"] button[aria-label="Bad response"] {
  display: none !important;
}
`)
      }

      // Feature: simplify sidebar top navigation (keep only "Plugins", hide unpinnable entries & "More")
      if (cfg.features.sidebarPluginsOnly) {
        chunks.push(`
/* --- Keep only "Plugins" in sidebar top navigation ------------------------ */
[class*="panelList"] [class*="panelEntry"]:has([class*="panelUnpin"]),
[class*="panelList"] [class*="moreAnchor"] {
  display: none !important;
}
`)
      }

      // Feature: reorder Plugin Manager "Installed" groups (Installed -> Experimental -> Built-in)
      if (cfg.features.reorderPluginGroups) {
        chunks.push(`
/* --- Reorder Plugin Manager installed groups ------------------------------ */
[class*="installedPanel"] [data-plugin-group="bundles"] {
  order: 1 !important;
}
[class*="installedPanel"] [data-plugin-group="extensions"] {
  order: 2 !important;
}
[class*="installedPanel"] [data-plugin-group="basic"] {
  order: 3 !important;
}
`)
      }

      if (!cfg.appearance.enabled) {
        return chunks.join('\n')
      }

      const l = cfg.appearance.layout
      const t = cfg.appearance.typography
      const c = cfg.appearance.colors

      // --dsh-content-font-delta in DSH native CSS is font-size delta from 14px baseline (controls icons & tool rows);
      // keep answer line-height decoupled on markdown container so icons scale 1:1 with answerFontSize.
      const answerFontDelta = Math.max(-2, Math.round(t.answerFontSize - 14))
      const answerLeading = Math.max(t.answerFontSize + 2, Math.round(t.answerFontSize * t.answerLineHeight))
      const actionBtnSize = Math.max(26, t.answerFontSize + 10)
      const h1Size = Math.round(t.answerFontSize * 1.5)
      const h2Size = Math.round(t.answerFontSize * 1.3)
      const h3Size = Math.round(t.answerFontSize * 1.2)
      const promptLeading = (t.promptFontSize * 1.65).toFixed(1)
      const composerLeading = (t.composerFontSize * 1.65).toFixed(1)
      const sidebarItemLeading = (t.sidebarItemFontSize * 1.43).toFixed(2)
      const tableFontSize = Math.max(13, Math.round(t.answerFontSize * 0.85))

      chunks.push(`
/* --- Typography & Fonts --------------------------------------------------- */
body {
  --dsh-content-font-size: ${t.answerFontSize}px !important;
  --dsh-content-font-delta: ${answerFontDelta}px !important;
  --dsw-radius-panel: ${FIXED_CORNER_RADIUS_PX}px;
  --dsw-radius-xl: ${FIXED_CORNER_RADIUS_PX}px;
  --dsh-font-family-text: "Inter Medium", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  font-family: "Inter Medium", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  font-optical-sizing: auto;
}

/* --- Message Action Icons (1:1 scale with answerFontSize) ----------------- */
[data-clock="start"] button svg,
[data-clock="end"] button svg {
  width: ${t.answerFontSize}px !important;
  height: ${t.answerFontSize}px !important;
}

.dsh-cl-del-btn,
.dsh-cl-edit-btn {
  width: ${actionBtnSize}px;
  height: ${actionBtnSize}px;
}

/* --- Answers & Paragraph Rhythm ------------------------------------------- */
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] {
  font-weight: ${t.answerFontWeight};
  line-height: ${answerLeading}px;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] p {
  margin: ${l.paragraphTop}px 0 ${l.paragraphBottom}px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(h1, h2, h3, h4, h5, h6) {
  margin: ${l.headingTop}px 0 ${l.headingBottom}px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] h1 {
  font-size: ${h1Size}px !important;
  line-height: ${Math.round(h1Size * 1.35)}px !important;
  font-weight: 700 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] h2 {
  font-size: ${h2Size}px !important;
  line-height: ${Math.round(h2Size * 1.4)}px !important;
  font-weight: 700 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] h3 {
  font-size: ${h3Size}px !important;
  line-height: ${Math.round(h3Size * 1.45)}px !important;
  font-weight: 700 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(h4, h5, h6) {
  font-size: ${t.answerFontSize}px !important;
  line-height: ${answerLeading}px !important;
  font-weight: 600 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] > :is(ul, ol) {
  margin: ${l.paragraphTop}px 0 ${l.paragraphBottom}px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] li > :is(ul, ol) {
  margin: 4px 0 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] li > p {
  margin: 4px 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] > :is([class*="tableScroll"], [class*="fenceSeat"], .md-code-block) {
  margin-top: ${l.paragraphTop}px !important;
  margin-bottom: ${l.paragraphBottom}px !important;
}

/* --- Card-style Markdown Tables (preserves wide-table margin-left!) ------- */
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] {
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.14));
  background: var(--dsw-alias-bg-overlay, #f8f7f4);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 0 !important;
}

body[data-ds-dark-theme] [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] {
  background: var(--dsw-alias-bg-layer-1, rgba(255, 255, 255, 0.03));
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"]::-webkit-scrollbar {
  height: 7px;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"]::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.2));
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"]::-webkit-scrollbar-track {
  background: transparent;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] table {
  border-collapse: collapse;
  min-width: 100%;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] thead th {
  background: rgba(0, 0, 0, 0.022);
  font-size: ${tableFontSize}px !important;
  line-height: 1.5 !important;
  font-weight: 650 !important;
  color: var(--dsw-alias-label-primary, #1b1b1b);
  padding: 12px 16px !important;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.12)) !important;
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.07));
  vertical-align: middle;
}

body[data-ds-dark-theme] [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] thead th {
  background: rgba(255, 255, 255, 0.03);
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] tbody td {
  font-size: ${tableFontSize}px !important;
  line-height: 1.58 !important;
  font-weight: ${t.answerFontWeight};
  color: var(--dsw-alias-label-primary, #1b1b1b);
  padding: 12px 16px !important;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.08)) !important;
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(27, 27, 27, 0.06));
  vertical-align: top;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] th:last-child,
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] td:last-child {
  border-right: none;
  padding-right: 16px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] th:first-child,
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] td:first-child {
  padding-left: 16px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] tbody tr:last-child td {
  border-bottom: none !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"] table code {
  font-size: 0.88em !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] blockquote {
  margin: ${l.paragraphTop}px 0 ${l.paragraphBottom}px !important;
  padding-left: 14px;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] hr {
  margin: ${l.paragraphTop + 8}px 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] > :first-child,
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(li, blockquote) > :first-child {
  margin-top: 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] > :last-child,
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(li, blockquote) > :last-child {
  margin-bottom: 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] li::marker {
  line-height: ${answerLeading}px;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(ul, ol) {
  padding-left: ${l.listIndent}px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] li:not(:first-child) {
  margin-top: 0 !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :not(pre) > code {
  font-size: 1em !important;
}

/* --- Prompts (user bubble, fixed 60% width & 22px radius, zero :has()) ---- */
[data-slot="conversation.chat.flow"] [class*="userStack"] {
  max-width: ${FIXED_PROMPT_MAX_WIDTH_PCT}% !important;
}

body [data-message-bubble] {
  max-width: 100%;
  padding: 10px 16px;
  border-radius: ${FIXED_CORNER_RADIUS_PX}px;
  font-size: ${t.promptFontSize}px;
  line-height: ${promptLeading}px;
  font-weight: ${t.answerFontWeight};
}

/* --- Composer (fixed 22px radius) ----------------------------------------- */
body [data-composer-card] {
  font-size: ${t.composerFontSize}px;
  line-height: ${composerLeading}px;
  font-weight: ${t.answerFontWeight};
  border-radius: ${FIXED_CORNER_RADIUS_PX}px;
  box-shadow:
    rgba(0, 0, 0, 0.04) 0px 0px 0px 1px,
    rgba(0, 0, 0, 0.04) 0px 2px 8px 0px,
    rgba(0, 0, 0, 0.024) 0px 4px 80px 8px;
}

/* --- Sidebar -------------------------------------------------------------- */
[data-sidebar-list-area] [role="treeitem"],
[data-sidebar-list-area] [role="treeitem"] [class*="title"] {
  font-size: ${t.sidebarItemFontSize}px;
  line-height: ${sidebarItemLeading}px;
  font-weight: 430;
}

[data-sidebar-workspace-header],
[data-sidebar-workspace-header] [class*="sectionLabel"] {
  font-size: 12px !important;
  line-height: 18px !important;
  font-weight: 500 !important;
}
`)

      // Option A: Light-mode palette customization only (dark mode keeps DSH native)
      if (c.enabled) {
        chunks.push(`
/* --- Custom Light Palette (Dark mode keeps DSH native) -------------------- */
body:not([data-ds-dark-theme]) {
  --dsw-alias-bg-base: ${c.bgBase};
  --dsw-alias-bg-layer-1: ${c.bgLayer1};
  --dsw-alias-bg-layer-2: ${c.bgBase};
  --dsw-alias-bg-overlay: ${c.bgOverlay};
  --dsw-specific-sidebar-fill: ${c.bgSidebar};
  --dsw-specific-input-major: ${hexToRgba(c.bgComposer, 0.95)};
  --dsw-specific-bubble: ${c.bgBubble};

  --dsw-alias-label-primary: ${c.textPrimary};
  --dsw-alias-label-secondary: ${hexToRgba(c.textPrimary, 0.733)};
  --dsw-alias-label-tertiary: ${hexToRgba(c.textPrimary, 0.65)};
  --dsw-alias-label-caption: ${hexToRgba(c.textPrimary, 0.52)};

  --dsw-alias-border-l1: ${hexToRgba(c.textPrimary, 0.097)};
  --dsw-alias-border-l2: ${hexToRgba(c.textPrimary, 0.173)};
  --dsw-alias-border-l3: ${hexToRgba(c.textPrimary, 0.173)};
  --dsw-alias-border-l4: ${hexToRgba(c.textPrimary, 0.26)};

  --dsw-alias-brand-primary: ${c.accent};
  --dsw-alias-state-business-primary: ${c.accent};
  --dsw-focus-ring-color: ${c.accent};

  --dsw-alias-interactive-bg-hover: ${hexToRgba(c.textPrimary, 0.06)};
  --dsw-alias-markdown-inline-code: ${c.bgCode};
  --dsw-alias-markdown-code-block: ${c.bgCode};
  --dsw-alias-markdown-code-block-banner: ${hexToRgba(c.textPrimary, 0.04)};
  --dsw-alias-markdown-code-segment-unselected: ${hexToRgba(c.textPrimary, 0.05)};
}

body:not([data-ds-dark-theme]) ::selection {
  background: ${hexToRgba(c.accent, 0.22)};
}
`)
      }

      return chunks.join('\n')
    }

    function releaseLegacyWidthOwnership() {
      try {
        if (localStorage.getItem(WIDTH_OWNED_KEY) === '1') {
          localStorage.removeItem(WIDTH_OWNED_KEY)
        }
      } catch {}
    }

    // ── Shared React Fiber & Active Session Helpers ─────────────────────────
    function getReactFiber(el) {
      if (!el || typeof el !== 'object') return null
      try {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
        return fk ? el[fk] : null
      } catch {
        return null
      }
    }

    function getActiveFlowSessionId() {
      const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
      if (flow) {
        const sid = flow.getAttribute('data-session-id')
        if (sid) return sid
      }
      const m = location.pathname.match(/\/sessions\/([^/?#]+)/)
      return m ? decodeURIComponent(m[1]) : null
    }

    // ── Shared dialogs, toasts & message delete feature ─────────────────────
    const TRASH_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.75 4.25h10.5"/><path d="M6 4.25V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.25"/><path d="M4.25 4.25l.6 8.35a1.2 1.2 0 0 0 1.2 1.15h3.9a1.2 1.2 0 0 0 1.2-1.15l.6-8.35"/><path d="M6.75 7v4"/><path d="M9.25 7v4"/></svg>'

    function loadDeletedCacheLocal() {
      try {
        const raw = localStorage.getItem(DELETED_CACHE_KEY)
        const parsed = raw ? JSON.parse(raw) : null
        return parsed && typeof parsed === 'object' ? parsed : {}
      } catch {
        return {}
      }
    }

    function saveDeletedCacheLocal(sessionsMap) {
      try {
        localStorage.setItem(DELETED_CACHE_KEY, JSON.stringify(sessionsMap))
      } catch {}
    }

    function readFiberInfo(el) {
      let sessionId
      let seq
      let messageId
      try {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
        if (!fk) return { sessionId, seq, messageId }
        let node = el[fk]
        for (let depth = 0; node && depth < 60; depth++) {
          const p = node.memoizedProps
          if (p && typeof p === 'object') {
            if (!sessionId && typeof p.sessionId === 'string' && p.sessionId) sessionId = p.sessionId
            if (seq === undefined) {
              if (typeof p.node?.anchorSeq === 'number') seq = p.node.anchorSeq
              else if (typeof p.node?.data?.seq === 'number') seq = p.node.data.seq
              else if (typeof p.node?.data?.closing?.finalNode?.seq === 'number') seq = p.node.data.closing.finalNode.seq
              else if (typeof p.data?.seq === 'number') seq = p.data.seq
            }
            if (!messageId) {
              if (typeof p.node?.data?.closing?.finalNode?.messageId === 'string') messageId = p.node.data.closing.finalNode.messageId
              else if (typeof p.node?.data?.messageId === 'string') messageId = p.node.data.messageId
              else if (typeof p.messageId === 'string') messageId = p.messageId
            }
          }
          if (sessionId && seq !== undefined && messageId) break
          node = node.return
        }
      } catch {}
      return { sessionId, seq, messageId }
    }

    function showNoticeToast(message, { error = false, durationMs = 3400 } = {}) {
      const el = document.createElement('div')
      el.className = error ? 'dsh-cl-toast dsh-cl-toast-error' : 'dsh-cl-toast'
      el.setAttribute('role', 'status')
      el.textContent = message
      document.body.append(el)
      setTimeout(() => { el.remove() }, durationMs)
    }

    function showConfirmDialog({ title: titleText, desc: descText, confirmLabel = '确认删除', cancelLabel = '取消', danger = true, primary = false }) {
      return new Promise((resolve) => {
        const backdrop = document.createElement('div')
        backdrop.className = 'dsh-cl-confirm-backdrop'
        backdrop.setAttribute('role', 'dialog')
        backdrop.setAttribute('aria-modal', 'true')

        const dialog = document.createElement('div')
        dialog.className = 'dsh-cl-confirm-dialog'

        const title = document.createElement('h3')
        title.className = 'dsh-cl-confirm-title'
        title.textContent = titleText

        const desc = document.createElement('p')
        desc.className = 'dsh-cl-confirm-desc'
        desc.textContent = descText

        const actions = document.createElement('div')
        actions.className = 'dsh-cl-confirm-actions'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-confirm-btn'
        cancelBtn.textContent = cancelLabel

        const confirmBtn = document.createElement('button')
        confirmBtn.type = 'button'
        confirmBtn.className = danger
          ? 'dsh-cl-confirm-btn dsh-cl-confirm-btn-danger'
          : primary
            ? 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
            : 'dsh-cl-confirm-btn'
        confirmBtn.textContent = confirmLabel

        let settled = false
        const close = (result) => {
          if (settled) return
          settled = true
          window.removeEventListener('keydown', onKeyDown, true)
          backdrop.remove()
          resolve(result)
        }
        const onKeyDown = (e) => {
          if (e.isComposing) return
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false) }
          else if (e.key === 'Enter') {
            e.preventDefault()
            e.stopPropagation()
            close(document.activeElement !== cancelBtn)
          }
        }

        cancelBtn.addEventListener('click', () => close(false))
        confirmBtn.addEventListener('click', () => close(true))
        backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(false) })
        window.addEventListener('keydown', onKeyDown, true)

        actions.append(cancelBtn, confirmBtn)
        dialog.append(title, desc, actions)
        backdrop.append(dialog)
        document.body.append(backdrop)
        confirmBtn.focus()
      })
    }

    function showDeleteConfirmDialog(kind) {
      return showConfirmDialog({
        title: kind === 'user' ? '删除这条提问？' : '删除这条回答？',
        desc: kind === 'user'
          ? '将从界面移除这条提问，并同步从后续对话的上下文中剔除（不会删除对应的回答）。'
          : '将从界面移除这条回答，并同步从后续对话的上下文中剔除（不会删除你的提问）。',
        confirmLabel: '确认删除',
        danger: true,
      })
    }

    function showMoveWorkspaceDialog({ sessionTitle, workspaces }) {
      return new Promise((resolve) => {
        const currentWs = workspaces.find((w) => w.hasSession) || null
        const candidates = workspaces.filter((w) => !w.hasSession)
        if (candidates.length === 0) {
          showNoticeToast('没有其他可移入的工作区', { error: true })
          resolve(null)
          return
        }

        const backdrop = document.createElement('div')
        backdrop.className = 'dsh-cl-confirm-backdrop'
        backdrop.setAttribute('role', 'dialog')
        backdrop.setAttribute('aria-modal', 'true')

        const dialog = document.createElement('div')
        dialog.className = 'dsh-cl-confirm-dialog dsh-cl-move-dialog'

        const title = document.createElement('h3')
        title.className = 'dsh-cl-confirm-title'
        title.textContent = '移动对话到其他工作区'

        const desc = document.createElement('p')
        desc.className = 'dsh-cl-confirm-desc'
        desc.textContent = currentWs
          ? `对话「${sessionTitle}」当前位于「${currentWs.title}」，请选择要移入的目标工作区：`
          : `请选择对话「${sessionTitle}」要移入的目标工作区：`

        let selectedId = candidates[0].id
        const listEl = document.createElement('div')
        listEl.className = 'dsh-cl-move-list'

        const itemEls = []
        const updateSelection = (id) => {
          selectedId = id
          for (const { el, wsId } of itemEls) {
            el.classList.toggle('dsh-cl-move-item-active', wsId === selectedId)
          }
        }

        for (const ws of candidates) {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'dsh-cl-move-item'
          const top = document.createElement('div')
          top.className = 'dsh-cl-move-item-top'
          const nameSpan = document.createElement('span')
          nameSpan.textContent = ws.title
          const cntSpan = document.createElement('span')
          cntSpan.className = 'dsh-cl-move-item-count'
          cntSpan.textContent = `${ws.sessionCount} 条对话`
          top.append(nameSpan, cntSpan)

          const pathSpan = document.createElement('div')
          pathSpan.className = 'dsh-cl-move-item-path'
          pathSpan.textContent = ws.path

          btn.append(top, pathSpan)
          btn.addEventListener('click', () => updateSelection(ws.id))
          btn.addEventListener('dblclick', () => {
            updateSelection(ws.id)
            close({ targetWorkspaceId: selectedId, moveReferencedFiles: checkInput.checked })
          })
          itemEls.push({ el: btn, wsId: ws.id })
          listEl.append(btn)
        }
        updateSelection(selectedId)

        const checkLabel = document.createElement('label')
        checkLabel.className = 'dsh-cl-move-check'
        const checkInput = document.createElement('input')
        checkInput.type = 'checkbox'
        checkInput.checked = true
        const checkText = document.createElement('span')
        checkText.textContent = '移动本对话原工作区所有文件并更新链接（共用文件自动保留原位）'
        checkLabel.append(checkInput, checkText)

        const actions = document.createElement('div')
        actions.className = 'dsh-cl-confirm-actions'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-confirm-btn'
        cancelBtn.textContent = '取消'

        const confirmBtn = document.createElement('button')
        confirmBtn.type = 'button'
        confirmBtn.className = 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
        confirmBtn.textContent = '确认移动'

        let settled = false
        const close = (result) => {
          if (settled) return
          settled = true
          window.removeEventListener('keydown', onKeyDown, true)
          backdrop.remove()
          resolve(result)
        }
        const onKeyDown = (e) => {
          if (e.isComposing) return
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null) }
          else if (e.key === 'Enter') {
            e.preventDefault()
            e.stopPropagation()
            if (document.activeElement === cancelBtn) close(null)
            else close({ targetWorkspaceId: selectedId, moveReferencedFiles: checkInput.checked })
          }
        }

        cancelBtn.addEventListener('click', () => close(null))
        confirmBtn.addEventListener('click', () => close({
          targetWorkspaceId: selectedId,
          moveReferencedFiles: checkInput.checked,
        }))
        backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(null) })
        window.addEventListener('keydown', onKeyDown, true)

        actions.append(cancelBtn, confirmBtn)
        dialog.append(title, desc, listEl, checkLabel, actions)
        backdrop.append(dialog)
        document.body.append(backdrop)
        confirmBtn.focus()
      })
    }

    // ── Lightweight Markdown parser & renderer (used by F2 Writing Block) ──
    const PENCIL_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>'
    const COPY_DOC_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
    const CHECK_OK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
    const MAIL_OPEN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>'
    const CHEVRON_DOWN_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'
    const CHEVRON_UP_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>'

    function normalizeMarkdownSource(raw) {
      return String(raw || '')
        .replace(/\r\n?/g, '\n')
        .replace(/&#x20;|&#32;|&nbsp;/gi, ' ')
    }

    function parseInlineLite(text, { highlightEmails = false } = {}) {
      const tokens = []
      const re = /(\*\*([^*\n]+?)\*\*|`([^`\n]+?)`|\*([^*\n]+?)\*)/g
      let last = 0
      let m
      const pushPlain = (seg) => {
        if (!seg) return
        if (!highlightEmails) {
          tokens.push({ type: 'text', value: seg })
          return
        }
        const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
        let el = 0
        let em
        while ((em = emailRe.exec(seg)) !== null) {
          if (em.index > el) tokens.push({ type: 'text', value: seg.slice(el, em.index) })
          tokens.push({ type: 'email', value: em[0] })
          el = em.index + em[0].length
        }
        if (el < seg.length) tokens.push({ type: 'text', value: seg.slice(el) })
      }
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) pushPlain(text.slice(last, m.index))
        if (m[2] !== undefined) tokens.push({ type: 'strong', value: m[2] })
        else if (m[3] !== undefined) tokens.push({ type: 'code', value: m[3] })
        else if (m[4] !== undefined) tokens.push({ type: 'em', value: m[4] })
        last = m.index + m[0].length
      }
      if (last < text.length) pushPlain(text.slice(last))
      return tokens
    }

    function parseLiteMarkdownBlocks(raw) {
      const lines = normalizeMarkdownSource(raw).split('\n')
      const blocks = []
      let i = 0
      const isSpecialLine = (line) =>
        /^\s{0,3}(#{1,4})\s+/.test(line)
        || /^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)
        || /^\s*[-*•]\s+/.test(line)
        || /^\s*\d+[.)]\s+\S/.test(line)
        || /^\s*>\s?/.test(line)

      while (i < lines.length) {
        const line = lines[i]
        if (!line.trim()) { i++; continue }

        const hMatch = line.match(/^\s{0,3}(#{1,4})\s+(.*)$/)
        if (hMatch) {
          blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2].trim() })
          i++
          continue
        }
        if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
          blocks.push({ type: 'hr' })
          i++
          continue
        }
        if (/^\s*>\s?/.test(line)) {
          const qLines = []
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            qLines.push(lines[i].replace(/^\s*>\s?/, ''))
            i++
          }
          blocks.push({ type: 'blockquote', text: qLines.join('\n').trim() })
          continue
        }
        if (/^\s*[-*•]\s+/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*[-*•]\s+/, '').trim())
            i++
          }
          blocks.push({ type: 'ul', items })
          continue
        }
        if (/^\s*\d+[.)]\s+\S/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*\d+[.)]\s+\S/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '').trim())
            i++
          }
          blocks.push({ type: 'ol', items })
          continue
        }

        const pLines = []
        while (i < lines.length && lines[i].trim() && !isSpecialLine(lines[i])) {
          pLines.push(lines[i])
          i++
        }
        if (pLines.length > 0) {
          blocks.push({ type: 'p', text: pLines.join('\n') })
        }
      }
      return blocks
    }

    const ANNO_PILL_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:.76" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/></svg>'

    const DSH_QUOTE_MARK_SVG = '<svg width="16" height="16" class="dsh-cl-native-blue-quote-mark" viewBox="0 0 16 16" fill="none" aria-hidden="true"><g transform="translate(6.8 2.4)"><path d="M2.8125 0.583008L3.2002 1.16602C2.43912 1.6713 1.88491 2.41238 1.60547 3.25684H2.98926V6.70605H0V4.52148C1.96593e-05 2.70313 0.9109 1.00575 2.42578 0L2.8125 0.583008Z" fill="currentColor"/><path d="M7.50781 0.583008L7.89551 1.16602C7.13443 1.6713 6.58022 2.41238 6.30078 3.25684H7.68457V6.70605H4.69531V4.52148C4.69533 2.70313 5.60621 1.00575 7.12109 0L7.50781 0.583008Z" fill="currentColor"/></g></svg>'

    function makeNativeBlueQuoteSpan(quoteFullText) {
      const qSpan = document.createElement('span')
      qSpan.className = 'dsh-cl-native-blue-quote'
      qSpan.dataset.clQuoteFulltext = quoteFullText
      const iconHolder = document.createElement('span')
      iconHolder.innerHTML = DSH_QUOTE_MARK_SVG
      if (iconHolder.firstChild) qSpan.appendChild(iconHolder.firstChild)
      const txtSpan = document.createElement('span')
      txtSpan.className = 'dsh-cl-native-blue-quote-text'
      txtSpan.textContent = quoteFullText.replace(/\s+/g, ' ').trim()
      qSpan.appendChild(txtSpan)
      qSpan.addEventListener('mouseenter', () => {
        if (sharedAnnoPopupBridge.openQuoteHoverCard) {
          sharedAnnoPopupBridge.openQuoteHoverCard(qSpan, quoteFullText)
        }
      })
      qSpan.addEventListener('mouseleave', () => {
        if (sharedAnnoPopupBridge.closeQuoteHoverCard) {
          sharedAnnoPopupBridge.closeQuoteHoverCard()
        }
      })
      return qSpan
    }

    // Renders `> quote` + plain text inline together exactly like DSH native UserText ("“ 引用... 正文...")
    function renderNativeInlineUserRunsToDom(raw) {
      const text = String(raw || '').replace(/\r\n?/g, '\n')
      const frag = document.createDocumentFragment()
      const quoteRe = /^ {0,3}>[^\n]*(?:\n {0,3}>[^\n]*)*/gmu
      const ranges = []
      let m
      while ((m = quoteRe.exec(text)) !== null) {
        const cleaned = m[0].replace(/^ {0,3}>[ \t]?/gmu, '')
        if (cleaned.trim() !== '') {
          ranges.push({ start: m.index, end: m.index + m[0].length, quote: cleaned })
        }
      }
      if (ranges.length === 0) {
        const sp = document.createElement('span')
        sp.textContent = text
        frag.appendChild(sp)
        return frag
      }
      const appendPlain = (str) => {
        if (!str) return
        const sp = document.createElement('span')
        sp.textContent = str
        frag.appendChild(sp)
      }
      let cursor = 0
      for (const r of ranges) {
        let before = r.start
        while (before > cursor && text[before - 1] === '\n') before--
        if (before > cursor) appendPlain(text.slice(cursor, before))
        const leadNl = r.start - before
        if (before > 0 && leadNl >= 2) {
          appendPlain('\n'.repeat(leadNl - 2) || ' ')
        } else if (before > cursor && leadNl === 1) {
          appendPlain(' ')
        }
        frag.appendChild(makeNativeBlueQuoteSpan(r.quote))
        let after = r.end
        while (after < text.length && text[after] === '\n') after++
        const trailNl = after - r.end
        if (after < text.length) {
          if (trailNl >= 2) appendPlain('\n'.repeat(trailNl - 2) || ' ')
          else if (trailNl === 1) appendPlain(' ')
        }
        cursor = after
      }
      if (cursor < text.length) appendPlain(text.slice(cursor))
      return frag
    }

    function renderInlineReact(h, text, opts, keyPrefix) {
      const tokens = parseInlineLite(text, opts)
      return tokens.map((tk, idx) => {
        const k = `${keyPrefix}-${idx}`
        if (tk.type === 'text') return tk.value
        if (tk.type === 'strong') return h('strong', { key: k }, tk.value)
        if (tk.type === 'em') return h('em', { key: k }, tk.value)
        if (tk.type === 'code') return h('code', { key: k }, tk.value)
        if (tk.type === 'email') return h('span', { key: k, className: 'dsh-cl-email-addr' }, tk.value)
        return tk.value
      })
    }

    function renderLiteMarkdownToReact(h, raw, opts = {}) {
      const blocks = parseLiteMarkdownBlocks(raw)
      return blocks.map((b, idx) => {
        const k = `b-${idx}`
        if (b.type === 'hr') return h('hr', { key: k })
        if (b.type === 'heading') {
          return h(`h${Math.min(4, Math.max(1, b.level))}`, { key: k }, renderInlineReact(h, b.text, opts, k))
        }
        if (b.type === 'blockquote') {
          return h('blockquote', { key: k }, renderInlineReact(h, b.text, opts, k))
        }
        if (b.type === 'ul' || b.type === 'ol') {
          return h(
            b.type,
            { key: k },
            b.items.map((item, li) => h('li', { key: `${k}-li-${li}` }, renderInlineReact(h, item, opts, `${k}-li-${li}`))),
          )
        }
        return h('p', { key: k }, renderInlineReact(h, b.text, opts, k))
      })
    }

    function parseWritingOrEmailFence(lang, rawCode) {
      const normLang = String(lang || '').trim().toLowerCase()
      const normalized = normalizeMarkdownSource(rawCode).replace(/\n+$/, '')
      const lines = normalized.split('\n')
      let isEmail = normLang === 'email' || normLang === 'mail'
      let toVal = ''
      let subjectVal = ''
      let customTitle = ''
      let bodyStart = 0

      // Inspect top header lines (at most 5 leading non-body metadata lines)
      const headScanLimit = Math.min(lines.length, 6)
      let foundTo = false
      let foundSubj = false
      let scanIdx = 0
      while (scanIdx < headScanLimit) {
        const trimmed = lines[scanIdx].trim()
        if (!trimmed) {
          if (foundTo || foundSubj || customTitle) { scanIdx++; break }
          scanIdx++
          continue
        }
        const toM = trimmed.match(/^(?:收件人|To)\s*[:：]\s*(.*)$/i)
        if (toM && !foundTo) {
          toVal = toM[1].trim()
          foundTo = true
          scanIdx++
          continue
        }
        const subjM = trimmed.match(/^(?:主题|Subject)\s*[:：]\s*(.*)$/i)
        if (subjM && !foundSubj) {
          subjectVal = subjM[1].trim()
          foundSubj = true
          scanIdx++
          continue
        }
        const titleM = !isEmail && trimmed.match(/^(?:@?title|标题)\s*[:：]\s*(.+)$/i)
        if (titleM && !customTitle && !foundTo && !foundSubj) {
          customTitle = titleM[1].trim()
          scanIdx++
          continue
        }
        break
      }

      if (!isEmail && (foundSubj && (foundTo || /^Re:|^Fwd:/i.test(subjectVal)))) {
        isEmail = true
      }

      if (isEmail && (foundTo || foundSubj)) {
        while (scanIdx < lines.length && !lines[scanIdx].trim()) scanIdx++
        bodyStart = scanIdx
      } else if (customTitle) {
        while (scanIdx < lines.length && !lines[scanIdx].trim()) scanIdx++
        bodyStart = scanIdx
      } else {
        bodyStart = 0
      }

      const bodyText = lines.slice(bodyStart).join('\n').trim()
      const copyText = isEmail
        ? [subjectVal ? `Subject: ${subjectVal}` : '', bodyText].filter(Boolean).join('\n\n')
        : bodyText

      return {
        isEmail,
        headerLabel: isEmail ? '电子邮箱' : (customTitle || '无标题'),
        toVal,
        subjectVal,
        bodyText,
        copyText,
      }
    }

    async function copyPlainTextToClipboard(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch {}
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
        return true
      } catch {
        return false
      }
    }

    // ── F2: Official FenceLayer for ChatGPT-style Writing & Email Blocks ────
    function createWritingBlockFenceComponent(configStore) {
      if (!React || typeof React.createElement !== 'function') return null
      const h = React.createElement

      return function ChatGptWritingFenceLayer({ lang, code, children }) {
        const cfg = React.useSyncExternalStore(configStore.subscribe, configStore.getSnapshot)
        const [copied, setCopied] = React.useState(false)
        const timerRef = React.useRef(null)

        React.useEffect(() => () => {
          if (timerRef.current) clearTimeout(timerRef.current)
        }, [])

        const enabled = Boolean(cfg.features.writingBlock)
        const parsed = React.useMemo(
          () => (enabled ? parseWritingOrEmailFence(lang, code || '') : null),
          [enabled, lang, code],
        )

        if (!enabled || !parsed) return children || null

        const handleCopy = async (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          const ok = await copyPlainTextToClipboard(parsed.copyText)
          if (ok) {
            setCopied(true)
            if (timerRef.current) clearTimeout(timerRef.current)
            timerRef.current = setTimeout(() => setCopied(false), 1800)
          }
        }

        const handleOpenMail = (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          const params = []
          if (parsed.subjectVal) params.push(`subject=${encodeURIComponent(parsed.subjectVal)}`)
          if (parsed.bodyText) params.push(`body=${encodeURIComponent(parsed.bodyText)}`)
          const mailto = `mailto:${encodeURIComponent(parsed.toVal || '')}${params.length ? '?' + params.join('&') : ''}`
          if (mailto.length > 1900) {
            copyPlainTextToClipboard(parsed.bodyText || parsed.copyText)
            const shortParams = parsed.subjectVal ? [`subject=${encodeURIComponent(parsed.subjectVal)}`] : []
            const shortMailto = `mailto:${encodeURIComponent(parsed.toVal || '')}${shortParams.length ? '?' + shortParams.join('&') : ''}`
            try { window.open(shortMailto, '_blank') } catch {}
            showNoticeToast('邮件正文较长，已自动复制到剪贴板，请在邮件客户端直接粘贴', { durationMs: 3600 })
            return
          }
          try { window.open(mailto, '_blank') } catch {}
        }

        return h('div', { className: 'dsh-cl-wblock', 'data-cl-writing-block': parsed.isEmail ? 'email' : 'doc' },
          h('div', { className: 'dsh-cl-wblock-head' },
            h('span', { className: 'dsh-cl-wblock-title' }, parsed.headerLabel),
            h('div', { className: 'dsh-cl-wblock-actions' },
              h('button', {
                type: 'button',
                className: `dsh-cl-wblock-btn${copied ? ' is-copied' : ''}`,
                title: copied ? '已复制' : '复制正文',
                'aria-label': copied ? '已复制' : '复制正文',
                onClick: handleCopy,
                dangerouslySetInnerHTML: { __html: copied ? CHECK_OK_SVG : COPY_DOC_SVG },
              }),
              parsed.isEmail
                ? h('button', {
                    type: 'button',
                    className: 'dsh-cl-wblock-btn',
                    title: '使用系统默认邮件客户端打开',
                    'aria-label': '使用系统默认邮件客户端打开',
                    onClick: handleOpenMail,
                    dangerouslySetInnerHTML: { __html: MAIL_OPEN_SVG },
                  })
                : null,
            ),
          ),
          parsed.isEmail
            ? h('div', { className: 'dsh-cl-wblock-email-meta' },
                h('div', { className: 'dsh-cl-wblock-email-to' }, parsed.toVal ? `收件人：${parsed.toVal}` : '收件人'),
                parsed.subjectVal
                  ? h('div', { className: 'dsh-cl-wblock-email-subject' }, parsed.subjectVal)
                  : null,
              )
            : null,
          h('div', { className: 'dsh-cl-wblock-body' },
            renderLiteMarkdownToReact(h, parsed.bodyText, { highlightEmails: parsed.isEmail }),
          ),
        )
      }
    }

    // ── F2+: Selection "Ask for changes" inside Writing / Email Blocks ──────
    const ARROW_UP_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>'

    function installWritingBlockAskChangesFeature(configStore, servicesRef) {
      let popEl = null
      let mode = 'idle' // 'idle' | 'button' | 'input'
      let activeQuote = ''
      let activeBlockType = 'doc'
      let activeSessionId = ''
      let activeRange = null
      let disposed = false

      const clearAskHighlight = () => {
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights) {
            CSS.highlights.delete('dsh-cl-ask-edit')
          }
        } catch {}
      }

      const closePop = () => {
        clearAskHighlight()
        document.body.classList.remove('dsh-cl-wblock-selecting')
        if (popEl) {
          popEl.remove()
          popEl = null
        }
        mode = 'idle'
        activeQuote = ''
        activeSessionId = ''
        activeRange = null
      }

      const positionPopAtRect = (el, rect) => {
        const vw = window.innerWidth || 1200
        const centerX = Math.max(96, Math.min(vw - 96, rect.left + rect.width / 2))
        const topY = Math.max(54, rect.top - 10)
        el.style.left = `${Math.round(centerX)}px`
        el.style.top = `${Math.round(topY)}px`
      }

      const openInputMode = () => {
        if (!popEl || !activeRange) return
        mode = 'input'
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
            CSS.highlights.set('dsh-cl-ask-edit', new Highlight(activeRange))
          }
        } catch {}

        const form = document.createElement('div')
        form.className = 'dsh-cl-ask-form'

        const input = document.createElement('input')
        input.type = 'text'
        input.className = 'dsh-cl-ask-input'
        input.placeholder = '描述如何编辑...'

        const sendBtn = document.createElement('button')
        sendBtn.type = 'button'
        sendBtn.className = 'dsh-cl-ask-send'
        sendBtn.title = '发送修改要求（Enter）'
        sendBtn.setAttribute('aria-label', '发送修改要求')
        sendBtn.innerHTML = ARROW_UP_SVG
        sendBtn.disabled = true

        input.addEventListener('input', () => {
          sendBtn.disabled = !input.value.trim()
        })

        let submitting = false
        const submit = async () => {
          if (submitting) return
          const instruction = input.value.trim()
          if (!instruction) return
          const sessionsSvc = servicesRef && servicesRef.current ? servicesRef.current.sessions : null
          if (!sessionsSvc || typeof sessionsSvc.using !== 'function' || !activeSessionId) {
            showNoticeToast('会话服务尚未就绪，未能自动发送修改要求', { error: true })
            return
          }
          submitting = true
          sendBtn.disabled = true
          input.disabled = true
          const fenceLabel = activeBlockType === 'email' ? '```email 邮件框' : '```doc 文稿框'
          const kindLabel = activeBlockType === 'email' ? '邮件' : '文稿'
          const quotedLines = activeQuote.split('\n').map((l) => `> ${l}`).join('\n')
          const promptText = `请针对上方${kindLabel}中的以下选中片段按要求修改，其余内容保持不变，并以 ${fenceLabel} 输出修改后的完整${kindLabel}：\n\n${quotedLines}\n\n修改要求：${instruction}`
          const targetSid = activeSessionId
          try {
            await sessionsSvc.using(
              targetSid,
              { source: 'controllerOperation' },
              async (ref) => {
                await ref.ready
                const sessionFace = ref.binding && ref.binding.session
                if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                  throw new Error('会话接口尚未就绪')
                }
                const res = await withBypassAnnotationMerge(() => sessionFace.prompt([{ type: 'text', text: promptText }], 'queue'))
                if (res && res.ok === false) {
                  throw new Error(res.error ? `${res.error.code}: ${res.error.message}` : '发送被拒绝')
                }
              },
            )
            closePop()
          } catch (err) {
            submitting = false
            input.disabled = false
            sendBtn.disabled = !input.value.trim()
            console.error(`[${PLUGIN_ID}] ask-for-changes failed:`, err)
            showNoticeToast(`发送修改要求失败：${String((err && err.message) || err)}`, { error: true })
          }
        }

        sendBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          submit()
        })
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            closePop()
          } else if (ev.key === 'Enter' && !ev.isComposing) {
            ev.preventDefault()
            ev.stopPropagation()
            submit()
          }
        })

        form.append(input, sendBtn)
        popEl.replaceChildren(form)
        // Re-clamp horizontal position for wider input pill
        const rect = activeRange.getBoundingClientRect()
        if (rect && (rect.width > 0 || rect.height > 0)) {
          const vw = window.innerWidth || 1200
          const centerX = Math.max(195, Math.min(vw - 195, rect.left + rect.width / 2))
          popEl.style.left = `${Math.round(centerX)}px`
        }
        input.focus()
      }

      const inspectSelection = () => {
        if (disposed || !configStore.get().features.writingBlock) return
        if (mode === 'input') return
        const sel = window.getSelection()
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          if (mode === 'button') closePop()
          return
        }
        const text = String(sel.toString() || '').trim()
        if (!text) {
          if (mode === 'button') closePop()
          return
        }
        const range = sel.getRangeAt(0)
        const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
        const endEl = range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement
        if (!startEl || !endEl) return
        const startBlock = startEl.closest('[data-cl-writing-block]')
        const endBlock = endEl.closest('[data-cl-writing-block]')
        if (!startBlock || startBlock !== endBlock) {
          if (mode === 'button') closePop()
          return
        }
        // Only trigger inside body or email metadata (not header buttons)
        if (startEl.closest('.dsh-cl-wblock-head') || endEl.closest('.dsh-cl-wblock-head')) {
          if (mode === 'button') closePop()
          return
        }

        const row = startBlock.closest('[data-chat-flow-kind]')
        const sid = row ? (readFiberInfo(row).sessionId || '') : ''
        if (!sid) return

        const rect = range.getBoundingClientRect()
        if (!rect || (rect.width === 0 && rect.height === 0)) return

        activeQuote = text
        activeBlockType = startBlock.getAttribute('data-cl-writing-block') || 'doc'
        activeSessionId = sid
        activeRange = range.cloneRange()
        mode = 'button'

        if (!popEl) {
          popEl = document.createElement('div')
          popEl.className = 'dsh-cl-ask-pop'
          document.body.appendChild(popEl)
        }
        const triggerBtn = document.createElement('button')
        triggerBtn.type = 'button'
        triggerBtn.className = 'dsh-cl-ask-trigger'
        triggerBtn.textContent = '提出修改要求'
        triggerBtn.addEventListener('mousedown', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
        })
        triggerBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          openInputMode()
        })
        popEl.replaceChildren(triggerBtn)
        document.body.classList.add('dsh-cl-wblock-selecting')
        positionPopAtRect(popEl, rect)
      }

      const onMouseUp = (ev) => {
        if (!configStore.get().features.writingBlock) return
        if (popEl && popEl.contains(ev.target)) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target || !target.closest('[data-cl-writing-block]')) {
          if (mode === 'button') closePop()
          return
        }
        setTimeout(inspectSelection, 10)
      }

      const onMouseDown = (ev) => {
        if (popEl && !popEl.contains(ev.target)) closePop()
      }

      const onKeyDown = (ev) => {
        if (ev.key === 'Escape' && popEl) {
          ev.preventDefault()
          ev.stopPropagation()
          closePop()
        }
      }

      const unsubCfg = configStore.subscribe((cfg) => {
        if (!cfg.features.writingBlock) closePop()
      })
      document.addEventListener('mouseup', onMouseUp, true)
      document.addEventListener('mousedown', onMouseDown, true)
      window.addEventListener('keydown', onKeyDown, true)

      return () => {
        disposed = true
        unsubCfg()
        document.removeEventListener('mouseup', onMouseUp, true)
        document.removeEventListener('mousedown', onMouseDown, true)
        window.removeEventListener('keydown', onKeyDown, true)
        closePop()
      }
    }

    // ── F15: Official selection-actions "批注", collapsed pill & native-blue jump ─
    let bypassAnnotationMergeCount = 0
    async function withBypassAnnotationMerge(fn) {
      bypassAnnotationMergeCount += 1
      try { return await fn() } finally { bypassAnnotationMergeCount = Math.max(0, bypassAnnotationMergeCount - 1) }
    }

    // Shared helpers used by both Composer annotation pill and Sent User Row annotation pill / 原生蓝
    function readQuotePreviewFullText(quoteEl) {
      if (!quoteEl) return ''
      if (typeof quoteEl.dataset?.clQuoteFulltext === 'string' && quoteEl.dataset.clQuoteFulltext) {
        return quoteEl.dataset.clQuoteFulltext
      }
      try {
        const fk = Object.keys(quoteEl).find((k) => k.startsWith('__reactFiber$'))
        if (fk) {
          let n = quoteEl[fk]
          for (let d = 0; n && d < 18; d++) {
            const p = n.memoizedProps
            if (p && typeof p === 'object' && typeof p.text === 'string' && p.text) {
              return p.text
            }
            n = n.return
          }
        }
      } catch {}
      const txtEl = quoteEl.querySelector?.('[data-quote-preview-text]') || quoteEl
      return (txtEl.textContent || '').trim()
    }

    function readFullPromptTextFromBubble(bubble) {
      if (!bubble) return ''
      try {
        const fk = Object.keys(bubble).find((k) => k.startsWith('__reactFiber$'))
        if (fk) {
          // 1) Walk upward first: UserContent has `p.content.text`
          let up = bubble[fk]
          for (let d = 0; up && d < 16; d++) {
            const p = up.memoizedProps
            if (p && typeof p === 'object') {
              if (p.content && typeof p.content === 'object' && typeof p.content.text === 'string') {
                return p.content.text
              }
              if (typeof p.text === 'string' && ('facts' in p || 'attachments' in p || 'interactive' in p)) {
                return p.text
              }
            }
            up = up.return
          }
          // 2) Walk downward: FactorySlot('conversation.user.text') has `p.props.text` or `p.text`
          const stack = [{ f: bubble[fk], d: 0 }]
          while (stack.length > 0) {
            const { f, d } = stack.pop()
            if (!f || d > 8) continue
            const p = f.memoizedProps
            if (p && typeof p === 'object') {
              if (p.props && typeof p.props === 'object' && typeof p.props.text === 'string' && ('facts' in p.props || 'interactive' in p.props)) {
                return p.props.text
              }
              if (typeof p.text === 'string' && ('facts' in p || 'interactive' in p || 'ellipsis' in p)) {
                return p.text
              }
            }
            if (f.sibling && d > 0) stack.push({ f: f.sibling, d })
            if (f.child) stack.push({ f: f.child, d: d + 1 })
          }
        }
      } catch {}
      if (typeof bubble.dataset.clRawPromptText === 'string' && bubble.dataset.clRawPromptText.length > 0) {
        return bubble.dataset.clRawPromptText
      }
      // 3) Fallback DOM reconstruction with newline boundaries around [data-quote-preview] so trailing text never glues into `>`
      let acc = ''
      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          acc += node.nodeValue || ''
          return
        }
        if (!(node instanceof Element)) return
        if (node.classList.contains('dsh-cl-md-view') || node.classList.contains('dsh-cl-bubble-toggle-bar')) return
        if (node.hasAttribute('data-quote-preview')) {
          const qt = readQuotePreviewFullText(node)
          if (qt) {
            if (acc.length > 0 && !acc.endsWith('\n')) acc += '\n'
            acc += `${qt.split('\n').map((l) => `> ${l}`).join('\n')}\n\n`
          }
          return
        }
        for (const ch of node.childNodes) walk(ch)
      }
      walk(bubble)
      return acc
    }

    function parseSentAnnotationPrefix(rawText) {
      if (typeof rawText !== 'string' || !rawText.includes('所选文本：')) return null
      const norm = rawText.replace(/\r\n?/g, '\n')
      const lines = norm.split('\n')
      let i = 0
      while (i < lines.length && !lines[i].trim()) i++
      if (i >= lines.length || !/^以下是我对上方回复的(?:标注与评论|批注)：\s*$/.test(lines[i])) {
        return null
      }
      i++
      const annotations = []
      let lastConsumedEnd = i
      while (i < lines.length) {
        let j = i
        while (j < lines.length && !lines[j].trim()) j++
        if (j >= lines.length || !/^\d+\.\s*所选文本：\s*$/.test(lines[j])) break
        j++
        const qLines = []
        while (j < lines.length && /^ {0,3}>(?: ?(.*)$)/.test(lines[j])) {
          qLines.push(lines[j].replace(/^ {0,3}> ?/, ''))
          j++
        }
        if (qLines.length === 0) break
        let comment = ''
        if (j < lines.length && /^(?:用户评论|批注意见)：/.test(lines[j])) {
          const cLines = [lines[j].replace(/^(?:用户评论|批注意见)：/, '')]
          j++
          while (
            j < lines.length &&
            lines[j].trim() !== '' &&
            !/^ {0,3}>/.test(lines[j]) &&
            !/^\d+\.\s*所选文本：\s*$/.test(lines[j])
          ) {
            cLines.push(lines[j])
            j++
          }
          comment = cLines.join('\n').trim()
        }
        annotations.push({ quote: qLines.join('\n').trim(), comment })
        i = j
        lastConsumedEnd = j
      }
      if (annotations.length === 0) return null
      const restText = lines.slice(lastConsumedEnd).join('\n').replace(/^(?:[ \t]*\n)+/, '')
      return { annotations, restText }
    }

    function findRangeInRowByQuoteText(row, quoteText) {
      if (!row || !quoteText) return null
      const compactNeedle = String(quoteText).replace(/\s+/g, '')
      if (!compactNeedle) return null
      try {
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
        const charLocs = []
        const chars = []
        let node
        while ((node = walker.nextNode())) {
          const p = node.parentElement
          if (!p) continue
          if (p.closest(ANNO_IGNORE_SELECTOR)) {
            continue
          }
          const val = node.nodeValue || ''
          for (let i = 0; i < val.length; i++) {
            const ch = val[i]
            if (!/\s/.test(ch)) {
              chars.push(ch)
              charLocs.push({ node, offset: i })
            }
          }
        }
        if (chars.length < compactNeedle.length) return null
        const hay = chars.join('')
        const idx = hay.lastIndexOf(compactNeedle)
        if (idx === -1) return null
        const startLoc = charLocs[idx]
        const endLoc = charLocs[idx + compactNeedle.length - 1]
        const r = document.createRange()
        r.setStart(startLoc.node, startLoc.offset)
        r.setEnd(endLoc.node, endLoc.offset + 1)
        return r
      } catch {}
      return null
    }

    function findRangeForQuoteInFlow(quoteText, { beforeRow = null } = {}) {
      if (!quoteText) return null
      const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
      if (!flow) return null
      const rows = [...flow.querySelectorAll(':scope > [data-chat-flow-kind]')].filter(
        (r) => r.getAttribute('data-chatgpt-look-deleted') !== '1',
      )
      if (rows.length === 0) return null

      const ordered = []
      if (beforeRow) {
        const stopIdx = rows.indexOf(beforeRow)
        if (stopIdx > 0) {
          for (let i = stopIdx - 1; i >= 0; i--) ordered.push(rows[i])
        } else {
          for (let i = rows.length - 1; i >= 0; i--) {
            if (rows[i] !== beforeRow) ordered.push(rows[i])
          }
        }
      } else {
        for (let i = rows.length - 1; i >= 0; i--) ordered.push(rows[i])
      }

      for (const r of ordered) {
        const found = findRangeInRowByQuoteText(r, quoteText)
        if (found) return found
      }
      // Fallback: match first 48 non-whitespace chars if partial truncation occurred
      const shortQuote = String(quoteText).trim().slice(0, 60)
      if (shortQuote && shortQuote.length < String(quoteText).trim().length) {
        for (const r of ordered) {
          const found = findRangeInRowByQuoteText(r, shortQuote)
          if (found) return found
        }
      }
      return null
    }

    const ANNO_IGNORE_SELECTOR = '[data-chatgpt-look-deleted="1"], .dsh-cl-md-raw, .dsh-cl-sent-anno-row, .dsh-cl-anno-badges-layer, .dsh-cl-code-btn, .dsh-cl-code-tools, .dsh-cl-code-expand-bar, .dsh-cl-code-expand-wrap, .dsh-cl-wblock-head, .dsh-cl-del-btn, .dsh-cl-edit-btn, .dsh-cl-msg-del-btn, .dsh-cl-msg-edit-btn, .dsh-cl-bubble-toggle-bar, .dsh-cl-gal, [data-clock="start"], [data-clock="end"], [data-quote-preview], .dsh-cl-native-blue-quote, script, style'
    const ANNO_SEL_BLOCKLIST = '[data-message-bubble], [data-cl-writing-block], .dsh-cl-find-bar, .dsh-cl-edit-box, .dsh-cl-iv-overlay, [data-composer-card], .dsh-cl-anno-editor, .dsh-cl-anno-popover'

    const sharedAnnoPopupBridge = {
      openSentPillPopover: null,
      scheduleClosePopover: null,
      openQuoteHoverCard: null,
      closeQuoteHoverCard: null,
      onFlowChanged: null,
    }

    function createSelectionAnnotateActionComponent(configStore, annotateBridgeRef) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect } = React

      return function SelectionAnnotateAction(ownerProps) {
        const [cfg, setCfg] = useState(() => configStore.getSnapshot())
        useEffect(() => configStore.subscribe((next) => setCfg(next)), [])

        if (!cfg.features.selectionComments) return null
        const bridge = annotateBridgeRef && annotateBridgeRef.current
        if (!bridge || !bridge.isAssistantSelectionActive()) return null

        return h('button', {
          type: 'button',
          className: 'dsh-cl-sel-annotate-btn',
          'aria-label': '添加批注',
          onPointerDown: (ev) => {
            ev.preventDefault()
            if (annotateBridgeRef.current && typeof annotateBridgeRef.current.snapshotSelection === 'function') {
              annotateBridgeRef.current.snapshotSelection()
            }
          },
          onClick: (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            if (annotateBridgeRef.current) {
              annotateBridgeRef.current.triggerAnnotate(ownerProps)
            }
          },
        }, '批注')
      }
    }

    function installSelectionCommentsFeature(configStore, servicesRef, promptHookRef, annotateBridgeRef) {
      const queuesBySession = new Map() // sessionId -> [{ id, quote, comment, range, rowKey, startOffset, endOffset, rawSlice }]
      let editorEl = null
      let editingItemId = null
      let popoverEl = null
      let popoverAnchorEl = null
      let hoverCloseTimer = 0
      let quoteHoverCardEl = null
      let badgesLayerEl = null
      let scrollParents = []
      let badgeRafId = 0
      let focusClearTimer = 0
      let pendingEditTimer = 0
      let flowRevision = 0
      let lastAssistantSelection = null
      let disposed = false
      let nextItemId = 1

      const cancelHoverClose = () => {
        if (hoverCloseTimer) {
          clearTimeout(hoverCloseTimer)
          hoverCloseTimer = 0
        }
      }

      const scheduleHoverClose = (delayMs = 220) => {
        cancelHoverClose()
        hoverCloseTimer = setTimeout(() => {
          hoverCloseTimer = 0
          closePopover()
        }, delayMs)
      }

      const closeQuoteHoverCard = () => {
        if (quoteHoverCardEl) {
          quoteHoverCardEl.remove()
          quoteHoverCardEl = null
        }
      }

      const clearHoverHighlight = () => {
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights) {
            CSS.highlights.delete('dsh-cl-anno-hover')
          }
        } catch {}
      }

      const setHoverHighlight = (range) => {
        clearHoverHighlight()
        if (!range) return
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
            CSS.highlights.set('dsh-cl-anno-hover', new Highlight(range))
          }
        } catch {}
      }

      const clearFocusHighlight = () => {
        if (focusClearTimer) { clearTimeout(focusClearTimer); focusClearTimer = 0 }
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights) {
            CSS.highlights.delete('dsh-cl-anno-focus')
          }
        } catch {}
      }

      const setFocusHighlight = (range, autoClearMs = 0) => {
        clearFocusHighlight()
        if (!range) return
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
            CSS.highlights.set('dsh-cl-anno-focus', new Highlight(range))
          }
        } catch {}
        if (autoClearMs > 0) {
          focusClearTimer = setTimeout(clearFocusHighlight, autoClearMs)
        }
      }

      const jumpToRangeAndHighlight = (range) => {
        if (!range) {
          showNoticeToast('未在当前对话视图中找到对应原文', { durationMs: 2000 })
          return
        }
        expandCollapsedAncestors(range.startContainer)
        const targetEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
        if (targetEl && typeof targetEl.scrollIntoView === 'function') {
          try { targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch {}
        }
        setFocusHighlight(range, 2600)
      }

      const closeEditor = () => {
        if (pendingEditTimer) { clearTimeout(pendingEditTimer); pendingEditTimer = 0 }
        if (editorEl) { editorEl.remove(); editorEl = null }
        editingItemId = null
        clearFocusHighlight()
      }

      const closePopover = () => {
        cancelHoverClose()
        clearHoverHighlight()
        if (popoverAnchorEl) {
          popoverAnchorEl.classList.remove('is-open')
          popoverAnchorEl = null
        }
        if (popoverEl) { popoverEl.remove(); popoverEl = null }
      }

      const closeAllPopups = () => {
        clearHoverHighlight()
        closeQuoteHoverCard()
        closeEditor()
        closePopover()
      }

      const getActiveSessionId = () => {
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        if (!flow) return ''
        const firstRow = flow.querySelector(':scope > [data-chat-flow-kind]')
        return firstRow ? (readFiberInfo(firstRow).sessionId || '') : ''
      }

      const getQueue = (sid) => (sid ? (queuesBySession.get(sid) || []) : [])

      const setQueue = (sid, nextList) => {
        if (!sid) return
        clearHoverHighlight()
        if (!nextList || nextList.length === 0) queuesBySession.delete(sid)
        else queuesBySession.set(sid, nextList)
        renderComposerAnnoBar()
        syncFloatingBadges()
      }

      const isIgnorableAnnoTextNode = (node) => {
        const p = node && node.parentElement
        if (!p) return true
        return Boolean(p.closest(ANNO_IGNORE_SELECTOR))
      }

      const computeRowOffsets = (row, range) => {
        if (!row || !range) return null
        try {
          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
          let total = 0
          let startOffset = -1
          let endOffset = -1
          const chunks = []
          let node
          while ((node = walker.nextNode())) {
            if (isIgnorableAnnoTextNode(node)) continue
            const val = node.nodeValue || ''
            const len = val.length
            if (startOffset === -1) {
              if (range.startContainer === node) {
                startOffset = total + range.startOffset
              } else if (len > 0 && range.comparePoint(node, 0) >= 0) {
                startOffset = total
              }
            }
            if (startOffset !== -1 && endOffset === -1) {
              if (range.endContainer === node) {
                endOffset = total + range.endOffset
              } else if (range.comparePoint(node, 0) > 0) {
                endOffset = total
              }
            }
            chunks.push(val)
            total += len
          }
          if (startOffset !== -1 && endOffset === -1) endOffset = total
          if (startOffset >= 0 && endOffset > startOffset) {
            const full = chunks.join('')
            return {
              startOffset,
              endOffset,
              rawSlice: full.slice(startOffset, endOffset),
            }
          }
        } catch {}
        return null
      }

      const buildRangeFromRowOffsets = (row, startOffset, endOffset, rawSlice) => {
        if (!row) return null
        try {
          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
          const nodes = []
          const chunks = []
          let total = 0
          let node
          while ((node = walker.nextNode())) {
            if (isIgnorableAnnoTextNode(node)) continue
            const val = node.nodeValue || ''
            if (!val.length) continue
            nodes.push({ node, start: total, end: total + val.length })
            chunks.push(val)
            total += val.length
          }
          if (nodes.length === 0) return null
          const full = chunks.join('')
          let s = typeof startOffset === 'number' ? startOffset : -1
          let e = typeof endOffset === 'number' ? endOffset : -1
          if (rawSlice) {
            if (s < 0 || e <= s || full.slice(s, e) !== rawSlice) {
              let bestIdx = -1
              let bestDist = Infinity
              let pos = 0
              while ((pos = full.indexOf(rawSlice, pos)) !== -1) {
                const dist = s >= 0 ? Math.abs(pos - s) : pos
                if (dist < bestDist) {
                  bestDist = dist
                  bestIdx = pos
                }
                pos += 1
              }
              if (bestIdx !== -1) {
                s = bestIdx
                e = bestIdx + rawSlice.length
              }
            }
          }
          if (s < 0 || e <= s || s >= total) return null
          e = Math.min(total, e)
          let startNode = null
          let startLocal = 0
          let endNode = null
          let endLocal = 0
          for (const seg of nodes) {
            if (!startNode && s >= seg.start && s < seg.end) {
              startNode = seg.node
              startLocal = s - seg.start
            }
            if (e > seg.start && e <= seg.end) {
              endNode = seg.node
              endLocal = e - seg.start
              break
            }
          }
          if (startNode && endNode) {
            const r = document.createRange()
            r.setStart(startNode, startLocal)
            r.setEnd(endNode, endLocal)
            return r
          }
        } catch {}
        return null
      }

      // Ultra-fast check (< 0.01ms, zero TreeWalker / Fiber overhead) used while selection bar renders
      const isAssistantSelectionQuick = () => {
        const sel = window.getSelection()
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false
        const range = sel.getRangeAt(0)
        const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
        const endEl = range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement
        if (!startEl || !endEl) return false
        if (startEl.closest(ANNO_SEL_BLOCKLIST) || endEl.closest(ANNO_SEL_BLOCKLIST)) {
          return false
        }
        const startAsst = startEl.closest('[data-chat-flow-kind="assistant-step"]')
        const endAsst = endEl.closest('[data-chat-flow-kind="assistant-step"]')
        return Boolean(startAsst && startAsst === endAsst)
      }

      // Full character-offset capture — runs ONLY at the moment user clicks "批注"!
      const readAssistantSelectionInfo = () => {
        const sel = window.getSelection()
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
        const text = String(sel.toString() || '').trim()
        if (!text) return null
        const range = sel.getRangeAt(0)
        const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
        const endEl = range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement
        if (!startEl || !endEl) return null
        if (startEl.closest(ANNO_SEL_BLOCKLIST) || endEl.closest(ANNO_SEL_BLOCKLIST)) {
          return null
        }
        const startAsst = startEl.closest('[data-chat-flow-kind="assistant-step"]')
        const endAsst = endEl.closest('[data-chat-flow-kind="assistant-step"]')
        if (!startAsst || startAsst !== endAsst) return null
        const row = startAsst
        const sessionId = readFiberInfo(row).sessionId || ''
        if (!sessionId) return null
        const rowKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || row.getAttribute('data-chat-turn') || ''
        const cloned = range.cloneRange()
        const offsets = computeRowOffsets(row, cloned)
        return {
          quote: text,
          range: cloned,
          sessionId,
          rowKey,
          startOffset: offsets ? offsets.startOffset : -1,
          endOffset: offsets ? offsets.endOffset : -1,
          rawSlice: offsets ? offsets.rawSlice : '',
          capturedAt: Date.now(),
        }
      }

      const resolveItemRange = (item, { allowDomScan = true } = {}) => {
        if (!item) return null
        try {
          if (item.range && item.range.startContainer && item.range.endContainer && item.range.startContainer.isConnected && item.range.endContainer.isConnected) {
            return item.range
          }
        } catch {}
        if (!allowDomScan && item._lastMissRev === flowRevision) return null
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        if (!flow || !item.quote) return null
        const candidateRows = []
        if (item.rowKey) {
          const rows = flow.querySelectorAll(':scope > [data-chat-flow-kind]')
          for (const r of rows) {
            const rk = r.getAttribute('data-chat-node-key') || r.getAttribute('data-chat-flow-key') || r.getAttribute('data-chat-turn') || ''
            if (rk === item.rowKey) candidateRows.push(r)
          }
        }
        for (const r of candidateRows) {
          const rebuilt = buildRangeFromRowOffsets(r, item.startOffset, item.endOffset, item.rawSlice || item.quote)
          if (rebuilt) {
            item.range = rebuilt
            item._lastMissRev = -1
            return rebuilt
          }
        }
        const roots = candidateRows.length > 0 ? candidateRows : [flow]
        const snippet = item.quote.replace(/\s+/g, ' ').trim().slice(0, 60)
        const firstLine = item.quote.split('\n').map((s) => s.trim()).find(Boolean) || snippet
        const needle = firstLine.slice(0, 48)
        if (!needle) return null
        for (const root of roots) {
          const rebuilt = buildRangeFromRowOffsets(root, -1, -1, item.rawSlice || needle)
          if (rebuilt) {
            item.range = rebuilt
            item._lastMissRev = -1
            return rebuilt
          }
        }
        item._lastMissRev = flowRevision
        return null
      }

      const getRangeEndRect = (range) => {
        if (!range) return null
        try {
          const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5)
          if (rects.length > 0) return rects[rects.length - 1]
          const br = range.getBoundingClientRect()
          if (br && (br.width > 0 || br.height > 0)) return br
        } catch {}
        return null
      }

      const teardownBadges = () => {
        if (badgeRafId) { cancelAnimationFrame(badgeRafId); badgeRafId = 0 }
        for (const sp of scrollParents) {
          try { sp.removeEventListener('scroll', scheduleBadgeReposition, true) } catch {}
        }
        scrollParents = []
        window.removeEventListener('resize', scheduleBadgeReposition)
        if (badgesLayerEl) { badgesLayerEl.remove(); badgesLayerEl = null }
      }

      const bindScrollParents = () => {
        for (const sp of scrollParents) {
          try { sp.removeEventListener('scroll', scheduleBadgeReposition, true) } catch {}
        }
        scrollParents = []
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        let cur = flow ? flow.parentElement : null
        while (cur && cur !== document.documentElement) {
          const ov = getComputedStyle(cur).overflowY
          if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') {
            cur.addEventListener('scroll', scheduleBadgeReposition, { capture: true, passive: true })
            scrollParents.push(cur)
          }
          cur = cur.parentElement
        }
      }

      const repositionBadgesNow = () => {
        badgeRafId = 0
        if (!badgesLayerEl || disposed) return
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        const composer = document.querySelector('[data-composer-card]')
        const topBound = 48
        const bottomBound = composer ? composer.getBoundingClientRect().top - 6 : ((window.innerHeight || 800) - 96)
        const sid = getActiveSessionId()
        const comments = getQueue(sid)
        const btns = badgesLayerEl.querySelectorAll('.dsh-cl-anno-badge')
        // Phase 1: Batch all layout reads (zero layout thrashing)
        const positions = new Array(btns.length)
        for (let idx = 0; idx < btns.length; idx++) {
          const item = comments[idx]
          if (!item || !flow) { positions[idx] = null; continue }
          const r = resolveItemRange(item, { allowDomScan: false })
          const endRect = getRangeEndRect(r)
          if (!endRect || endRect.bottom < topBound || endRect.top > bottomBound) {
            positions[idx] = null
          } else {
            positions[idx] = { left: Math.round(endRect.right), top: Math.round(endRect.top) }
          }
        }
        // Phase 2: Batch all style writes
        for (let idx = 0; idx < btns.length; idx++) {
          const btn = btns[idx]
          const pos = positions[idx]
          if (!pos) {
            btn.style.display = 'none'
          } else {
            btn.style.display = ''
            btn.style.left = `${pos.left}px`
            btn.style.top = `${pos.top}px`
          }
        }
      }

      const scheduleBadgeReposition = () => {
        if (badgeRafId || !badgesLayerEl || disposed) return
        badgeRafId = requestAnimationFrame(repositionBadgesNow)
      }

      const syncFloatingBadges = () => {
        if (disposed || !configStore.get().features.selectionComments) {
          teardownBadges()
          return
        }
        const sid = getActiveSessionId()
        const comments = getQueue(sid)
        if (comments.length === 0) {
          teardownBadges()
          return
        }
        if (!badgesLayerEl) {
          badgesLayerEl = document.createElement('div')
          badgesLayerEl.className = 'dsh-cl-anno-badges-layer'
          document.body.appendChild(badgesLayerEl)
          bindScrollParents()
          window.addEventListener('resize', scheduleBadgeReposition, { passive: true })
        } else if (scrollParents.length === 0 || scrollParents.some((el) => !el.isConnected)) {
          bindScrollParents()
        }
        badgesLayerEl.replaceChildren()
        comments.forEach((item, idx) => {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'dsh-cl-anno-badge'
          btn.textContent = String(idx + 1)
          btn.title = item.comment ? `#${idx + 1} ${item.comment}` : `点击添加或编辑 #${idx + 1} 批注`
          btn.addEventListener('mouseenter', () => setHoverHighlight(resolveItemRange(item)))
          btn.addEventListener('mouseleave', () => clearHoverHighlight())
          btn.addEventListener('mousedown', (ev) => { ev.preventDefault(); ev.stopPropagation() })
          btn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            focusAndEditItem(sid, item, { scroll: false })
          })
          badgesLayerEl.appendChild(btn)
        })
        repositionBadgesNow()
      }

      const openCommentEditor = (sid, item, range) => {
        closePopover()
        if (editorEl) { editorEl.remove(); editorEl = null }
        editingItemId = item.id
        setFocusHighlight(range, 0)

        editorEl = document.createElement('div')
        editorEl.className = 'dsh-cl-anno-editor'

        const ta = document.createElement('textarea')
        ta.className = 'dsh-cl-anno-editor-ta'
        ta.placeholder = '添加可选评论...'
        ta.value = item.comment || ''
        const autoResize = () => {
          ta.style.height = 'auto'
          ta.style.height = `${Math.min(150, Math.max(44, ta.scrollHeight))}px`
        }
        ta.addEventListener('input', autoResize)

        const foot = document.createElement('div')
        foot.className = 'dsh-cl-anno-editor-foot'

        const delBtn = document.createElement('button')
        delBtn.type = 'button'
        delBtn.className = 'dsh-cl-find-btn'
        delBtn.title = '删除这条批注'
        delBtn.innerHTML = TRASH_SVG
        delBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          closeEditor()
          setQueue(sid, getQueue(sid).filter((x) => x.id !== item.id))
        })

        const btns = document.createElement('div')
        btns.className = 'dsh-cl-anno-editor-btns'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-anno-editor-cancel'
        cancelBtn.textContent = '取消'
        cancelBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          closeEditor()
        })

        const saveBtn = document.createElement('button')
        saveBtn.type = 'button'
        saveBtn.className = 'dsh-cl-anno-editor-save'
        saveBtn.textContent = '保存'
        const doSave = () => {
          const list = getQueue(sid).map((x) => (x.id === item.id ? { ...x, comment: ta.value.trim() } : x))
          closeEditor()
          setQueue(sid, list)
          const ed = document.querySelector('[data-composer-input]')
          if (ed) ed.focus()
        }
        saveBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          doSave()
        })

        ta.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            closeEditor()
          } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
            ev.preventDefault()
            ev.stopPropagation()
            doSave()
          }
        })

        btns.append(cancelBtn, saveBtn)
        foot.append(delBtn, btns)
        editorEl.append(ta, foot)
        document.body.appendChild(editorEl)
        autoResize()

        const positionEditor = () => {
          if (!editorEl) return
          const r = resolveItemRange(item) || range
          const rect = r ? r.getBoundingClientRect() : null
          const er = editorEl.getBoundingClientRect()
          const vw = window.innerWidth || 1200
          const vh = window.innerHeight || 800
          if (rect && (rect.width > 0 || rect.height > 0)) {
            const left = Math.max(16, Math.min(vw - er.width - 16, rect.left + rect.width / 2 - er.width / 2))
            let top = rect.top - er.height - 10
            if (top < 54) top = Math.min(vh - er.height - 96, rect.bottom + 10)
            editorEl.style.left = `${Math.round(left)}px`
            editorEl.style.top = `${Math.round(Math.max(54, top))}px`
          } else {
            editorEl.style.left = `${Math.round((vw - er.width) / 2)}px`
            editorEl.style.top = `${Math.round(vh * 0.35)}px`
          }
        }
        positionEditor()
        requestAnimationFrame(() => { if (editorEl) ta.focus() })
      }

      const focusAndEditItem = (sid, item, { scroll = true } = {}) => {
        clearHoverHighlight()
        closePopover()
        if (pendingEditTimer) { clearTimeout(pendingEditTimer); pendingEditTimer = 0 }
        const range = resolveItemRange(item)
        if (range) expandCollapsedAncestors(range.startContainer)
        const openAfterScroll = () => {
          pendingEditTimer = 0
          if (disposed || !getQueue(sid).some((x) => x.id === item.id)) return
          const freshRange = resolveItemRange(item) || range
          openCommentEditor(sid, item, freshRange)
          scheduleBadgeReposition()
        }
        if (scroll && range) {
          const targetEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
          if (targetEl && typeof targetEl.scrollIntoView === 'function') {
            try { targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch {}
          }
          pendingEditTimer = setTimeout(openAfterScroll, 280)
        } else {
          openAfterScroll()
        }
      }

      const openPreviewPopover = (anchorEl, { sid = '', items: customItems = null, editable = true, beforeRow = null } = {}) => {
        cancelHoverClose()
        if (popoverEl && popoverAnchorEl === anchorEl) return
        closePopover()
        const items = Array.isArray(customItems) ? customItems : getQueue(sid)
        if (!items || items.length === 0 || !anchorEl) return

        popoverAnchorEl = anchorEl
        anchorEl.classList.add('is-open')

        popoverEl = document.createElement('div')
        popoverEl.className = 'dsh-cl-anno-popover'
        popoverEl.addEventListener('mouseenter', () => cancelHoverClose())
        popoverEl.addEventListener('mouseleave', () => scheduleHoverClose(220))

        const listEl = document.createElement('div')
        listEl.className = 'dsh-cl-anno-popover-list'
        const resolvedSentRangeCache = new Map()

        items.forEach((item, idx) => {
          const row = document.createElement('div')
          row.className = 'dsh-cl-anno-item'
          const getTargetRange = () => {
            if (editable) return resolveItemRange(item)
            const cached = resolvedSentRangeCache.get(item.quote)
            if (cached && cached.startContainer?.isConnected && cached.endContainer?.isConnected) return cached
            const found = findRangeForQuoteInFlow(item.quote, { beforeRow })
            if (found) resolvedSentRangeCache.set(item.quote, found)
            return found
          }

          row.addEventListener('mouseenter', () => setHoverHighlight(getTargetRange()))
          row.addEventListener('mouseleave', () => clearHoverHighlight())
          row.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            if (editable) {
              focusAndEditItem(sid, item, { scroll: true })
            } else {
              const r = getTargetRange()
              closePopover()
              jumpToRangeAndHighlight(r)
            }
          })

          const head = document.createElement('div')
          head.className = 'dsh-cl-anno-item-head'
          const labelWrap = document.createElement('span')
          labelWrap.style.display = 'inline-flex'
          labelWrap.style.alignItems = 'center'
          labelWrap.style.gap = '6px'
          const numBadge = document.createElement('span')
          numBadge.className = 'dsh-cl-anno-chip-num'
          numBadge.textContent = String(idx + 1)
          const label = document.createElement('span')
          label.textContent = '所选文本：'
          labelWrap.append(numBadge, label)

          const acts = document.createElement('div')
          acts.className = 'dsh-cl-anno-item-acts'

          if (editable) {
            const editBtn = document.createElement('button')
            editBtn.type = 'button'
            editBtn.className = 'dsh-cl-anno-chip-x'
            editBtn.title = '编辑批注'
            editBtn.innerHTML = PENCIL_SVG
            editBtn.addEventListener('click', (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              focusAndEditItem(sid, item, { scroll: true })
            })
            acts.appendChild(editBtn)

            const delBtn = document.createElement('button')
            delBtn.type = 'button'
            delBtn.className = 'dsh-cl-anno-chip-x'
            delBtn.title = '移除这条'
            delBtn.innerHTML = TRASH_SVG
            delBtn.addEventListener('click', (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              clearHoverHighlight()
              const next = getQueue(sid).filter((x) => x.id !== item.id)
              if (editingItemId === item.id) closeEditor()
              closePopover()
              setQueue(sid, next)
              if (next.length > 0) {
                const newPill = document.querySelector('.dsh-cl-anno-bar .dsh-cl-anno-pill')
                if (newPill) openPreviewPopover(newPill, { sid, editable: true })
              }
            })
            acts.appendChild(delBtn)
          }

          head.append(labelWrap, acts)

          const qEl = document.createElement('div')
          qEl.className = 'dsh-cl-anno-item-quote'
          qEl.textContent = item.quote
          row.append(head, qEl)

          if (item.comment) {
            const nEl = document.createElement('div')
            nEl.className = 'dsh-cl-anno-item-note'
            nEl.textContent = `用户评论：${item.comment}`
            row.appendChild(nEl)
          }
          listEl.appendChild(row)
        })

        popoverEl.appendChild(listEl)

        if (editable) {
          const foot = document.createElement('div')
          foot.className = 'dsh-cl-anno-popover-foot'
          const clearAllBtn = document.createElement('button')
          clearAllBtn.type = 'button'
          clearAllBtn.className = 'dsh-cl-anno-menu-item is-danger'
          clearAllBtn.style.width = 'auto'
          clearAllBtn.textContent = '全部移除'
          clearAllBtn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            closeAllPopups()
            setQueue(sid, [])
          })
          foot.appendChild(clearAllBtn)
          popoverEl.appendChild(foot)
        }

        document.body.appendChild(popoverEl)

        const rect = anchorEl.getBoundingClientRect()
        const pr = popoverEl.getBoundingClientRect()
        const vw = window.innerWidth || 1200
        const vh = window.innerHeight || 800
        const alignRight = Boolean(anchorEl.closest('.dsh-cl-sent-anno-row'))
        const desiredLeft = alignRight ? (rect.right - pr.width) : rect.left
        const left = Math.max(16, Math.min(vw - pr.width - 16, desiredLeft))
        let top = rect.top - pr.height - 8
        if (top < 54) top = Math.min(vh - pr.height - 16, rect.bottom + 8)
        popoverEl.style.left = `${Math.round(left)}px`
        popoverEl.style.top = `${Math.round(Math.max(54, top))}px`
      }

      sharedAnnoPopupBridge.openSentPillPopover = (pillEl, annotations, userRow) => {
        if (disposed || !configStore.get().features.selectionComments) return
        openPreviewPopover(pillEl, { items: annotations, editable: false, beforeRow: userRow })
      }
      sharedAnnoPopupBridge.scheduleClosePopover = () => scheduleHoverClose(220)

      const openQuoteHoverCardForEl = (qEl, fullText) => {
        if (disposed || !configStore.get().features.selectionComments || !qEl || !fullText) return
        if (quoteHoverCardEl && quoteHoverCardEl.dataset.clOwner === fullText) return
        closeQuoteHoverCard()
        quoteHoverCardEl = document.createElement('div')
        quoteHoverCardEl.className = 'dsh-cl-quote-hovercard'
        quoteHoverCardEl.dataset.clOwner = fullText
        quoteHoverCardEl.textContent = fullText
        document.body.appendChild(quoteHoverCardEl)
        const rect = qEl.getBoundingClientRect()
        const cr = quoteHoverCardEl.getBoundingClientRect()
        const vw = window.innerWidth || 1200
        const vh = window.innerHeight || 800
        const left = Math.max(16, Math.min(vw - cr.width - 16, rect.left))
        let top = rect.top - cr.height - 6
        if (top < 54) top = Math.min(vh - cr.height - 16, rect.bottom + 6)
        quoteHoverCardEl.style.left = `${Math.round(left)}px`
        quoteHoverCardEl.style.top = `${Math.round(Math.max(54, top))}px`
      }

      sharedAnnoPopupBridge.openQuoteHoverCard = openQuoteHoverCardForEl
      sharedAnnoPopupBridge.closeQuoteHoverCard = closeQuoteHoverCard
      sharedAnnoPopupBridge.onFlowChanged = () => {
        if (disposed) return
        flowRevision++
        renderComposerAnnoBar()
        syncFloatingBadges()
      }

      const renderComposerAnnoBar = () => {
        const card = document.querySelector('[data-composer-card]')
        const existingBar = document.querySelector('.dsh-cl-anno-bar')
        if (!configStore.get().features.selectionComments || !card) {
          if (existingBar) existingBar.remove()
          if (card) card.classList.remove('dsh-cl-has-anno')
          if (popoverAnchorEl && popoverAnchorEl.closest('.dsh-cl-anno-bar')) closePopover()
          closeEditor()
          return
        }
        const sid = getActiveSessionId()
        const items = getQueue(sid)
        if (items.length === 0) {
          if (existingBar) existingBar.remove()
          card.classList.remove('dsh-cl-has-anno')
          if (popoverAnchorEl && popoverAnchorEl.closest('.dsh-cl-anno-bar')) closePopover()
          closeEditor()
          return
        }

        const bar = existingBar && existingBar.parentElement === card ? existingBar : document.createElement('div')
        bar.className = 'dsh-cl-anno-bar'
        bar.replaceChildren()

        const pill = document.createElement('button')
        pill.type = 'button'
        pill.className = 'dsh-cl-anno-pill'
        pill.innerHTML = `${ANNO_PILL_ICON_SVG}<span>${items.length} 条批注</span>`
        pill.addEventListener('mouseenter', () => {
          openPreviewPopover(pill, { sid, editable: true })
        })
        pill.addEventListener('mouseleave', () => {
          scheduleHoverClose(220)
        })
        pill.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          if (popoverEl && popoverAnchorEl === pill) closePopover()
          else openPreviewPopover(pill, { sid, editable: true })
        })

        bar.appendChild(pill)

        if (bar.parentElement !== card) {
          card.insertBefore(bar, card.firstChild)
        }
        card.classList.add('dsh-cl-has-anno')
      }

      const formatAnnotationsPrefix = (items) => {
        if (!items || items.length === 0) return ''
        const lines = ['以下是我对上方回复的标注与评论：']
        items.forEach((c, idx) => {
          lines.push(`\n${idx + 1}. 所选文本：\n${c.quote.split('\n').map((l) => `> ${l}`).join('\n')}`)
          if (c.comment) lines.push(`用户评论：${c.comment}`)
        })
        return lines.join('\n')
      }

      // Register merge hook consumed by SessionFace.prototype.prompt wrapper
      if (promptHookRef) {
        promptHookRef.current = {
          merge(sessionId, content) {
            if (disposed || !configStore.get().features.selectionComments) return null
            if (bypassAnnotationMergeCount > 0) return null
            const items = getQueue(sessionId)
            if (items.length === 0) return null
            const prefix = formatAnnotationsPrefix(items)
            if (!prefix) return null
            const list = Array.isArray(content) ? content.map((part) => (part && typeof part === 'object' ? { ...part } : part)) : []
            const firstTextIdx = list.findIndex((p) => p && p.type === 'text' && typeof p.text === 'string')
            if (firstTextIdx >= 0) {
              const existing = list[firstTextIdx].text.trim()
              list[firstTextIdx].text = existing ? `${prefix}\n\n${list[firstTextIdx].text}` : prefix
            } else {
              list.push({ type: 'text', text: prefix })
            }
            const consumedIds = new Set(items.map((x) => x.id))
            return {
              content: list,
              commit() {
                closeAllPopups()
                const remaining = getQueue(sessionId).filter((x) => !consumedIds.has(x.id))
                setQueue(sessionId, remaining)
              },
            }
          },
        }
      }

      // Register bridge consumed by official conversation.chat.selection-actions slot component
      if (annotateBridgeRef) {
        annotateBridgeRef.current = {
          isAssistantSelectionActive() {
            if (disposed || !configStore.get().features.selectionComments) return false
            return isAssistantSelectionQuick()
          },
          snapshotSelection() {
            if (disposed || !configStore.get().features.selectionComments) return
            const info = readAssistantSelectionInfo()
            if (info) lastAssistantSelection = info
          },
          triggerAnnotate(ownerProps) {
            if (disposed || !configStore.get().features.selectionComments) return
            const liveInfo = readAssistantSelectionInfo()
            const info = liveInfo || (lastAssistantSelection && Date.now() - lastAssistantSelection.capturedAt < 2000 ? lastAssistantSelection : null)
            if (!info) return
            lastAssistantSelection = null
            try {
              if (ownerProps && typeof ownerProps.clearSelection === 'function') ownerProps.clearSelection()
              else {
                const sel = window.getSelection()
                if (sel) sel.removeAllRanges()
              }
              if (ownerProps && typeof ownerProps.dismiss === 'function') ownerProps.dismiss()
            } catch {}

            const newItem = {
              id: nextItemId++,
              quote: info.quote,
              comment: '',
              range: info.range,
              rowKey: info.rowKey,
              startOffset: info.startOffset,
              endOffset: info.endOffset,
              rawSlice: info.rawSlice,
            }
            setQueue(info.sessionId, [...getQueue(info.sessionId), newItem])
            if (servicesRef.current && typeof servicesRef.current.ensureFaceHookForSession === 'function') {
              servicesRef.current.ensureFaceHookForSession(info.sessionId)
            }
            openCommentEditor(info.sessionId, newItem, newItem.range)
          },
        }
      }

      let sendingEmpty = false
      const triggerEmptyComposerSend = async (sid) => {
        if (sendingEmpty) return
        const items = getQueue(sid)
        if (items.length === 0) return
        const prefix = formatAnnotationsPrefix(items).trim()
        if (!prefix) return
        const sessionsSvc = servicesRef && servicesRef.current ? servicesRef.current.sessions : null
        if (!sessionsSvc || typeof sessionsSvc.using !== 'function') {
          showNoticeToast('会话服务尚未就绪，请稍后再试', { error: true })
          return
        }
        sendingEmpty = true
        const consumedIds = new Set(items.map((x) => x.id))
        try {
          await sessionsSvc.using(
            sid,
            { source: 'controllerOperation' },
            async (ref) => {
              await ref.ready
              const sessionFace = ref.binding && ref.binding.session
              if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                throw new Error('会话接口尚未就绪')
              }
              if (servicesRef.current && typeof servicesRef.current.installFaceHook === 'function') {
                servicesRef.current.installFaceHook(sessionFace)
              }
              const res = await withBypassAnnotationMerge(() => sessionFace.prompt([{ type: 'text', text: prefix }], 'queue'))
              if (res && res.ok === false) throw new Error(res.error?.message || '发送失败')
            },
          )
          closeAllPopups()
          setQueue(sid, getQueue(sid).filter((x) => !consumedIds.has(x.id)))
        } catch (err) {
          console.error(`[${PLUGIN_ID}] send queued annotation cards failed:`, err)
          showNoticeToast(`发送失败：${String((err && err.message) || err)}`, { error: true })
        } finally {
          sendingEmpty = false
        }
      }

      const isComposerEmptyOfContent = (card) => {
        if (!card) return true
        const ed = card.querySelector('[data-composer-input]')
        if (ed) {
          if (ed.querySelector('[data-quote-preview], [data-ref-chip], img')) return false
          if ((ed.innerText || ed.textContent || '').trim().length > 0) return false
        }
        return true
      }

      let suppressSendClick = null

      // 1) One-shot guard against trailing click hitting "Stop" right after empty-composer pointerdown send
      // 2) Click-to-jump-and-highlight on 原生蓝 ([data-quote-preview] and .dsh-cl-native-blue-quote) in both Composer & Sent User Bubbles
      const onCaptureClick = (ev) => {
        if (suppressSendClick) {
          const s = suppressSendClick
          suppressSendClick = null
          if (performance.now() <= s.until && ev.clientX >= s.left && ev.clientX <= s.right && ev.clientY >= s.top && ev.clientY <= s.bottom) {
            ev.preventDefault()
            ev.stopPropagation()
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation()
            return
          }
        }
        if (disposed || !configStore.get().features.selectionComments) return
        if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target) return
        // Do not intercept native "×" remove button on composer quotes
        if (target.closest('button')) return

        const customBlueQuote = target.closest('.dsh-cl-native-blue-quote')
        const nativeQuoteText = target.closest('[data-quote-preview-text]')
        if (!customBlueQuote && !nativeQuoteText) return

        const quoteHolder = customBlueQuote || nativeQuoteText.closest('[data-quote-preview]') || nativeQuoteText
        const fullText = readQuotePreviewFullText(quoteHolder)
        if (!fullText) return

        ev.preventDefault()
        ev.stopPropagation()
        closeQuoteHoverCard()
        const userRow = quoteHolder.closest('[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]')
        const r = findRangeForQuoteInFlow(fullText, { beforeRow: userRow || null })
        jumpToRangeAndHighlight(r)
      }

      // Allow clicking the visually-enabled disabled native send arrow when editor is empty but annotation cards exist
      const onCapturePointerDown = (ev) => {
        if (disposed || !configStore.get().features.selectionComments || ev.button !== 0) return
        if (queuesBySession.size === 0) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target) return
        const card = target.closest('[data-composer-card]')
        if (!card || !isComposerEmptyOfContent(card)) return
        const sid = getActiveSessionId()
        if (getQueue(sid).length === 0) return
        const disabledSend = card.querySelector('button[disabled][aria-label*="发送"], button[disabled][aria-label*="Send" i]')
        if (!disabledSend) return
        const r = disabledSend.getBoundingClientRect()
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
          ev.preventDefault()
          ev.stopPropagation()
          suppressSendClick = {
            until: performance.now() + 650,
            left: r.left - 6,
            top: r.top - 6,
            right: r.right + 6,
            bottom: r.bottom + 6,
          }
          triggerEmptyComposerSend(sid)
        }
      }

      const onKeyDown = (ev) => {
        if (disposed) return
        if (ev.key === 'Escape') {
          if (editorEl) { ev.preventDefault(); closeEditor(); return }
          if (popoverEl) { ev.preventDefault(); closePopover(); return }
        }
        if (!configStore.get().features.selectionComments || queuesBySession.size === 0) return
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.isComposing) {
          const target = ev.target instanceof Element ? ev.target : null
          const card = target ? target.closest('[data-composer-card]') : null
          if (!card || !target.closest('[data-composer-input]')) return
          const disabledSend = card.querySelector('button[disabled][aria-label*="发送"], button[disabled][aria-label*="Send" i]')
          if (!disabledSend || !isComposerEmptyOfContent(card)) return
          const sid = getActiveSessionId()
          if (getQueue(sid).length === 0) return
          ev.preventDefault()
          ev.stopPropagation()
          triggerEmptyComposerSend(sid)
        }
      }

      const onMouseDown = (ev) => {
        const target = ev.target instanceof Element ? ev.target : null
        if (quoteHoverCardEl) closeQuoteHoverCard()
        if (editorEl && (!target || (!editorEl.contains(target) && !target.closest('.dsh-cl-anno-badge, .dsh-cl-anno-pill')))) {
          closeEditor()
        }
        if (popoverEl && (!target || (!popoverEl.contains(target) && !target.closest('.dsh-cl-anno-pill')))) {
          closePopover()
        }
      }

      let lastRenderedSid = ''
      sharedAnnoPopupBridge.onFlowChanged = () => {
        if (disposed) return
        const sid = getActiveSessionId()
        if (sid !== lastRenderedSid) {
          lastRenderedSid = sid
          closeAllPopups()
          renderComposerAnnoBar()
          syncFloatingBadges()
        } else if (queuesBySession.size > 0 && getQueue(sid).length > 0 && !document.querySelector('.dsh-cl-anno-bar')) {
          renderComposerAnnoBar()
          syncFloatingBadges()
        }
      }

      const unsubCfg = configStore.subscribe(() => {
        if (!configStore.get().features.selectionComments) {
          closeAllPopups()
          teardownBadges()
        }
        renderComposerAnnoBar()
        syncFloatingBadges()
      })

      document.addEventListener('click', onCaptureClick, true)
      document.addEventListener('pointerdown', onCapturePointerDown, true)
      document.addEventListener('mousedown', onMouseDown, true)
      window.addEventListener('keydown', onKeyDown, true)

      return () => {
        disposed = true
        if (promptHookRef) promptHookRef.current = null
        if (annotateBridgeRef) annotateBridgeRef.current = null
        sharedAnnoPopupBridge.openSentPillPopover = null
        sharedAnnoPopupBridge.scheduleClosePopover = null
        sharedAnnoPopupBridge.openQuoteHoverCard = null
        sharedAnnoPopupBridge.closeQuoteHoverCard = null
        sharedAnnoPopupBridge.onFlowChanged = null
        unsubCfg()
        document.removeEventListener('click', onCaptureClick, true)
        document.removeEventListener('pointerdown', onCapturePointerDown, true)
        document.removeEventListener('mousedown', onMouseDown, true)
        window.removeEventListener('keydown', onKeyDown, true)
        closeAllPopups()
        teardownBadges()
        for (const el of document.querySelectorAll('.dsh-cl-anno-bar')) el.remove()
        for (const el of document.querySelectorAll('.dsh-cl-has-anno')) el.classList.remove('dsh-cl-has-anno')
      }
    }

    // ── F18: Lightweight Fullscreen Image Viewer + 7-in-1 Vector Annotator ──
    const IV_SVG = {
      cursor: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 9-6.5 1.8L10 20 5 3z"/></svg>',
      pen: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c2-4 4-8 6-8s1 6 3 6 3-7 5-7 2 5 4 5"/></svg>',
      text: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 7 5 5 19 5 19 7"/><line x1="12" y1="5" x2="12" y2="19"/><line x1="9" y1="19" x2="15" y2="19"/></svg>',
      shape: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.5" cy="9.5" r="4.5"/><rect x="10.5" y="10.5" width="9" height="9" rx="1.5"/></svg>',
      rect: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="5" width="16" height="14" rx="2"/></svg>',
      circle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8"/></svg>',
      arrow: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="10 5 19 5 19 14"/></svg>',
      eraser: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20H7L3 16a2 2 0 0 1 0-2.8l9.9-9.9a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L12 20"/><path d="M9 9l6 6"/></svg>',
      undo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
      redo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
      comment: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3"/><path d="M16 4h3a1 1 0 0 1 1 1v3"/><path d="M4 16v3a1 1 0 0 0 1 1h3"/><path d="M13 13l7 3-3 1-1 3-3-7z"/></svg>',
      close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>',
    }

    const IV_COLORS = ['#d93829', '#f2b600', '#2d7ff9', '#1f9d55', '#ffffff', '#1b1b1b']
    const IV_ERASER_SIZES = [
      { key: 'sm', label: '细橡皮擦', ratio: 0.014, dotPx: 7 },
      { key: 'md', label: '中橡皮擦', ratio: 0.028, dotPx: 12 },
      { key: 'lg', label: '粗橡皮擦', ratio: 0.052, dotPx: 18 },
    ]

    function drawVectorShape(ctx, shape, w, h) {
      const lw = Math.max(2.5, Math.min(w, h) * 0.0042)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      if (shape.type === 'erase' && Array.isArray(shape.points) && shape.points.length > 0) {
        const er = Math.max(6, Math.min(w, h) * (shape.size || 0.028))
        ctx.globalCompositeOperation = 'destination-out'
        ctx.strokeStyle = 'rgba(0,0,0,1)'
        ctx.fillStyle = 'rgba(0,0,0,1)'
        ctx.lineWidth = er
        if (shape.points.length === 1) {
          ctx.beginPath()
          ctx.arc(shape.points[0].x * w, shape.points[0].y * h, er / 2, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.moveTo(shape.points[0].x * w, shape.points[0].y * h)
          for (let i = 1; i < shape.points.length; i++) {
            ctx.lineTo(shape.points[i].x * w, shape.points[i].y * h)
          }
          ctx.stroke()
        }
        ctx.restore()
        return
      }

      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = shape.color || '#d93829'
      ctx.fillStyle = shape.color || '#d93829'
      ctx.lineWidth = lw

      if (shape.type === 'pen' && Array.isArray(shape.points) && shape.points.length > 0) {
        ctx.beginPath()
        ctx.moveTo(shape.points[0].x * w, shape.points[0].y * h)
        for (let i = 1; i < shape.points.length; i++) {
          ctx.lineTo(shape.points[i].x * w, shape.points[i].y * h)
        }
        ctx.stroke()
      } else if (shape.type === 'rect') {
        const x = Math.min(shape.x1, shape.x2) * w
        const y = Math.min(shape.y1, shape.y2) * h
        const rw = Math.abs(shape.x2 - shape.x1) * w
        const rh = Math.abs(shape.y2 - shape.y1) * h
        ctx.strokeRect(x, y, rw, rh)
      } else if (shape.type === 'circle') {
        const cx = ((shape.x1 + shape.x2) / 2) * w
        const cy = ((shape.y1 + shape.y2) / 2) * h
        const rx = Math.abs(shape.x2 - shape.x1) * w / 2
        const ry = Math.abs(shape.y2 - shape.y1) * h / 2
        ctx.beginPath()
        ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2)
        ctx.stroke()
      } else if (shape.type === 'arrow') {
        const x1 = shape.x1 * w, y1 = shape.y1 * h
        const x2 = shape.x2 * w, y2 = shape.y2 * h
        const ang = Math.atan2(y2 - y1, x2 - x1)
        const head = Math.max(12, lw * 4.2)
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - head * Math.cos(ang - Math.PI / 6), y2 - head * Math.sin(ang - Math.PI / 6))
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - head * Math.cos(ang + Math.PI / 6), y2 - head * Math.sin(ang + Math.PI / 6))
        ctx.stroke()
      } else if (shape.type === 'text' && shape.text) {
        const fontSize = Math.max(16, Math.round(Math.min(w, h) * 0.032))
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif`
        ctx.textBaseline = 'top'
        const x = shape.x * w
        const y = shape.y * h
        // Subtle contrast halo so text stays legible on dark or bright photos
        ctx.lineWidth = Math.max(3, fontSize * 0.16)
        ctx.strokeStyle = shape.color === '#ffffff' ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.82)'
        ctx.strokeText(shape.text, x, y)
        ctx.fillStyle = shape.color || '#d93829'
        ctx.fillText(shape.text, x, y)
      }
      ctx.restore()
    }

    function getVectorShapeBounds(ctx, shape, w, h) {
      if (!shape || shape.type === 'erase') return null
      if (shape.type === 'pen' && Array.isArray(shape.points) && shape.points.length > 0) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const pt of shape.points) {
          if (pt.x < minX) minX = pt.x
          if (pt.y < minY) minY = pt.y
          if (pt.x > maxX) maxX = pt.x
          if (pt.y > maxY) maxY = pt.y
        }
        return { x: minX * w, y: minY * h, width: Math.max(4, (maxX - minX) * w), height: Math.max(4, (maxY - minY) * h) }
      }
      if (shape.type === 'rect' || shape.type === 'circle' || shape.type === 'arrow') {
        const minX = Math.min(shape.x1, shape.x2) * w
        const minY = Math.min(shape.y1, shape.y2) * h
        return { x: minX, y: minY, width: Math.max(4, Math.abs(shape.x2 - shape.x1) * w), height: Math.max(4, Math.abs(shape.y2 - shape.y1) * h) }
      }
      if (shape.type === 'text' && shape.text) {
        const fontSize = Math.max(16, Math.round(Math.min(w, h) * 0.032))
        ctx.save()
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif`
        const tw = Math.max(16, ctx.measureText(shape.text).width)
        ctx.restore()
        return { x: shape.x * w, y: shape.y * h, width: tw, height: fontSize * 1.18 }
      }
      return null
    }

    function renderAllAnnotations(targetCtx, inkCanvas, list, previewShape, w, h, selectedIdx = -1, dpr = 1) {
      const all = previewShape ? [...list, previewShape] : list
      const hasErase = all.some((sh) => sh && sh.type === 'erase')

      if (hasErase && inkCanvas) {
        const iw = Math.max(1, Math.round(w * dpr))
        const ih = Math.max(1, Math.round(h * dpr))
        if (inkCanvas.width !== iw || inkCanvas.height !== ih) {
          inkCanvas.width = iw
          inkCanvas.height = ih
        }
        const inkCtx = inkCanvas.getContext('2d')
        inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        inkCtx.clearRect(0, 0, w, h)
        for (const sh of all) {
          if (sh && sh.type !== 'text') drawVectorShape(inkCtx, sh, w, h)
        }
        targetCtx.save()
        targetCtx.globalCompositeOperation = 'source-over'
        targetCtx.drawImage(inkCanvas, 0, 0, iw, ih, 0, 0, w, h)
        targetCtx.restore()
      } else {
        for (const sh of all) {
          if (sh && sh.type !== 'text' && sh.type !== 'erase') drawVectorShape(targetCtx, sh, w, h)
        }
      }

      // Draw text annotations strictly above ink layer so eraser never damages text
      for (const sh of all) {
        if (sh && sh.type === 'text') drawVectorShape(targetCtx, sh, w, h)
      }

      if (selectedIdx >= 0 && list[selectedIdx]) {
        const b = getVectorShapeBounds(targetCtx, list[selectedIdx], w, h)
        if (b) {
          const pad = 6
          targetCtx.save()
          targetCtx.lineWidth = 2
          targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
          targetCtx.strokeRect(b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2)
          targetCtx.setLineDash([5, 4])
          targetCtx.lineWidth = 1.6
          targetCtx.strokeStyle = '#3b7be5'
          targetCtx.strokeRect(b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2)
          targetCtx.restore()
        }
      }
    }

    function hitTestVectorShape(ctx, shape, nx, ny, w, h) {
      if (!shape || shape.type === 'erase') return false
      const tol = 0.025
      if (shape.type === 'pen' && Array.isArray(shape.points)) {
        for (const pt of shape.points) {
          if (Math.hypot(pt.x - nx, pt.y - ny) <= tol) return true
        }
        return false
      }
      if (shape.type === 'rect' || shape.type === 'circle' || shape.type === 'arrow') {
        const minX = Math.min(shape.x1, shape.x2) - tol
        const maxX = Math.max(shape.x1, shape.x2) + tol
        const minY = Math.min(shape.y1, shape.y2) - tol
        const maxY = Math.max(shape.y1, shape.y2) + tol
        return nx >= minX && nx <= maxX && ny >= minY && ny <= maxY
      }
      if (shape.type === 'text' && ctx && w && h) {
        const b = getVectorShapeBounds(ctx, shape, w, h)
        if (!b) return false
        const px = nx * w
        const py = ny * h
        return px >= b.x - 8 && px <= b.x + b.width + 8 && py >= b.y - 6 && py <= b.y + b.height + 6
      }
      return false
    }

    function offsetVectorShape(shape, dx, dy) {
      if (shape.type === 'pen' && Array.isArray(shape.points)) {
        return { ...shape, points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
      }
      if (shape.type === 'rect' || shape.type === 'circle' || shape.type === 'arrow') {
        return { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy }
      }
      if (shape.type === 'text') {
        return { ...shape, x: shape.x + dx, y: shape.y + dy }
      }
      return shape
    }

    function installImageViewerFeature(configStore, servicesRef, fileUploadRef) {
      let activeClose = null
      let disposed = false

      const resolveActiveSessionId = () => {
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        if (flow) {
          const firstRow = flow.querySelector(':scope > [data-chat-flow-kind]')
          const sid = firstRow ? (readFiberInfo(firstRow).sessionId || '') : ''
          if (sid) return sid
        }
        return ''
      }

      const collectComposerDraftImages = (card) => {
        const sessionId = resolveActiveSessionId()
        if (!card) return { sessionId, items: [] }
        const itemEls = card.querySelectorAll('[class*="imageItem"]')
        const items = []
        const seen = new Set()
        const fileInputEl = card.querySelector('input[type="file"]')

        for (const itemEl of itemEls) {
          const img = itemEl.querySelector('img[src]')
          if (!img) continue
          const src = img.getAttribute('src') || ''
          if (!src || seen.has(src)) continue
          seen.add(src)

          let attachmentId = ''
          let fileName = img.getAttribute('alt') || 'image.png'
          let onRemoveFn = null
          let onAddFilesFn = null

          try {
            const fk = Object.keys(itemEl).find((k) => k.startsWith('__reactFiber$'))
            if (fk) {
              let n = itemEl[fk]
              for (let d = 0; n && d < 35; d++) {
                const p = n.memoizedProps
                if (p && typeof p === 'object') {
                  if (!attachmentId && p.attachment && typeof p.attachment.id === 'string') {
                    attachmentId = p.attachment.id
                    if (p.attachment.file && p.attachment.file.name) fileName = p.attachment.file.name
                  }
                  if (!onRemoveFn && typeof p.onRemove === 'function') onRemoveFn = p.onRemove
                  if (!onRemoveFn && typeof p.onRemoveAttachment === 'function') onRemoveFn = p.onRemoveAttachment
                  if (!onAddFilesFn && typeof p.onAddFiles === 'function') onAddFilesFn = p.onAddFiles
                }
                if (attachmentId && onRemoveFn && onAddFilesFn) break
                n = n.return
              }
            }
          } catch {}

          const removeBtnEl = itemEl.querySelector('button[class*="remove"], button[aria-label*="移除"], button[aria-label*="删除"], button[aria-label*="Remove" i]')

          items.push({
            src,
            alt: fileName,
            isDraft: true,
            removeDraft() {
              try {
                if (onRemoveFn && attachmentId) {
                  onRemoveFn(attachmentId)
                  return true
                }
              } catch {}
              try {
                if (removeBtnEl) {
                  removeBtnEl.click()
                  return true
                }
              } catch {}
              return false
            },
            addDraftFile(file) {
              try {
                if (onAddFilesFn) {
                  onAddFilesFn([file])
                  return true
                }
              } catch {}
              try {
                if (fileInputEl && typeof DataTransfer === 'function') {
                  const dt = new DataTransfer()
                  dt.items.add(file)
                  fileInputEl.files = dt.files
                  fileInputEl.dispatchEvent(new Event('change', { bubbles: true }))
                  return true
                }
              } catch {}
              return false
            },
          })
        }
        return { sessionId, items }
      }

      const collectSessionImages = () => {
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        if (!flow) return { sessionId: '', items: [] }
        const firstRow = flow.querySelector(':scope > [data-chat-flow-kind]')
        const sessionId = firstRow ? (readFiberInfo(firstRow).sessionId || '') : ''
        const seen = new Set()
        const items = []
        const imgs = flow.querySelectorAll('button[class*="imageButton"] img[src], [data-message-attachments] img[src], [data-chat-flow-kind="user"] img[src], [data-chat-flow-kind="steering"] img[src]')
        for (const img of imgs) {
          if (img.closest('[data-chatgpt-look-deleted="1"]')) continue
          const maxDim = Math.max(img.naturalWidth || 0, img.naturalHeight || 0, img.clientWidth || 0, img.clientHeight || 0)
          if (maxDim > 0 && maxDim < 40) continue
          const src = img.getAttribute('src') || ''
          if (!src || seen.has(src)) continue
          seen.add(src)
          items.push({ src, alt: img.getAttribute('alt') || '' })
        }
        return { sessionId, items }
      }

      const openViewer = (initialSrc, sessionId, items, { isComposerDraft = false } = {}) => {
        if (activeClose) activeClose()
        if (!items || items.length === 0) return
        let curIdx = Math.max(0, items.findIndex((it) => it.src === initialSrc))

        let scale = 1
        let tx = 0
        let ty = 0
        let uiMode = 'view' // 'view' | 'annotate' | 'comment'
        let tool = 'pen' // 'select' | 'pen' | 'text' | 'rect' | 'circle' | 'arrow' | 'eraser'
        let activeShapeKind = 'rect' // 'rect' | 'circle' | 'arrow'
        let color = IV_COLORS[0]
        let eraserSizeRatio = IV_ERASER_SIZES[1].ratio
        let shapes = []
        let selectedShapeIdx = -1
        let undoStack = []
        let redoStack = []
        let pins = [] // [{ id, x, y, text }]
        let nextPinId = 1
        let subpopKind = null // null | 'shape' | 'color' | 'eraser'
        let pinPopEl = null
        let textEditorEl = null
        const previewInkCanvas = document.createElement('canvas')

        const overlay = document.createElement('div')
        overlay.className = 'dsh-cl-iv-overlay'
        overlay.setAttribute('role', 'dialog')
        overlay.setAttribute('aria-modal', 'true')

        const closeBtn = document.createElement('button')
        closeBtn.type = 'button'
        closeBtn.className = 'dsh-cl-iv-close'
        closeBtn.title = '关闭（Esc）'
        closeBtn.setAttribute('aria-label', '关闭')
        closeBtn.innerHTML = IV_SVG.close

        const counterEl = document.createElement('div')
        counterEl.className = 'dsh-cl-iv-counter'

        const stage = document.createElement('div')
        stage.className = 'dsh-cl-iv-stage'

        const frame = document.createElement('div')
        frame.className = 'dsh-cl-iv-frame'

        const imgEl = document.createElement('img')
        imgEl.className = 'dsh-cl-iv-img'
        imgEl.draggable = false

        const canvas = document.createElement('canvas')
        canvas.className = 'dsh-cl-iv-canvas'

        const pinsLayer = document.createElement('div')
        pinsLayer.className = 'dsh-cl-iv-pins'

        frame.append(imgEl, canvas, pinsLayer)
        stage.appendChild(frame)

        // Bottom dock: floating tool pill + minimal prompt composer
        const dock = document.createElement('div')
        dock.className = 'dsh-cl-iv-dock'

        const pill = document.createElement('div')
        pill.className = 'dsh-cl-iv-pill'

        const composer = document.createElement('div')
        composer.className = 'dsh-cl-iv-composer'

        const badgeEl = document.createElement('span')
        badgeEl.className = 'dsh-cl-iv-composer-badge'
        badgeEl.style.display = 'none'

        const promptInput = document.createElement('input')
        promptInput.type = 'text'
        promptInput.className = 'dsh-cl-iv-composer-input'
        promptInput.placeholder = isComposerDraft
          ? '可选补充说明（回车应用回输入框，或点右侧 ↑ 直接发送）…'
          : '针对这张图提出要求，回车发送…'

        const applyDraftBtn = isComposerDraft ? document.createElement('button') : null
        if (applyDraftBtn) {
          applyDraftBtn.type = 'button'
          applyDraftBtn.className = 'dsh-cl-iv-apply-btn'
          applyDraftBtn.title = '将标注合成替换回输入框缩略图（暂不发送给模型）'
          applyDraftBtn.textContent = '✓ 应用到输入框'
        }

        const sendBtn = document.createElement('button')
        sendBtn.type = 'button'
        sendBtn.className = 'dsh-cl-ask-send'
        sendBtn.title = isComposerDraft ? '立即发送图片与标注' : '发送图片与标注（Enter）'
        sendBtn.innerHTML = ARROW_UP_SVG

        if (applyDraftBtn) composer.append(badgeEl, promptInput, applyDraftBtn, sendBtn)
        else composer.append(badgeEl, promptInput, sendBtn)
        dock.append(pill, composer)
        overlay.append(closeBtn, counterEl, stage, dock)
        document.body.appendChild(overlay)

        const closeFloatingEditors = () => {
          if (pinPopEl) { pinPopEl.remove(); pinPopEl = null }
          if (textEditorEl) { textEditorEl.remove(); textEditorEl = null }
        }

        const pushUndoSnapshot = () => {
          undoStack.push(JSON.parse(JSON.stringify(shapes)))
          if (undoStack.length > 40) undoStack.shift()
          redoStack = []
        }

        const updateBadge = () => {
          const visibleCount = shapes.filter((s) => s && s.type !== 'erase').length
          const parts = []
          if (visibleCount > 0) parts.push(`${visibleCount} 处标注`)
          if (pins.length > 0) parts.push(`${pins.length} 条评论`)
          if (parts.length > 0) {
            badgeEl.textContent = parts.join(' · ')
            badgeEl.style.display = ''
          } else {
            badgeEl.style.display = 'none'
          }
          const hasEdits = visibleCount > 0 || pins.length > 0
          if (applyDraftBtn) applyDraftBtn.disabled = !hasEdits
          sendBtn.disabled = !(hasEdits || promptInput.value.trim().length > 0)
        }

        const applyTransform = () => {
          frame.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`
          updateCursor()
        }

        const makeEraserCursor = () => {
          const base = Math.min(imgEl.clientWidth || 600, imgEl.clientHeight || 400)
          const dia = Math.max(10, Math.min(60, Math.round(base * eraserSizeRatio * scale)))
          const half = Math.ceil(dia / 2) + 2
          const box = half * 2
          const r = Math.max(3, dia / 2)
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}"><circle cx="${half}" cy="${half}" r="${r}" fill="rgba(255,255,255,0.22)" stroke="rgba(0,0,0,0.85)" stroke-width="2"/><circle cx="${half}" cy="${half}" r="${r}" fill="none" stroke="rgba(255,255,255,0.95)" stroke-width="1"/></svg>`
          return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${half} ${half}, crosshair`
        }

        const updateCursor = () => {
          if (dragState && (dragState.kind === 'pan' || dragState.kind === 'moveShape')) {
            canvas.style.cursor = 'grabbing'
            return
          }
          if (uiMode === 'comment') {
            canvas.style.cursor = 'crosshair'
          } else if (uiMode === 'annotate') {
            if (tool === 'select') canvas.style.cursor = 'default'
            else if (tool === 'text') canvas.style.cursor = 'text'
            else if (tool === 'eraser') canvas.style.cursor = makeEraserCursor()
            else canvas.style.cursor = 'crosshair'
          } else {
            canvas.style.cursor = scale > 1.02 ? 'grab' : 'default'
          }
        }

        let redrawRafId = 0
        let pendingPreviewShape = null
        let hasPendingRedraw = false

        const redrawCanvas = (previewShape = null) => {
          if (redrawRafId) { cancelAnimationFrame(redrawRafId); redrawRafId = 0 }
          hasPendingRedraw = false
          const w = imgEl.clientWidth
          const h = imgEl.clientHeight
          if (!w || !h) return
          const dpr = Math.min(window.devicePixelRatio || 1, 2)
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr)
            canvas.height = Math.round(h * dpr)
          }
          const c2d = canvas.getContext('2d')
          c2d.setTransform(dpr, 0, 0, dpr, 0, 0)
          c2d.clearRect(0, 0, w, h)
          const selIdx = (uiMode === 'annotate' && tool === 'select') ? selectedShapeIdx : -1
          renderAllAnnotations(c2d, previewInkCanvas, shapes, previewShape, w, h, selIdx, dpr)
        }

        const scheduleRedrawCanvas = (previewShape = null) => {
          pendingPreviewShape = previewShape
          hasPendingRedraw = true
          if (redrawRafId) return
          redrawRafId = requestAnimationFrame(() => {
            redrawRafId = 0
            if (hasPendingRedraw) redrawCanvas(pendingPreviewShape)
          })
        }

        const openPinEditor = (pin, clientX, clientY) => {
          closeFloatingEditors()
          pinPopEl = document.createElement('div')
          pinPopEl.className = 'dsh-cl-iv-pin-pop'
          const inp = document.createElement('input')
          inp.type = 'text'
          inp.className = 'dsh-cl-iv-pin-input'
          inp.placeholder = `评论 #${pins.indexOf(pin) + 1}…`
          inp.value = pin.text || ''

          const delBtn = document.createElement('button')
          delBtn.type = 'button'
          delBtn.className = 'dsh-cl-find-btn'
          delBtn.textContent = '删'
          delBtn.title = '删除这条评论'
          delBtn.addEventListener('click', () => {
            pins = pins.filter((p) => p.id !== pin.id)
            closeFloatingEditors()
            renderPins()
            updateBadge()
          })

          const okBtn = document.createElement('button')
          okBtn.type = 'button'
          okBtn.className = 'dsh-cl-ask-send'
          okBtn.innerHTML = CHECK_OK_SVG
          const origPinText = pin.text || ''
          const savePin = () => {
            pin.text = inp.value.trim()
            if (!pin.text) pins = pins.filter((p) => p.id !== pin.id)
            closeFloatingEditors()
            renderPins()
            updateBadge()
          }
          const cancelPin = () => {
            if (!origPinText) pins = pins.filter((p) => p.id !== pin.id)
            closeFloatingEditors()
            renderPins()
            updateBadge()
          }
          okBtn.addEventListener('click', savePin)
          inp.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); ev.stopPropagation(); savePin() }
            else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelPin() }
          })

          pinPopEl.append(inp, delBtn, okBtn)
          document.body.appendChild(pinPopEl)
          const vw = window.innerWidth || 1200
          const vh = window.innerHeight || 800
          pinPopEl.style.left = `${Math.round(Math.max(16, Math.min(vw - 320, clientX + 14)))}px`
          pinPopEl.style.top = `${Math.round(Math.max(16, Math.min(vh - 150, clientY - 22)))}px`
          inp.focus()
        }

        const renderPins = () => {
          pinsLayer.replaceChildren()
          pins.forEach((pin, idx) => {
            const el = document.createElement('button')
            el.type = 'button'
            el.className = 'dsh-cl-iv-pin'
            el.style.left = `${(pin.x * 100).toFixed(2)}%`
            el.style.top = `${(pin.y * 100).toFixed(2)}%`
            el.textContent = String(idx + 1)
            el.title = pin.text || `评论 #${idx + 1}`
            el.addEventListener('click', (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              openPinEditor(pin, ev.clientX, ev.clientY)
            })
            pinsLayer.appendChild(el)
          })
        }

        const renderPill = () => {
          pill.replaceChildren()
          const mkBtn = (html, { title, active = false, disabled = false, onClick }) => {
            const b = document.createElement('button')
            b.type = 'button'
            b.className = `dsh-cl-iv-tool${active ? ' is-active' : ''}`
            b.innerHTML = html
            if (title) b.title = title
            b.disabled = disabled
            b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); onClick(ev) })
            return b
          }

          if (uiMode !== 'annotate') {
            pill.append(
              mkBtn(`${IV_SVG.pen}<span>标注</span>`, {
                title: '打开图片标注工具',
                onClick: () => { uiMode = 'annotate'; subpopKind = null; closeFloatingEditors(); renderPill(); updateCursor() },
              }),
              mkBtn(`${IV_SVG.comment}<span>添加评论</span>`, {
                title: '点击图片任意位置添加编号评论',
                active: uiMode === 'comment',
                onClick: () => {
                  uiMode = uiMode === 'comment' ? 'view' : 'comment'
                  subpopKind = null
                  closeFloatingEditors()
                  renderPill()
                  updateCursor()
                },
              }),
            )
            return
          }

          // 7-in-1 annotation toolbar aligned with ChatGPT screenshot
          const shapeIcon = activeShapeKind === 'circle' ? IV_SVG.circle : activeShapeKind === 'arrow' ? IV_SVG.arrow : IV_SVG.shape
          const shapeBtn = mkBtn(shapeIcon, {
            title: '图形（矩形 / 圆形 / 箭头）',
            active: tool === 'rect' || tool === 'circle' || tool === 'arrow',
            onClick: () => {
              if (tool !== 'rect' && tool !== 'circle' && tool !== 'arrow') {
                tool = activeShapeKind
                subpopKind = 'shape'
              } else {
                subpopKind = subpopKind === 'shape' ? null : 'shape'
              }
              renderPill()
              updateCursor()
            },
          })

          const colorBtn = mkBtn(`<span class="dsh-cl-iv-color-dot" style="background:${color}"></span>`, {
            title: '切换标注颜色',
            onClick: () => {
              subpopKind = subpopKind === 'color' ? null : 'color'
              renderPill()
            },
          })

          const sep1 = document.createElement('span')
          sep1.className = 'dsh-cl-iv-sep'
          const sep2 = document.createElement('span')
          sep2.className = 'dsh-cl-iv-sep'

          pill.append(
            mkBtn(IV_SVG.cursor, {
              title: '选择并拖动标注（选中后按 Delete 删除）',
              active: tool === 'select',
              onClick: () => { tool = 'select'; subpopKind = null; renderPill(); updateCursor(); redrawCanvas() },
            }),
            mkBtn(IV_SVG.pen, {
              title: '自由画笔',
              active: tool === 'pen',
              onClick: () => { tool = 'pen'; selectedShapeIdx = -1; subpopKind = null; renderPill(); updateCursor(); redrawCanvas() },
            }),
            mkBtn(IV_SVG.text, {
              title: '文字标注',
              active: tool === 'text',
              onClick: () => { tool = 'text'; selectedShapeIdx = -1; subpopKind = null; renderPill(); updateCursor(); redrawCanvas() },
            }),
            shapeBtn,
            colorBtn,
            mkBtn(IV_SVG.eraser, {
              title: '精细橡皮擦（仅擦画笔与图形，再点可切粗细）',
              active: tool === 'eraser',
              onClick: () => {
                selectedShapeIdx = -1
                if (tool === 'eraser') {
                  subpopKind = subpopKind === 'eraser' ? null : 'eraser'
                } else {
                  tool = 'eraser'
                  subpopKind = 'eraser'
                }
                renderPill()
                updateCursor()
                redrawCanvas()
              },
            }),
            sep1,
            mkBtn(IV_SVG.undo, {
              title: '撤销（Ctrl+Z）',
              disabled: undoStack.length === 0,
              onClick: () => {
                if (undoStack.length === 0) return
                redoStack.push(JSON.parse(JSON.stringify(shapes)))
                shapes = undoStack.pop()
                selectedShapeIdx = -1
                redrawCanvas()
                renderPill()
                updateBadge()
              },
            }),
            mkBtn(IV_SVG.redo, {
              title: '重做（Ctrl+Shift+Z）',
              disabled: redoStack.length === 0,
              onClick: () => {
                if (redoStack.length === 0) return
                undoStack.push(JSON.parse(JSON.stringify(shapes)))
                shapes = redoStack.pop()
                selectedShapeIdx = -1
                redrawCanvas()
                renderPill()
                updateBadge()
              },
            }),
            sep2,
            mkBtn(IV_SVG.close, {
              title: '退出标注模式',
              onClick: () => { uiMode = 'view'; selectedShapeIdx = -1; subpopKind = null; closeFloatingEditors(); renderPill(); updateCursor(); redrawCanvas() },
            }),
          )

          if (subpopKind === 'shape') {
            const pop = document.createElement('div')
            pop.className = 'dsh-cl-iv-subpop'
            for (const [k, svg, label] of [['rect', IV_SVG.rect, '矩形框'], ['circle', IV_SVG.circle, '圆形框'], ['arrow', IV_SVG.arrow, '箭头']]) {
              pop.appendChild(mkBtn(svg, {
                title: label,
                active: activeShapeKind === k,
                onClick: () => { activeShapeKind = k; tool = k; selectedShapeIdx = -1; subpopKind = null; renderPill(); updateCursor(); redrawCanvas() },
              }))
            }
            pill.appendChild(pop)
          } else if (subpopKind === 'color') {
            const pop = document.createElement('div')
            pop.className = 'dsh-cl-iv-subpop'
            for (const c of IV_COLORS) {
              pop.appendChild(mkBtn(`<span class="dsh-cl-iv-color-dot" style="background:${c}"></span>`, {
                active: color === c,
                onClick: () => { color = c; subpopKind = null; renderPill() },
              }))
            }
            pill.appendChild(pop)
          } else if (subpopKind === 'eraser') {
            const pop = document.createElement('div')
            pop.className = 'dsh-cl-iv-subpop'
            for (const es of IV_ERASER_SIZES) {
              pop.appendChild(mkBtn(`<span class="dsh-cl-iv-color-dot" style="width:${es.dotPx}px;height:${es.dotPx}px;background:#2a2a2e;border-color:rgba(0,0,0,0.28)"></span>`, {
                title: es.label,
                active: eraserSizeRatio === es.ratio,
                onClick: () => { eraserSizeRatio = es.ratio; subpopKind = null; renderPill(); updateCursor() },
              }))
            }
            pill.appendChild(pop)
          }
        }

        const loadImageIndex = (nextIdx) => {
          curIdx = (nextIdx + items.length) % items.length
          scale = 1
          tx = 0
          ty = 0
          shapes = []
          selectedShapeIdx = -1
          undoStack = []
          redoStack = []
          pins = []
          subpopKind = null
          closeFloatingEditors()
          counterEl.textContent = items.length > 1 ? `${curIdx + 1} / ${items.length}` : ''
          counterEl.style.display = items.length > 1 ? '' : 'none'
          imgEl.src = items[curIdx].src
          applyTransform()
          renderPins()
          renderPill()
          updateBadge()
        }

        imgEl.addEventListener('load', () => { redrawCanvas(); updateCursor() })

        // Wheel zoom (centered smoothly around cursor)
        stage.addEventListener('wheel', (ev) => {
          ev.preventDefault()
          const rect = frame.getBoundingClientRect()
          const factor = ev.deltaY < 0 ? 1.16 : 1 / 1.16
          const nextScale = Math.max(0.5, Math.min(6, scale * factor))
          const ratio = nextScale / scale
          const cx = rect.left + rect.width / 2
          const cy = rect.top + rect.height / 2
          tx -= (ev.clientX - cx) * (ratio - 1)
          ty -= (ev.clientY - cy) * (ratio - 1)
          scale = nextScale
          if (Math.abs(scale - 1) < 0.04) { scale = 1; tx = 0; ty = 0 }
          applyTransform()
        }, { passive: false })

        // Double click to reset zoom/pan
        frame.addEventListener('dblclick', (ev) => {
          if (uiMode !== 'view') return
          ev.preventDefault()
          scale = 1
          tx = 0
          ty = 0
          applyTransform()
        })

        // Unified pointer interactions: pan / annotate / comment pin
        const getNormalizedPoint = (ev) => {
          const rect = canvas.getBoundingClientRect()
          if (!rect.width || !rect.height) return null
          return {
            x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height)),
          }
        }

        let dragState = null

        canvas.addEventListener('pointerdown', (ev) => {
          if (ev.button !== 0) return
          ev.stopPropagation()
          subpopKind = null
          const pt = getNormalizedPoint(ev)
          if (!pt) return

          if (uiMode === 'comment') {
            const pin = { id: nextPinId++, x: pt.x, y: pt.y, text: '' }
            pins.push(pin)
            renderPins()
            updateBadge()
            openPinEditor(pin, ev.clientX, ev.clientY)
            return
          }

          if (uiMode === 'view') {
            if (scale > 1.02) {
              dragState = { kind: 'pan', startX: ev.clientX, startY: ev.clientY, origTx: tx, origTy: ty }
              canvas.setPointerCapture(ev.pointerId)
              canvas.style.cursor = 'grabbing'
            }
            return
          }

          // Annotate mode
          if (tool === 'text') {
            ev.preventDefault()
            closeFloatingEditors()
            const editor = document.createElement('input')
            textEditorEl = editor
            editor.type = 'text'
            editor.className = 'dsh-cl-iv-text-editor'
            editor.placeholder = '输入标注文字…'
            const vw = window.innerWidth || 1200
            const vh = window.innerHeight || 800
            editor.style.left = `${Math.round(Math.max(16, Math.min(vw - 180, ev.clientX)))}px`
            editor.style.top = `${Math.round(Math.max(16, Math.min(vh - 140, ev.clientY - 14)))}px`
            editor.style.color = color === '#ffffff' ? '#1b1b1b' : color
            const createdAt = performance.now()
            let finished = false
            const commitText = () => {
              if (finished || textEditorEl !== editor) return
              finished = true
              const val = editor.value.trim()
              closeFloatingEditors()
              if (val) {
                pushUndoSnapshot()
                shapes.push({ type: 'text', x: pt.x, y: pt.y, text: val, color })
                redrawCanvas()
                renderPill()
                updateBadge()
              }
            }
            editor.addEventListener('pointerdown', (pev) => pev.stopPropagation())
            editor.addEventListener('mousedown', (mev) => mev.stopPropagation())
            editor.addEventListener('keydown', (kev) => {
              if (kev.key === 'Enter' && !kev.isComposing) { kev.preventDefault(); kev.stopPropagation(); commitText() }
              else if (kev.key === 'Escape') { kev.preventDefault(); kev.stopPropagation(); finished = true; closeFloatingEditors() }
            })
            editor.addEventListener('blur', () => {
              if (finished || textEditorEl !== editor) return
              if (performance.now() - createdAt < 200) {
                requestAnimationFrame(() => { if (!finished && textEditorEl === editor) editor.focus() })
                return
              }
              commitText()
            })
            document.body.appendChild(editor)
            requestAnimationFrame(() => { if (!finished && textEditorEl === editor) editor.focus() })
            return
          }

          if (tool === 'eraser') {
            if (subpopKind) { subpopKind = null; renderPill() }
            dragState = { kind: 'erase', shape: { type: 'erase', size: eraserSizeRatio, points: [pt] } }
            canvas.setPointerCapture(ev.pointerId)
            redrawCanvas(dragState.shape)
            return
          }

          if (tool === 'select') {
            const c2d = canvas.getContext('2d')
            const cw = imgEl.clientWidth
            const ch = imgEl.clientHeight
            let hitIdx = -1
            for (let i = shapes.length - 1; i >= 0; i--) {
              if (hitTestVectorShape(c2d, shapes[i], pt.x, pt.y, cw, ch)) { hitIdx = i; break }
            }
            selectedShapeIdx = hitIdx
            redrawCanvas()
            if (hitIdx >= 0) {
              dragState = { kind: 'moveShape', index: hitIdx, origShape: JSON.parse(JSON.stringify(shapes[hitIdx])), startPt: pt, startClientX: ev.clientX, startClientY: ev.clientY, pushedUndo: false }
              canvas.setPointerCapture(ev.pointerId)
              canvas.style.cursor = 'grabbing'
            } else if (scale > 1.02) {
              dragState = { kind: 'pan', startX: ev.clientX, startY: ev.clientY, origTx: tx, origTy: ty }
              canvas.setPointerCapture(ev.pointerId)
              canvas.style.cursor = 'grabbing'
            }
            return
          }

          if (tool === 'pen') {
            dragState = { kind: 'draw', shape: { type: 'pen', color, points: [pt] } }
            canvas.setPointerCapture(ev.pointerId)
            redrawCanvas(dragState.shape)
            return
          }

          if (tool === 'rect' || tool === 'circle' || tool === 'arrow') {
            dragState = { kind: 'draw', shape: { type: tool, color, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y } }
            canvas.setPointerCapture(ev.pointerId)
            redrawCanvas(dragState.shape)
          }
        })

        canvas.addEventListener('pointermove', (ev) => {
          if (!dragState) return
          if (dragState.kind === 'pan') {
            tx = dragState.origTx + (ev.clientX - dragState.startX)
            ty = dragState.origTy + (ev.clientY - dragState.startY)
            applyTransform()
            return
          }
          const pt = getNormalizedPoint(ev)
          if (!pt) return
          if (dragState.kind === 'erase') {
            dragState.shape.points.push(pt)
            scheduleRedrawCanvas(dragState.shape)
          } else if (dragState.kind === 'moveShape') {
            if (!dragState.pushedUndo && Math.hypot(ev.clientX - dragState.startClientX, ev.clientY - dragState.startClientY) >= 2) {
              pushUndoSnapshot()
              dragState.pushedUndo = true
            }
            if (dragState.pushedUndo) {
              shapes[dragState.index] = offsetVectorShape(dragState.origShape, pt.x - dragState.startPt.x, pt.y - dragState.startPt.y)
              scheduleRedrawCanvas()
            }
          } else if (dragState.kind === 'draw') {
            const sh = dragState.shape
            if (sh.type === 'pen') sh.points.push(pt)
            else { sh.x2 = pt.x; sh.y2 = pt.y }
            scheduleRedrawCanvas(sh)
          }
        })

        const endDrag = () => {
          if (!dragState) return
          if (dragState.kind === 'draw') {
            const sh = dragState.shape
            const valid = sh.type === 'pen'
              ? sh.points.length >= 2
              : Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1) > 0.008
            if (valid) {
              pushUndoSnapshot()
              shapes.push(sh)
              renderPill()
              updateBadge()
            }
            redrawCanvas()
          } else if (dragState.kind === 'erase') {
            if (shapes.some((s) => s && s.type !== 'erase' && s.type !== 'text') && dragState.shape.points.length >= 1) {
              pushUndoSnapshot()
              shapes.push(dragState.shape)
              renderPill()
              updateBadge()
            }
            redrawCanvas()
          } else if (dragState.kind === 'moveShape' && dragState.pushedUndo) {
            renderPill()
          }
          dragState = null
          updateCursor()
        }
        canvas.addEventListener('pointerup', endDrag)
        canvas.addEventListener('pointercancel', endDrag)

        // Click blank backdrop closes viewer
        stage.addEventListener('mousedown', (ev) => {
          if (ev.target === stage) closeViewer()
        })

        // Compose final annotated PNG Blob and send via native fileUpload + sessionFace.prompt
        const renderCompositePngBlob = () => new Promise((resolve, reject) => {
          const nw = imgEl.naturalWidth || imgEl.clientWidth
          const nh = imgEl.naturalHeight || imgEl.clientHeight
          if (!nw || !nh) { reject(new Error('图片尚未加载完成')); return }
          const maxSide = 2048
          const ratio = Math.min(1, maxSide / Math.max(nw, nh))
          const outW = Math.round(nw * ratio)
          const outH = Math.round(nh * ratio)
          const off = document.createElement('canvas')
          off.width = outW
          off.height = outH
          const ctx2d = off.getContext('2d')
          ctx2d.drawImage(imgEl, 0, 0, outW, outH)
          const exportInk = document.createElement('canvas')
          renderAllAnnotations(ctx2d, exportInk, shapes, null, outW, outH, -1, 1)
          // Bake numbered comment pins onto composite image so AI sees exact coordinates
          pins.forEach((pin, idx) => {
            const px = pin.x * outW
            const py = pin.y * outH
            const r = Math.max(14, Math.min(outW, outH) * 0.018)
            ctx2d.save()
            ctx2d.beginPath()
            ctx2d.arc(px, py, r, 0, Math.PI * 2)
            ctx2d.fillStyle = '#d93829'
            ctx2d.fill()
            ctx2d.lineWidth = Math.max(2.5, r * 0.16)
            ctx2d.strokeStyle = '#ffffff'
            ctx2d.stroke()
            ctx2d.fillStyle = '#ffffff'
            ctx2d.font = `700 ${Math.round(r * 1.15)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
            ctx2d.textAlign = 'center'
            ctx2d.textBaseline = 'middle'
            ctx2d.fillText(String(idx + 1), px, py + 0.5)
            ctx2d.restore()
          })
          try {
            off.toBlob((blob) => {
              off.width = 0; off.height = 0
              exportInk.width = 0; exportInk.height = 0
              if (blob) resolve(blob)
              else reject(new Error('合成标注图片失败'))
            }, 'image/png')
          } catch {
            off.width = 0; off.height = 0
            exportInk.width = 0; exportInk.height = 0
            reject(new Error('该外链图片受跨域限制，无法导出合成标注图'))
          }
        })

        let sending = false

        const applyAnnotatedToComposerDraft = async () => {
          if (sending || !isComposerDraft) return
          const curItem = items[curIdx]
          const hasVisibleShapes = shapes.some((s) => s && s.type !== 'erase')
          if (!curItem || (!hasVisibleShapes && pins.length === 0)) return
          sending = true
          if (applyDraftBtn) applyDraftBtn.disabled = true
          sendBtn.disabled = true
          promptInput.disabled = true
          try {
            const blob = await renderCompositePngBlob()
            const file = new File([blob], `annotated-${Date.now()}.png`, { type: 'image/png' })
            const extraNote = promptInput.value.trim()
            const noteLines = []
            if (pins.length > 0) {
              noteLines.push('图中编号位置对应的修改意见：')
              pins.forEach((p, idx) => {
                noteLines.push(`${idx + 1}. ${p.text || '（请检查此标注位置）'}`)
              })
            }
            if (extraNote) noteLines.push(extraNote)

            const added = typeof curItem.addDraftFile === 'function' ? curItem.addDraftFile(file) : false
            if (!added) {
              // Safe fallback: copy annotated PNG to clipboard so work is never lost if DSH changes composer DOM
              try {
                if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
                  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
                  closeViewer()
                  showNoticeToast('已将标注图复制到剪贴板，按 Ctrl+V 即可粘贴替换', { durationMs: 3600 })
                  return
                }
              } catch {}
              throw new Error('未能写入输入框附件栏')
            }
            if (typeof curItem.removeDraft === 'function') curItem.removeDraft()
            closeViewer()
            const ed = document.querySelector('[data-composer-input]')
            if (ed) {
              ed.focus()
              if (noteLines.length > 0) {
                try {
                  const sel = window.getSelection()
                  if (sel) {
                    const r = document.createRange()
                    r.selectNodeContents(ed)
                    r.collapse(false)
                    sel.removeAllRanges()
                    sel.addRange(r)
                  }
                  const existingTxt = (ed.innerText || ed.textContent || '').trim()
                  const toInsert = existingTxt ? `\n${noteLines.join('\n')}` : noteLines.join('\n')
                  document.execCommand('insertText', false, toInsert)
                } catch {}
              }
            }
            showNoticeToast('已将标注更新到输入框缩略图', { durationMs: 2200 })
          } catch (err) {
            sending = false
            promptInput.disabled = false
            updateBadge()
            console.error(`[${PLUGIN_ID}] apply annotated draft image failed:`, err)
            showNoticeToast(`更新缩略图失败：${String((err && err.message) || err)}`, { error: true, durationMs: 4000 })
          }
        }

        const submitAnnotatedImage = async () => {
          if (sending) return
          const extraNote = promptInput.value.trim()
          const hasVisibleShapes = shapes.some((s) => s && s.type !== 'erase')
          if (!extraNote && !hasVisibleShapes && pins.length === 0) return
          const sessionsSvc = servicesRef && servicesRef.current ? servicesRef.current.sessions : null
          const uploadSvc = fileUploadRef && fileUploadRef.current ? fileUploadRef.current : null
          if (!sessionId || !sessionsSvc || typeof sessionsSvc.using !== 'function') {
            showNoticeToast('会话服务尚未就绪，未能发送图片', { error: true })
            return
          }
          if (!uploadSvc || typeof uploadSvc.uploadImage !== 'function') {
            showNoticeToast('当前版本未暴露图片上传服务，未能自动发送图片附件', { error: true })
            return
          }
          sending = true
          if (applyDraftBtn) applyDraftBtn.disabled = true
          sendBtn.disabled = true
          promptInput.disabled = true
          try {
            const blob = await renderCompositePngBlob()
            const upRes = await uploadSvc.uploadImage(sessionId, blob, 'image/png', `annotated-${Date.now()}.png`)
            if (!upRes || upRes.ok === false || !upRes.value || !upRes.value.receiptId) {
              throw new Error((upRes && upRes.error && upRes.error.message) || '上传标注图片失败')
            }
            const textLines = []
            if (pins.length > 0) {
              textLines.push('图中编号位置对应的修改意见：')
              pins.forEach((p, idx) => {
                textLines.push(`${idx + 1}. ${p.text || '（请检查此标注位置）'}`)
              })
            }
            if (extraNote) {
              textLines.push(extraNote)
            } else if (pins.length === 0 && hasVisibleShapes) {
              textLines.push('请根据图片中红框/标注所示的位置进行修改。')
            }
            const finalText = textLines.join('\n')
            const curItem = items[curIdx]
            await sessionsSvc.using(
              sessionId,
              { source: 'controllerOperation' },
              async (ref) => {
                await ref.ready
                const sessionFace = ref.binding && ref.binding.session
                if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                  throw new Error('会话接口尚未就绪')
                }
                const sendRes = await withBypassAnnotationMerge(() => sessionFace.prompt([
                  { type: 'file', receiptId: upRes.value.receiptId },
                  { type: 'text', text: finalText },
                ], 'queue'))
                if (sendRes && sendRes.ok === false) {
                  throw new Error(sendRes.error ? `${sendRes.error.code}: ${sendRes.error.message}` : '发送标注图片被拒绝')
                }
              },
            )
            if (isComposerDraft && curItem && typeof curItem.removeDraft === 'function') {
              curItem.removeDraft()
            }
            closeViewer()
            showNoticeToast('已发送标注图片与修改意见', { durationMs: 2600 })
          } catch (err) {
            sending = false
            promptInput.disabled = false
            updateBadge()
            console.error(`[${PLUGIN_ID}] send annotated image failed:`, err)
            showNoticeToast(`发送失败：${String((err && err.message) || err)}`, { error: true, durationMs: 4500 })
          }
        }

        if (applyDraftBtn) {
          applyDraftBtn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            applyAnnotatedToComposerDraft()
          })
        }

        promptInput.addEventListener('input', updateBadge)
        promptInput.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' && !ev.isComposing) {
            ev.preventDefault()
            ev.stopPropagation()
            if (isComposerDraft) {
              const hasEdits = shapes.some((s) => s && s.type !== 'erase') || pins.length > 0
              if (hasEdits) applyAnnotatedToComposerDraft()
              else submitAnnotatedImage()
            } else {
              submitAnnotatedImage()
            }
          }
        })
        sendBtn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          submitAnnotatedImage()
        })

        const onKeyDown = (ev) => {
          const active = document.activeElement
          const typing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            if (pinPopEl || textEditorEl) closeFloatingEditors()
            else if (subpopKind) { subpopKind = null; renderPill() }
            else if (selectedShapeIdx >= 0) { selectedShapeIdx = -1; redrawCanvas() }
            else closeViewer()
            return
          }
          if (typing) return
          if ((ev.key === 'Delete' || ev.key === 'Backspace') && uiMode === 'annotate' && selectedShapeIdx >= 0 && selectedShapeIdx < shapes.length) {
            ev.preventDefault()
            ev.stopPropagation()
            pushUndoSnapshot()
            shapes.splice(selectedShapeIdx, 1)
            selectedShapeIdx = -1
            redrawCanvas()
            renderPill()
            updateBadge()
            return
          }
          if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') && items.length > 1) {
            ev.preventDefault()
            ev.stopPropagation()
            loadImageIndex(curIdx - 1)
          } else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowDown') && items.length > 1) {
            ev.preventDefault()
            ev.stopPropagation()
            loadImageIndex(curIdx + 1)
          } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && uiMode === 'annotate') {
            ev.preventDefault()
            ev.stopPropagation()
            if (ev.shiftKey && redoStack.length > 0) {
              undoStack.push(JSON.parse(JSON.stringify(shapes)))
              shapes = redoStack.pop()
              selectedShapeIdx = -1
              redrawCanvas(); renderPill(); updateBadge()
            } else if (!ev.shiftKey && undoStack.length > 0) {
              redoStack.push(JSON.parse(JSON.stringify(shapes)))
              shapes = undoStack.pop()
              selectedShapeIdx = -1
              redrawCanvas(); renderPill(); updateBadge()
            }
          }
        }

        const onResize = () => { scheduleRedrawCanvas(); updateCursor() }

        const closeViewer = () => {
          if (redrawRafId) { cancelAnimationFrame(redrawRafId); redrawRafId = 0 }
          closeFloatingEditors()
          window.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onResize)
          previewInkCanvas.width = 0
          previewInkCanvas.height = 0
          overlay.remove()
          if (activeClose === closeViewer) activeClose = null
        }

        closeBtn.addEventListener('click', closeViewer)
        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onResize)
        activeClose = closeViewer
        loadImageIndex(curIdx)
      }

      const onCaptureClick = (ev) => {
        if (disposed || !configStore.get().features.imageViewerEnhance) return
        if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target || target.closest('.dsh-cl-iv-overlay')) return

        // 1) Composer pasted/attached draft image thumbnails
        const composerCard = target.closest('[data-composer-card]')
        if (composerCard) {
          if (target.closest('button[class*="remove"], [aria-label*="移除"], [aria-label*="删除"], [aria-label*="Remove" i], [aria-label*="重试"], [aria-label*="Retry" i]')) {
            return
          }
          const railItem = target.closest('[class*="imageItem"]')
          const draftImg = railItem ? railItem.querySelector('img[src]') : null
          if (!draftImg) return
          const draftSrc = draftImg.getAttribute('src') || ''
          if (!draftSrc) return
          const { sessionId, items } = collectComposerDraftImages(composerCard)
          if (items.length === 0) return
          ev.preventDefault()
          ev.stopPropagation()
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation()
          openViewer(draftSrc, sessionId, items, { isComposerDraft: true })
          return
        }

        // 2) Conversation flow images (AI single/grid images + user sent attachment images)
        const imgBtn = target.closest('button[class*="imageButton"]')
        const directImg = target.closest('[data-message-attachments] img[src], [data-chat-flow-kind="user"] img[src], [data-chat-flow-kind="steering"] img[src]')
        const attachBtn = !directImg && target.closest('[data-message-attachments] button')
        const clickedImg = imgBtn
          ? imgBtn.querySelector('img[src]')
          : (directImg || (attachBtn ? attachBtn.querySelector('img[src]') : null))
        if (!clickedImg) return
        const maxDim = Math.max(clickedImg.naturalWidth || 0, clickedImg.naturalHeight || 0, clickedImg.clientWidth || 0, clickedImg.clientHeight || 0)
        if (maxDim > 0 && maxDim < 40) return
        if (!target.closest('[data-slot="conversation.chat.flow"]')) return
        const src = clickedImg ? (clickedImg.getAttribute('src') || '') : ''
        if (!src) return

        const { sessionId, items } = collectSessionImages()
        if (items.length === 0) return
        ev.preventDefault()
        ev.stopPropagation()
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation()
        openViewer(src, sessionId, items, { isComposerDraft: false })
      }

      document.addEventListener('click', onCaptureClick, true)
      return () => {
        disposed = true
        document.removeEventListener('click', onCaptureClick, true)
        if (activeClose) activeClose()
      }
    }

    // ── Long paste (> 3000 chars) -> .txt attachment + click-to-preview/edit ─
    const LONG_PASTE_THRESHOLD = 3000

    function installLongPasteToFileFeature(configStore) {
      let disposed = false
      let bypassNextPaste = false
      const pastedTxtCache = new Map() // fileName -> text content (in-memory for current session window)

      const makeTxtFileName = () => {
        const d = new Date()
        const pad = (n) => String(n).padStart(2, '0')
        return `pasted-text-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.txt`
      }

      const addFileToComposerCard = (card, file) => {
        if (!card || !file) return false
        // 1) Try native React onAddFiles handler via Fiber walk on composer card / rail
        try {
          const probeEls = [
            card.querySelector('[class*="rail"]'),
            card.querySelector('[data-composer-input]'),
            card,
          ].filter(Boolean)
          for (const el of probeEls) {
            const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
            if (!fk) continue
            let n = el[fk]
            for (let d = 0; n && d < 35; d++) {
              const p = n.memoizedProps
              if (p && typeof p === 'object' && typeof p.onAddFiles === 'function') {
                p.onAddFiles([file])
                return true
              }
              n = n.return
            }
          }
        } catch {}
        // 2) Fallback: native hidden <input type="file"> inside composer card
        try {
          const fileInput = card.querySelector('input[type="file"]')
          if (fileInput && typeof DataTransfer === 'function') {
            const dt = new DataTransfer()
            dt.items.add(file)
            fileInput.files = dt.files
            fileInput.dispatchEvent(new Event('change', { bubbles: true }))
            return true
          }
        } catch {}
        // 3) Fallback: synthetic ClipboardEvent paste with File onto composer input
        try {
          const ed = card.querySelector('[data-composer-input]')
          if (ed && typeof DataTransfer === 'function' && typeof ClipboardEvent === 'function') {
            const dt = new DataTransfer()
            dt.items.add(file)
            bypassNextPaste = true
            try {
              ed.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
            } finally {
              bypassNextPaste = false
            }
            return true
          }
        } catch {}
        return false
      }

      const insertPlainTextIntoComposer = (ed, text) => {
        if (!ed || !text) return
        ed.focus()
        try {
          if (typeof DataTransfer === 'function' && typeof ClipboardEvent === 'function') {
            const dt = new DataTransfer()
            dt.setData('text/plain', text)
            bypassNextPaste = true
            try {
              ed.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
              return
            } finally {
              bypassNextPaste = false
            }
          }
        } catch {}
        try { document.execCommand('insertText', false, text) } catch {}
      }

      const openTxtPreviewModal = ({ fileName, text, editable, onSave }) => {
        const existing = document.querySelector('.dsh-cl-txt-backdrop')
        if (existing) {
          if (typeof existing._clClose === 'function') existing._clClose()
          else existing.remove()
        }

        const backdrop = document.createElement('div')
        backdrop.className = 'dsh-cl-confirm-backdrop dsh-cl-txt-backdrop'
        backdrop.setAttribute('role', 'dialog')
        backdrop.setAttribute('aria-modal', 'true')

        const dialog = document.createElement('div')
        dialog.className = 'dsh-cl-confirm-dialog dsh-cl-txt-dialog'

        const title = document.createElement('h3')
        title.className = 'dsh-cl-confirm-title'
        title.textContent = editable ? `编辑文本附件 · ${fileName}` : `预览文本附件 · ${fileName}`

        const meta = document.createElement('div')
        meta.className = 'dsh-cl-txt-meta'
        const statsEl = document.createElement('span')
        const updateStats = (val) => {
          const lines = val ? val.split('\n').length : 0
          statsEl.textContent = `共 ${val.length.toLocaleString()} 字 · ${lines} 行`
        }
        updateStats(text)

        const copyBtn = document.createElement('button')
        copyBtn.type = 'button'
        copyBtn.className = 'dsh-cl-cfg-btn'
        copyBtn.style.height = '24px'
        copyBtn.textContent = '复制全文'
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(ta.value).then(() => {
            showNoticeToast('已复制全文到剪贴板', { durationMs: 1800 })
          }).catch(() => {})
        })
        meta.append(statsEl, copyBtn)

        const ta = document.createElement('textarea')
        ta.className = 'dsh-cl-txt-area'
        ta.value = text
        ta.readOnly = !editable
        if (editable) {
          ta.addEventListener('input', () => updateStats(ta.value))
        }

        const actions = document.createElement('div')
        actions.className = 'dsh-cl-confirm-actions'

        const closeBtn = document.createElement('button')
        closeBtn.type = 'button'
        closeBtn.className = 'dsh-cl-confirm-btn'
        closeBtn.textContent = editable ? '取消' : '关闭'

        const close = () => {
          window.removeEventListener('keydown', onKey, true)
          backdrop.remove()
        }
        backdrop._clClose = close
        const onKey = (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            close()
          }
        }
        closeBtn.addEventListener('click', close)
        backdrop.addEventListener('mousedown', (ev) => { if (ev.target === backdrop) close() })
        window.addEventListener('keydown', onKey, true)

        actions.append(closeBtn)
        if (editable && typeof onSave === 'function') {
          const saveBtn = document.createElement('button')
          saveBtn.type = 'button'
          saveBtn.className = 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
          saveBtn.textContent = '保存修改'
          saveBtn.addEventListener('click', () => {
            onSave(ta.value)
            close()
          })
          actions.append(saveBtn)
        }

        dialog.append(title, meta, ta, actions)
        backdrop.append(dialog)
        document.body.append(backdrop)
        if (editable) ta.focus()
      }

      const onCapturePaste = (ev) => {
        if (disposed || bypassNextPaste || !configStore.get().features.longPasteToFile) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target) return
        const ed = target.closest('[data-composer-input]')
        const card = ed ? ed.closest('[data-composer-card]') : null
        if (!ed || !card) return
        const dt = ev.clipboardData
        if (!dt) return
        // Ignore pastes that already carry files/images
        if (dt.files && dt.files.length > 0) return
        const text = dt.getData('text/plain') || ''
        if (text.length <= LONG_PASTE_THRESHOLD) return

        ev.preventDefault()
        ev.stopPropagation()
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation()

        const lineCount = text.split('\n').length
        showConfirmDialog({
          title: `检测到超长文本（${text.length.toLocaleString()} 字 · ${lineCount} 行）`,
          desc: '转为 .txt 文本附件可防止提问气泡霸屏，模型照常完整读取全文，且随时可点击卡片预览或修改。',
          confirmLabel: '转为 .txt 附件（推荐）',
          cancelLabel: '仍按纯文本粘贴',
          danger: false,
          primary: true,
        }).then((asFile) => {
          if (disposed) return
          if (!asFile) {
            insertPlainTextIntoComposer(ed, text)
            return
          }
          const fileName = makeTxtFileName()
          const file = new File([text], fileName, { type: 'text/plain;charset=utf-8' })
          const ok = addFileToComposerCard(card, file)
          if (ok) {
            const sidKey = getActiveFlowSessionId() || 'global'
            pastedTxtCache.set(`${sidKey}::${fileName}`, text)
            showNoticeToast(`已转为文本附件 ${fileName}（点击卡片可预览/编辑）`, { durationMs: 2600 })
          } else {
            insertPlainTextIntoComposer(ed, text)
            showNoticeToast('未能自动挂载附件，已改为纯文本粘贴', { durationMs: 2400 })
          }
        })
      }

      const readFileCardInfo = (cardEl) => {
        if (!cardEl) return null
        let name = cardEl.getAttribute('title') || ''
        let fileObj = null
        let onRemove = null
        let attachmentId = ''
        try {
          const fk = Object.keys(cardEl).find((k) => k.startsWith('__reactFiber$'))
          if (fk) {
            let n = cardEl[fk]
            for (let d = 0; n && d < 28; d++) {
              const p = n.memoizedProps
              if (p && typeof p === 'object') {
                if (!name && typeof p.name === 'string') name = p.name
                if (!fileObj && p.attachment && p.attachment.file instanceof File) {
                  fileObj = p.attachment.file
                  if (!name && fileObj.name) name = fileObj.name
                  if (!attachmentId && typeof p.attachment.id === 'string') attachmentId = p.attachment.id
                }
                if (!onRemove && typeof p.onRemove === 'function') onRemove = p.onRemove
                if (!onRemove && typeof p.onRemoveAttachment === 'function') onRemove = p.onRemoveAttachment
              }
              if (name && fileObj && onRemove) break
              n = n.return
            }
          }
        } catch {}
        if (!name) {
          const fnEl = cardEl.querySelector('[class*="fileName"]')
          if (fnEl) name = (fnEl.textContent || '').trim()
        }
        return name ? { name, fileObj, onRemove, attachmentId } : null
      }

      const onCaptureClick = (ev) => {
        if (disposed || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
        const target = ev.target instanceof Element ? ev.target : null
        if (!target) return
        // Never intercept remove / retry buttons on FileCard
        if (target.closest('button[class*="remove"], [aria-label*="移除"], [aria-label*="删除"], [aria-label*="Remove" i], [aria-label*="重试"], [aria-label*="Retry" i]')) {
          return
        }
        const fileCard = target.closest('[data-composer-card] [class*="fileCard"], [data-message-attachments] [class*="fileCard"]')
        if (!fileCard) return
        const info = readFileCardInfo(fileCard)
        if (!info || !/\.txt$/i.test(info.name)) return

        const inComposer = Boolean(fileCard.closest('[data-composer-card]'))
        const sidKey = getActiveFlowSessionId() || 'global'
        const cacheKey = `${sidKey}::${info.name}`
        const cached = pastedTxtCache.get(cacheKey)
        if (!inComposer && cached === undefined) {
          // Sent .txt from an earlier session before reload: no in-memory text cached
          if (/^pasted-text-/i.test(info.name)) {
            showNoticeToast('该长文本附件来自此前会话，请展开侧栏文件或会话附件查看原文件', { durationMs: 2600 })
          }
          return
        }

        ev.preventDefault()
        ev.stopPropagation()

        const openWithText = (txt) => {
          const composerCard = fileCard.closest('[data-composer-card]')
          openTxtPreviewModal({
            fileName: info.name,
            text: txt,
            editable: inComposer,
            onSave: inComposer ? (nextText) => {
              const updatedFile = new File([nextText], info.name, { type: 'text/plain;charset=utf-8' })
              try {
                if (info.onRemove && info.attachmentId) info.onRemove(info.attachmentId)
                else {
                  const rmBtn = fileCard.querySelector('button[class*="remove"], button[aria-label*="移除"], button[aria-label*="删除"], button[aria-label*="Remove" i]')
                  if (rmBtn) rmBtn.click()
                }
              } catch {}
              if (addFileToComposerCard(composerCard, updatedFile)) {
                pastedTxtCache.set(cacheKey, nextText)
                showNoticeToast(`已更新 ${info.name}`, { durationMs: 1800 })
              }
            } : null,
          })
        }

        if (cached !== undefined) {
          openWithText(cached)
        } else if (info.fileObj) {
          info.fileObj.text().then((txt) => {
            if (!disposed) {
              pastedTxtCache.set(cacheKey, txt)
              openWithText(txt)
            }
          }).catch(() => {})
        }
      }

      document.addEventListener('paste', onCapturePaste, true)
      document.addEventListener('click', onCaptureClick, true)

      return () => {
        disposed = true
        document.removeEventListener('paste', onCapturePaste, true)
        document.removeEventListener('click', onCaptureClick, true)
        pastedTxtCache.clear()
        const modal = document.querySelector('.dsh-cl-txt-backdrop')
        if (modal) {
          if (typeof modal._clClose === 'function') modal._clClose()
          else modal.remove()
        }
      }
    }

    // ── Shared collapse expansion helper (used by F1, F6, and F10 search) ───
    const bubbleExpandedByKey = new Map()
    const codeCollapsedBySig = new Map()

    function expandCollapsedAncestors(node) {
      let el = node instanceof Element ? node : node?.parentElement
      let expandedAny = false
      while (el) {
        if (el.matches && el.matches('[data-message-bubble][data-cl-bubble-collapsed="1"]')) {
          el.setAttribute('data-cl-bubble-collapsed', '0')
          const rk = el.dataset.clBubbleKey
          if (rk) bubbleExpandedByKey.set(rk, true)
          const btn = el.querySelector(':scope > .dsh-cl-bubble-toggle-bar > .dsh-cl-bubble-toggle-btn')
          if (btn) btn.innerHTML = `收起 ${CHEVRON_UP_SVG}`
          expandedAny = true
        }
        if (el.matches && el.matches('.md-code-block[data-cl-code-collapsed="1"]')) {
          el.setAttribute('data-cl-code-collapsed', '0')
          const cs = el.dataset.clCodeKey
          if (cs) codeCollapsedBySig.set(cs, false)
          const foldBtn = el.querySelector('.dsh-cl-code-fold-btn')
          if (foldBtn) {
            foldBtn.textContent = '折叠'
            foldBtn.classList.remove('is-active')
          }
          expandedAny = true
        }
        el = el.parentElement
      }
      return expandedAny
    }

    // ── F10: In-conversation Ctrl+F search (zero DOM mutation via CSS.highlights) ─
    function installInChatSearchFeature(configStore) {
      let barEl = null
      let inputEl = null
      let countEl = null
      let prevBtn = null
      let nextBtn = null
      let caseBtn = null
      let matchCase = false
      let matches = []
      let activeIndex = -1
      let disposed = false

      const clearHighlights = () => {
        try {
          if (typeof CSS !== 'undefined' && CSS.highlights) {
            CSS.highlights.delete('dsh-cl-find-all')
            CSS.highlights.delete('dsh-cl-find-current')
          }
        } catch {}
      }

      const isInsideCodePreviewEditor = (el) => {
        if (!(el instanceof Element)) return false
        return Boolean(el.closest(
          '.monaco-editor, .cm-editor, [data-document-preview], [class*="documentPreview"], [class*="filePreview"], [class*="codePreview"], [data-slot*="documentpreview"]',
        ))
      }

      const isVisibleSearchableTextNode = (textNode) => {
        const parent = textNode.parentElement
        if (!parent) return false
        if (parent.closest('[data-chatgpt-look-deleted="1"], .dsh-cl-md-raw, .dsh-cl-sent-anno-row, .dsh-cl-bubble-toggle-bar, .dsh-cl-code-tools, .dsh-cl-code-expand-bar, .dsh-cl-find-bar, .dsh-cl-del-btn, .dsh-cl-edit-btn, [data-clock="start"], [data-clock="end"], script, style')) {
          return false
        }
        return true
      }

      const updateHighlightDisplay = ({ scroll = false } = {}) => {
        clearHighlights()
        const query = inputEl ? inputEl.value : ''
        if (!query) {
          if (countEl) {
            countEl.textContent = ''
            countEl.classList.remove('is-empty')
          }
          if (prevBtn) prevBtn.disabled = true
          if (nextBtn) nextBtn.disabled = true
          return
        }

        if (matches.length === 0) {
          if (countEl) {
            countEl.textContent = '0 / 0'
            countEl.classList.add('is-empty')
          }
          if (prevBtn) prevBtn.disabled = true
          if (nextBtn) nextBtn.disabled = true
          return
        }

        if (activeIndex < 0 || activeIndex >= matches.length) activeIndex = 0
        if (countEl) {
          countEl.textContent = `${activeIndex + 1} / ${matches.length}`
          countEl.classList.remove('is-empty')
        }
        if (prevBtn) prevBtn.disabled = false
        if (nextBtn) nextBtn.disabled = false

        const curRange = matches[activeIndex]
        if (scroll && curRange) {
          expandCollapsedAncestors(curRange.startContainer)
          const targetEl = curRange.startContainer.parentElement
          if (targetEl && typeof targetEl.scrollIntoView === 'function') {
            try {
              const rect = curRange.getBoundingClientRect()
              if (rect.width === 0 && rect.height === 0) {
                targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' })
              } else {
                const vh = window.innerHeight || 800
                if (rect.top < 80 || rect.bottom > vh - 120) {
                  targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' })
                }
              }
            } catch {}
          }
        }

        try {
          if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
            CSS.highlights.set('dsh-cl-find-all', new Highlight(...matches))
            if (curRange) CSS.highlights.set('dsh-cl-find-current', new Highlight(curRange))
          } else if (scroll && curRange) {
            const sel = window.getSelection()
            if (sel) {
              sel.removeAllRanges()
              sel.addRange(curRange)
            }
          }
        } catch {}
      }

      const runSearch = ({ scroll = true, preserveIndex = false } = {}) => {
        const prevRange = preserveIndex && activeIndex >= 0 ? matches[activeIndex] : null
        matches = []
        const rawQuery = inputEl ? inputEl.value : ''
        if (!rawQuery) {
          activeIndex = -1
          updateHighlightDisplay({ scroll: false })
          return
        }

        const needle = matchCase ? rawQuery : rawQuery.toLowerCase()
        const flows = document.querySelectorAll('[data-slot="conversation.chat.flow"]')
        for (const flow of flows) {
          const walker = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT)
          let node
          while ((node = walker.nextNode())) {
            const val = node.nodeValue
            if (!val || val.length < needle.length) continue
            if (!isVisibleSearchableTextNode(node)) continue
            const hay = matchCase ? val : val.toLowerCase()
            let pos = 0
            while ((pos = hay.indexOf(needle, pos)) !== -1) {
              const r = document.createRange()
              r.setStart(node, pos)
              r.setEnd(node, pos + needle.length)
              matches.push(r)
              pos += needle.length
              if (matches.length >= 1500) break
            }
            if (matches.length >= 1500) break
          }
          if (matches.length >= 1500) break
        }

        if (matches.length === 0) {
          activeIndex = -1
        } else if (prevRange) {
          const foundIdx = matches.findIndex((r) => r.startContainer === prevRange.startContainer && r.startOffset === prevRange.startOffset)
          activeIndex = foundIdx >= 0 ? foundIdx : 0
        } else {
          activeIndex = 0
        }
        updateHighlightDisplay({ scroll })
      }

      const stepMatch = (delta) => {
        if (matches.length === 0) {
          runSearch({ scroll: true })
          return
        }
        activeIndex = (activeIndex + delta + matches.length) % matches.length
        updateHighlightDisplay({ scroll: true })
      }

      const closeBar = () => {
        clearHighlights()
        matches = []
        activeIndex = -1
        if (barEl) {
          barEl.remove()
          barEl = null
          inputEl = null
          countEl = null
          prevBtn = null
          nextBtn = null
          caseBtn = null
        }
      }

      const openBar = () => {
        if (!barEl) {
          barEl = document.createElement('div')
          barEl.className = 'dsh-cl-find-bar'
          barEl.setAttribute('role', 'search')

          inputEl = document.createElement('input')
          inputEl.type = 'text'
          inputEl.className = 'dsh-cl-find-input'
          inputEl.placeholder = '在当前对话中查找…'
          inputEl.spellcheck = false

          countEl = document.createElement('span')
          countEl.className = 'dsh-cl-find-count'

          const sep = document.createElement('span')
          sep.className = 'dsh-cl-find-sep'

          caseBtn = document.createElement('button')
          caseBtn.type = 'button'
          caseBtn.className = `dsh-cl-find-btn${matchCase ? ' is-active' : ''}`
          caseBtn.textContent = 'Aa'
          caseBtn.title = '区分大小写'
          caseBtn.addEventListener('click', () => {
            matchCase = !matchCase
            caseBtn.classList.toggle('is-active', matchCase)
            runSearch({ scroll: true })
            inputEl.focus()
          })

          prevBtn = document.createElement('button')
          prevBtn.type = 'button'
          prevBtn.className = 'dsh-cl-find-btn'
          prevBtn.innerHTML = CHEVRON_UP_SVG
          prevBtn.title = '上一个（Shift+Enter）'
          prevBtn.disabled = true
          prevBtn.addEventListener('click', () => stepMatch(-1))

          nextBtn = document.createElement('button')
          nextBtn.type = 'button'
          nextBtn.className = 'dsh-cl-find-btn'
          nextBtn.innerHTML = CHEVRON_DOWN_SVG
          nextBtn.title = '下一个（Enter）'
          nextBtn.disabled = true
          nextBtn.addEventListener('click', () => stepMatch(1))

          const closeBtn = document.createElement('button')
          closeBtn.type = 'button'
          closeBtn.className = 'dsh-cl-find-btn'
          closeBtn.textContent = '✕'
          closeBtn.title = '关闭（Esc）'
          closeBtn.addEventListener('click', closeBar)

          let searchDebounceTimer = 0
          let isComposingSearch = false
          const scheduleSearch = () => {
            if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
            searchDebounceTimer = setTimeout(() => {
              searchDebounceTimer = 0
              if (!disposed && barEl) runSearch({ scroll: true })
            }, 100)
          }
          inputEl.addEventListener('compositionstart', () => { isComposingSearch = true })
          inputEl.addEventListener('compositionend', () => {
            isComposingSearch = false
            scheduleSearch()
          })
          inputEl.addEventListener('input', () => {
            if (isComposingSearch) return
            scheduleSearch()
          })
          inputEl.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
              ev.preventDefault()
              ev.stopPropagation()
              closeBar()
            } else if (ev.key === 'Enter' && !ev.isComposing) {
              ev.preventDefault()
              ev.stopPropagation()
              if (searchDebounceTimer) {
                clearTimeout(searchDebounceTimer)
                searchDebounceTimer = 0
                runSearch({ scroll: true })
              } else {
                stepMatch(ev.shiftKey ? -1 : 1)
              }
            }
          })

          barEl.append(inputEl, countEl, sep, caseBtn, prevBtn, nextBtn, closeBtn)
          document.body.appendChild(barEl)
        }

        // Prefill with current user text selection if short & single-line
        try {
          const selText = String(window.getSelection() || '').trim()
          if (selText && selText.length <= 60 && !selText.includes('\n') && document.activeElement !== inputEl) {
            inputEl.value = selText
          }
        } catch {}

        inputEl.focus()
        inputEl.select()
        if (inputEl.value) runSearch({ scroll: true })
      }

      const onKeyDown = (ev) => {
        if (disposed || !configStore.get().features.inChatSearch) return
        if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && (ev.key === 'f' || ev.key === 'F')) {
          if (isInsideCodePreviewEditor(document.activeElement)) return
          if (!document.querySelector('[data-slot="conversation.chat.flow"]')) return
          ev.preventDefault()
          ev.stopPropagation()
          openBar()
        } else if (ev.key === 'Escape' && barEl) {
          ev.preventDefault()
          ev.stopPropagation()
          closeBar()
        }
      }

      const unsubCfg = configStore.subscribe((cfg) => {
        if (!cfg.features.inChatSearch) closeBar()
      })
      window.addEventListener('keydown', onKeyDown, true)

      return () => {
        disposed = true
        unsubCfg()
        window.removeEventListener('keydown', onKeyDown, true)
        closeBar()
      }
    }

    // ── Official Message Action Slot Components (zero DOM scanning!) ────────
    function createUserMessageActionsComponent(configStore, actionsBridgeRef) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect } = React

      return function ChatGptLookUserActions(ownerProps) {
        const [flags, setFlags] = useState(() => {
          const f = configStore.getSnapshot().features
          return { edit: Boolean(f.editPrompt), del: Boolean(f.deleteMessage) }
        })
        useEffect(() => configStore.subscribe((next) => {
          const edit = Boolean(next.features.editPrompt)
          const del = Boolean(next.features.deleteMessage)
          setFlags((prev) => (prev.edit === edit && prev.del === del ? prev : { edit, del }))
        }), [])
        const showEdit = flags.edit
        const showDel = flags.del
        if (!showEdit && !showDel) return null
        const msgId = ownerProps && typeof ownerProps.messageId === 'string' ? ownerProps.messageId : undefined

        return h(React.Fragment, null,
          showEdit ? h('button', {
            type: 'button',
            className: 'dsh-cl-edit-btn',
            title: '编辑并重新发送',
            'aria-label': '编辑并重新发送',
            dangerouslySetInnerHTML: { __html: PENCIL_SVG },
            onClick: (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              const row = ev.currentTarget.closest('[data-chat-flow-kind]')
              if (row && actionsBridgeRef.current?.editRow) {
                actionsBridgeRef.current.editRow(row, msgId)
              }
            },
          }) : null,
          showDel ? h('button', {
            type: 'button',
            className: 'dsh-cl-del-btn',
            title: '删除这条提问',
            'aria-label': '删除这条提问',
            dangerouslySetInnerHTML: { __html: TRASH_SVG },
            onClick: (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              const row = ev.currentTarget.closest('[data-chat-flow-kind]')
              if (row && actionsBridgeRef.current?.deleteRow) {
                actionsBridgeRef.current.deleteRow('user', row, msgId)
              }
            },
          }) : null,
        )
      }
    }

    function createAssistantMessageActionsComponent(configStore, actionsBridgeRef) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect } = React

      return function ChatGptLookAssistantActions(ownerProps) {
        const [showDel, setShowDel] = useState(() => Boolean(configStore.getSnapshot().features.deleteMessage))
        useEffect(() => configStore.subscribe((next) => {
          const del = Boolean(next.features.deleteMessage)
          setShowDel((prev) => (prev === del ? prev : del))
        }), [])
        if (!showDel) return null
        const msgId = ownerProps && typeof ownerProps.messageId === 'string' ? ownerProps.messageId : undefined

        return h('button', {
          type: 'button',
          className: 'dsh-cl-del-btn',
          title: '删除这条回答',
          'aria-label': '删除这条回答',
          dangerouslySetInnerHTML: { __html: TRASH_SVG },
          onClick: (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            const row = ev.currentTarget.closest('[data-chat-flow-kind]')
            if (row && actionsBridgeRef.current?.deleteRow) {
              actionsBridgeRef.current.deleteRow('assistant', row, msgId)
            }
          },
        })
      }
    }

    // ── Table copy / CSV / fullscreen helpers (zero background overhead) ────
    const TBL_COPY_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
    const TBL_CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
    const TBL_DOWNLOAD_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
    const TBL_EXPAND_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'

    function extractTableMatrix(tableEl) {
      const rows = []
      if (!tableEl) return rows
      for (const tr of tableEl.querySelectorAll('tr')) {
        const cells = []
        for (const cell of tr.children) {
          if (cell.tagName === 'TH' || cell.tagName === 'TD') {
            cells.push((cell.innerText || cell.textContent || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim())
          }
        }
        if (cells.length > 0) rows.push(cells)
      }
      return rows
    }

    function tableMatrixToTsv(rows) {
      return rows.map((r) => r.map((c) => c.replace(/\t/g, ' ')).join('\t')).join('\n')
    }

    function tableMatrixToMarkdown(rows) {
      if (rows.length === 0) return ''
      const esc = (s) => s.replace(/\|/g, '\\|')
      const head = `| ${rows[0].map(esc).join(' | ')} |`
      const sep = `| ${rows[0].map(() => '---').join(' | ')} |`
      const body = rows.slice(1).map((r) => `| ${r.map(esc).join(' | ')} |`)
      return [head, sep, ...body].join('\n')
    }

    function tableMatrixToCsv(rows) {
      const esc = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
      return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')
    }

    function copyTableToClipboard(tableEl, asMarkdown, copyBtn) {
      const matrix = extractTableMatrix(tableEl)
      if (matrix.length === 0) return
      const payload = asMarkdown ? tableMatrixToMarkdown(matrix) : tableMatrixToTsv(matrix)
      navigator.clipboard?.writeText(payload).then(() => {
        if (copyBtn) {
          copyBtn.classList.add('is-done')
          copyBtn.innerHTML = TBL_CHECK_SVG
          setTimeout(() => { copyBtn.classList.remove('is-done'); copyBtn.innerHTML = TBL_COPY_SVG }, 1600)
        }
        showNoticeToast(asMarkdown ? '已复制 Markdown 表格' : '已复制表格（可直接粘贴到 Excel / Word）', { durationMs: 2000 })
      }).catch(() => {})
    }

    function downloadTableCsv(tableEl) {
      const matrix = extractTableMatrix(tableEl)
      if (matrix.length === 0) return
      const csv = tableMatrixToCsv(matrix)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `table-${Date.now()}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    function openFullscreenTableModal(tableEl) {
      if (!tableEl) return
      const existing = document.querySelector('.dsh-cl-tbl-modal')
      if (existing) {
        if (typeof existing._clClose === 'function') existing._clClose()
        else existing.remove()
      }

      const overlay = document.createElement('div')
      overlay.className = 'dsh-cl-tbl-modal'
      overlay.setAttribute('role', 'dialog')
      overlay.setAttribute('aria-modal', 'true')

      const card = document.createElement('div')
      card.className = 'dsh-cl-tbl-modal-card'

      const head = document.createElement('div')
      head.className = 'dsh-cl-tbl-modal-head'
      const title = document.createElement('span')
      title.className = 'dsh-cl-tbl-title'
      title.textContent = '表格全屏视图'

      const actions = document.createElement('div')
      actions.className = 'dsh-cl-tbl-actions'

      const copyBtn = document.createElement('button')
      copyBtn.type = 'button'
      copyBtn.className = 'dsh-cl-tbl-btn'
      copyBtn.title = '复制表格（Shift+点击复制 Markdown）'
      copyBtn.innerHTML = TBL_COPY_SVG
      copyBtn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        copyTableToClipboard(tableEl, ev.shiftKey, copyBtn)
      })

      const dlBtn = document.createElement('button')
      dlBtn.type = 'button'
      dlBtn.className = 'dsh-cl-tbl-btn'
      dlBtn.title = '下载为 CSV 表格文件'
      dlBtn.innerHTML = TBL_DOWNLOAD_SVG
      dlBtn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        downloadTableCsv(tableEl)
      })

      const closeBtn = document.createElement('button')
      closeBtn.type = 'button'
      closeBtn.className = 'dsh-cl-tbl-btn'
      closeBtn.title = '关闭（Esc）'
      closeBtn.textContent = '✕'

      const body = document.createElement('div')
      body.className = 'dsh-cl-tbl-modal-body'
      body.appendChild(tableEl.cloneNode(true))

      const close = () => {
        window.removeEventListener('keydown', onKey, true)
        overlay.remove()
      }
      overlay._clClose = close
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault()
          ev.stopPropagation()
          close()
        }
      }
      closeBtn.addEventListener('click', close)
      overlay.addEventListener('mousedown', (ev) => { if (ev.target === overlay) close() })
      window.addEventListener('keydown', onKey, true)

      actions.append(copyBtn, dlBtn, closeBtn)
      head.append(title, actions)
      card.append(head, body)
      overlay.appendChild(card)
      document.body.appendChild(overlay)
    }

    // ── Low-overhead incremental flow reconciler (F1/F6/F17/Tables/Deleted/Anno) ─
    function installMessageDeleteFeature(configStore, servicesRef, actionsBridgeRef) {
      let deletedBySession = loadDeletedCacheLocal()
      let reconcileTimer = 0
      let attachTimer = 0
      let observedFlow = null
      let flowObserver = null
      let disposed = false

      const isUserRowDeleted = (bucket, turn, seq, nodeKey) => {
        if (!bucket || !Array.isArray(bucket.users) || bucket.users.length === 0) return false
        return bucket.users.some((u) => {
          if (u.bulk && typeof turn === 'number' && typeof u.turn === 'number' && u.turn === turn) return true
          if (nodeKey && u.nodeKey && u.nodeKey === nodeKey) return true
          if (typeof seq === 'number' && typeof u.seq === 'number' && u.seq === seq) return true
          if (typeof turn === 'number' && typeof u.turn === 'number' && u.turn === turn && u.seq === undefined && !u.nodeKey) return true
          return false
        })
      }

      const isAssistantRowDeleted = (bucket, turn, seq, messageId) => {
        if (!bucket || !Array.isArray(bucket.assistants) || bucket.assistants.length === 0) return false
        return bucket.assistants.some((a) => {
          if (typeof turn === 'number' && typeof a.turn === 'number' && a.turn === turn) return true
          if (messageId && a.messageId && a.messageId === messageId) return true
          if (typeof seq === 'number' && typeof a.seq === 'number' && a.seq === seq) return true
          return false
        })
      }

      const handleDeleteClick = async (kind, row, slotMessageId) => {
        const confirmed = await showDeleteConfirmDialog(kind)
        if (!confirmed || disposed) return

        const turnAttr = row.getAttribute('data-chat-turn')
        const turn = turnAttr !== null && turnAttr !== '' && Number.isFinite(Number(turnAttr)) ? Number(turnAttr) : undefined
        const nodeKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || undefined
        const fiberInfo = readFiberInfo(row)
        const sessionId = fiberInfo.sessionId
        const seq = fiberInfo.seq
        const messageId = slotMessageId || fiberInfo.messageId
        if (!sessionId) {
          console.warn(`[${PLUGIN_ID}] could not resolve sessionId for delete`)
          return
        }

        const payload = {
          sessionId,
          kind,
          ...(turn !== undefined ? { turn } : {}),
          ...(seq !== undefined ? { seq } : {}),
          ...(nodeKey ? { nodeKey } : {}),
          ...(messageId ? { messageId } : {}),
        }

        const prevBucketSnap = deletedBySession[sessionId]
          ? { users: [...(deletedBySession[sessionId].users || [])], assistants: [...(deletedBySession[sessionId].assistants || [])] }
          : null
        if (!deletedBySession[sessionId]) deletedBySession[sessionId] = { users: [], assistants: [] }
        const bucket = deletedBySession[sessionId]
        if (kind === 'user') bucket.users.push({ turn, seq, nodeKey })
        else bucket.assistants.push({ turn, seq, messageId })
        saveDeletedCacheLocal(deletedBySession)
        reconcileNow()

        const rollback = (errMsg) => {
          if (disposed) return
          if (prevBucketSnap) deletedBySession[sessionId] = prevBucketSnap
          else delete deletedBySession[sessionId]
          saveDeletedCacheLocal(deletedBySession)
          reconcileNow()
          showNoticeToast(`删除消息失败：${errMsg}`, { error: true, durationMs: 3600 })
        }

        try {
          const resp = await fetch('/api-chatgpt-look/delete-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const data = await resp.json().catch(() => null)
          if (!resp.ok || !data || !data.ok) {
            rollback((data && data.error) || `HTTP ${resp.status}`)
            return
          }
          if (data.sessionRecord) {
            deletedBySession[sessionId] = data.sessionRecord
            saveDeletedCacheLocal(deletedBySession)
            reconcileNow()
          }
        } catch (err) {
          console.error(`[${PLUGIN_ID}] delete-message failed:`, err)
          rollback(String((err && err.message) || err))
        }
      }

      const startEditPromptInPlace = (row) => {
        const bubble = row.querySelector('[data-message-bubble]')
        if (!bubble || row.querySelector('.dsh-cl-edit-box')) return
        const origText = readFullPromptTextFromBubble(bubble).trimEnd()
        const parent = bubble.parentElement
        if (!parent) return

        const turnAttr = row.getAttribute('data-chat-turn')
        const turn = turnAttr !== null && turnAttr !== '' && Number.isFinite(Number(turnAttr)) ? Number(turnAttr) : undefined
        const nodeKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || undefined
        const { sessionId, seq } = readFiberInfo(row)
        if (!sessionId) {
          showNoticeToast('无法识别当前会话 ID，请刷新后重试', { error: true })
          return
        }

        const sentAnnoRow = row.querySelector('.dsh-cl-sent-anno-row')
        if (sentAnnoRow) sentAnnoRow.style.display = 'none'
        bubble.dataset.clEditing = '1'
        const prevDisplay = bubble.style.display
        bubble.style.display = 'none'

        const box = document.createElement('div')
        box.className = 'dsh-cl-edit-box'

        const ta = document.createElement('textarea')
        ta.className = 'dsh-cl-edit-textarea'
        ta.value = origText
        const autoResize = () => {
          ta.style.height = 'auto'
          ta.style.height = `${Math.min(420, Math.max(88, ta.scrollHeight + 4))}px`
        }
        ta.addEventListener('input', autoResize)

        const foot = document.createElement('div')
        foot.className = 'dsh-cl-edit-foot'

        const hint = document.createElement('span')
        hint.className = 'dsh-cl-edit-hint'
        hint.textContent = '发送后将隐藏并替换本轮及后续旧回复 · Ctrl+Enter 发送'

        const actions = document.createElement('div')
        actions.className = 'dsh-cl-edit-actions'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-confirm-btn'
        cancelBtn.textContent = '取消'

        const sendBtn = document.createElement('button')
        sendBtn.type = 'button'
        sendBtn.className = 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
        sendBtn.textContent = '保存并发送'

        const finishCancel = () => {
          box.remove()
          bubble.style.display = prevDisplay
          if (sentAnnoRow) sentAnnoRow.style.display = ''
          delete bubble.dataset.clEditing
          scheduleReconcile(40)
        }

        let submitting = false
        let truncated = false
        const doSubmit = async () => {
          if (submitting) return
          const nextText = ta.value.trim()
          if (!nextText) {
            showNoticeToast('提问内容不能为空', { error: true })
            ta.focus()
            return
          }
          const sessionsSvc = servicesRef && servicesRef.current ? servicesRef.current.sessions : null
          if (!sessionsSvc || typeof sessionsSvc.using !== 'function') {
            showNoticeToast('会话服务尚未就绪，请稍后再试', { error: true })
            return
          }
          submitting = true
          sendBtn.disabled = true
          cancelBtn.disabled = true
          sendBtn.textContent = '发送中…'
          try {
            if (!truncated) {
              const resp = await fetch('/api-chatgpt-look/truncate-from-turn', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sessionId,
                  ...(turn !== undefined ? { turn } : {}),
                  ...(seq !== undefined ? { seq } : {}),
                  ...(nodeKey ? { nodeKey } : {}),
                }),
              })
              const data = await resp.json().catch(() => null)
              if (!resp.ok || !data || !data.ok) {
                throw new Error((data && data.error) || `HTTP ${resp.status}`)
              }
              truncated = true
              if (data.sessionRecord) {
                deletedBySession[sessionId] = data.sessionRecord
                saveDeletedCacheLocal(deletedBySession)
              }
            }

            await sessionsSvc.using(
              sessionId,
              { source: 'controllerOperation' },
              async (ref) => {
                await ref.ready
                const sessionFace = ref.binding && ref.binding.session
                if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                  throw new Error('会话接口尚未就绪，未能自动发送')
                }
                const sendRes = await withBypassAnnotationMerge(() => sessionFace.prompt([{ type: 'text', text: nextText }], 'queue'))
                if (sendRes && sendRes.ok === false) {
                  throw new Error(sendRes.error ? `${sendRes.error.code}: ${sendRes.error.message}` : '发送新提问被拒绝')
                }
              },
            )
            box.remove()
            bubble.style.display = prevDisplay
            if (sentAnnoRow) sentAnnoRow.style.display = ''
            delete bubble.dataset.clEditing
            reconcileNow()
          } catch (err) {
            submitting = false
            sendBtn.disabled = false
            cancelBtn.disabled = false
            sendBtn.textContent = truncated ? '重试发送' : '保存并发送'
            console.error(`[${PLUGIN_ID}] edit-resend failed:`, err)
            showNoticeToast(`编辑重发失败：${String((err && err.message) || err)}`, { error: true, durationMs: 4500 })
          }
        }

        cancelBtn.addEventListener('click', finishCancel)
        sendBtn.addEventListener('click', doSubmit)
        ta.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault()
            ev.stopPropagation()
            finishCancel()
          } else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
            ev.preventDefault()
            ev.stopPropagation()
            doSubmit()
          }
        })

        actions.append(cancelBtn, sendBtn)
        foot.append(hint, actions)
        box.append(ta, foot)
        parent.insertBefore(box, bubble)
        autoResize()
        ta.focus()
        ta.setSelectionRange(ta.value.length, ta.value.length)
      }

      if (actionsBridgeRef) {
        actionsBridgeRef.current = {
          deleteRow: handleDeleteClick,
          editRow: startEditPromptInPlace,
          forgetSession: (sid) => {
            if (sid && Object.prototype.hasOwnProperty.call(deletedBySession, sid)) {
              delete deletedBySession[sid]
              saveDeletedCacheLocal(deletedBySession)
            }
          },
        }
      }

      // Only handles sent annotation pill folding (F9 markdown replacement removed for 100% native bubble stability)
      const syncSentUserAnnotations = (row, bubble, enableAnno) => {
        if (!bubble || bubble.dataset.clEditing === '1') return
        const quickSig = `${enableAnno ? '1' : '0'}:${(bubble.textContent || '').length}`
        if (bubble.dataset.clAnnoScanSig === quickSig && (!enableAnno || bubble.dataset.clAnnoChecked === '1')) {
          return
        }

        const existingView = bubble.querySelector(':scope > .dsh-cl-md-view')
        const existingSentRow = row.querySelector('.dsh-cl-sent-anno-row')

        const rawChildren = []
        for (const child of bubble.childNodes) {
          if (child instanceof Element && (child.classList.contains('dsh-cl-md-view') || child.classList.contains('dsh-cl-bubble-toggle-bar'))) {
            continue
          }
          rawChildren.push(child)
        }

        if (!enableAnno) {
          if (existingSentRow) existingSentRow.remove()
          if (existingView) existingView.remove()
          for (const c of rawChildren) if (c instanceof Element) c.classList.remove('dsh-cl-md-raw')
          bubble.removeAttribute('data-cl-bubble-empty-after-anno')
          delete bubble.dataset.clMdSig
          bubble.dataset.clAnnoChecked = '1'
          bubble.dataset.clAnnoScanSig = quickSig
          return
        }

        const rawText = readFullPromptTextFromBubble(bubble)
        bubble.dataset.clRawPromptText = rawText
        const parsedAnno = parseSentAnnotationPrefix(rawText)

        if (parsedAnno && parsedAnno.annotations.length > 0 && bubble.parentElement) {
          const annoSig = `${parsedAnno.annotations.length}:${rawText.length}:${rawText.slice(0, 48)}`
          let sentRow = existingSentRow
          if (!sentRow || sentRow.parentElement !== bubble.parentElement) {
            if (sentRow) sentRow.remove()
            sentRow = document.createElement('div')
            sentRow.className = 'dsh-cl-sent-anno-row'
            bubble.parentElement.insertBefore(sentRow, bubble)
          }
          if (sentRow.dataset.clAnnoSig !== annoSig) {
            sentRow.replaceChildren()
            const pill = document.createElement('button')
            pill.type = 'button'
            pill.className = 'dsh-cl-anno-pill'
            pill.innerHTML = `${ANNO_PILL_ICON_SVG}<span>${parsedAnno.annotations.length} 条批注</span>`
            pill.addEventListener('mouseenter', () => {
              if (sharedAnnoPopupBridge.openSentPillPopover) {
                sharedAnnoPopupBridge.openSentPillPopover(pill, parsedAnno.annotations, row)
              }
            })
            pill.addEventListener('mouseleave', () => {
              if (sharedAnnoPopupBridge.scheduleClosePopover) {
                sharedAnnoPopupBridge.scheduleClosePopover()
              }
            })
            pill.addEventListener('click', (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              if (sharedAnnoPopupBridge.openSentPillPopover) {
                sharedAnnoPopupBridge.openSentPillPopover(pill, parsedAnno.annotations, row)
              }
            })
            sentRow.appendChild(pill)
            sentRow.dataset.clAnnoSig = annoSig
          }

          const bodyText = parsedAnno.restText
          if (!bodyText.trim()) {
            if (existingView) existingView.remove()
            for (const c of rawChildren) if (c instanceof Element) c.classList.remove('dsh-cl-md-raw')
            delete bubble.dataset.clMdSig
            bubble.setAttribute('data-cl-bubble-empty-after-anno', '1')
            bubble.dataset.clAnnoChecked = '1'
            bubble.dataset.clAnnoScanSig = `${enableAnno ? '1' : '0'}:${(bubble.textContent || '').length}`
            return
          }

          bubble.removeAttribute('data-cl-bubble-empty-after-anno')
          const sig = `anno:in:${bodyText.length}:${bodyText.slice(0, 48)}:${bodyText.slice(-32)}`
          if (!existingView || bubble.dataset.clMdSig !== sig) {
            const onlyElementRaw = rawChildren.length > 0 && rawChildren.every((c) => c instanceof Element || (c.nodeType === Node.TEXT_NODE && !(c.nodeValue || '').trim()))
            if (onlyElementRaw) {
              for (const c of rawChildren) {
                if (c instanceof Element) c.classList.add('dsh-cl-md-raw')
              }
              const view = existingView || document.createElement('div')
              view.className = 'dsh-cl-md-view'
              view.setAttribute('data-cl-md-view', '1')
              view.replaceChildren(renderNativeInlineUserRunsToDom(bodyText))
              if (!existingView) {
                const toggleBar = bubble.querySelector(':scope > .dsh-cl-bubble-toggle-bar')
                if (toggleBar) bubble.insertBefore(view, toggleBar)
                else bubble.appendChild(view)
              }
              bubble.dataset.clMdSig = sig
              delete bubble.dataset.clCollapseMeasured
            }
          }
          bubble.dataset.clAnnoChecked = '1'
          bubble.dataset.clAnnoScanSig = `${enableAnno ? '1' : '0'}:${(bubble.textContent || '').length}`
          return
        }

        if (existingSentRow) existingSentRow.remove()
        if (existingView) existingView.remove()
        for (const c of rawChildren) if (c instanceof Element) c.classList.remove('dsh-cl-md-raw')
        bubble.removeAttribute('data-cl-bubble-empty-after-anno')
        delete bubble.dataset.clMdSig
        bubble.dataset.clAnnoChecked = '1'
        bubble.dataset.clAnnoScanSig = quickSig
      }

      // Measure scrollHeight ONCE per settled user bubble (eliminates per-frame layout thrashing)
      const syncUserBubbleCollapse = (row, bubble, enabled, sessionId, nodeKey, turn) => {
        if (!bubble) return
        const existingBar = bubble.querySelector(':scope > .dsh-cl-bubble-toggle-bar')
        if (!enabled || bubble.dataset.clEditing === '1' || bubble.getAttribute('data-cl-bubble-empty-after-anno') === '1') {
          if (existingBar) existingBar.remove()
          bubble.removeAttribute('data-cl-bubble-collapsed')
          delete bubble.dataset.clBubbleKey
          delete bubble.dataset.clCollapseMeasured
          return
        }

        const bubbleKey = `${sessionId || 's'}:${nodeKey || ''}:${turn ?? ''}`
        const measureSig = `${bubbleKey}:${(bubble.textContent || '').length}`
        if (bubble.dataset.clCollapseMeasured === measureSig) return

        bubble.dataset.clBubbleKey = bubbleKey
        const fullHeight = bubble.scrollHeight
        if (fullHeight <= 0) return
        bubble.dataset.clCollapseMeasured = measureSig

        if (fullHeight <= 390) {
          if (existingBar) existingBar.remove()
          bubble.removeAttribute('data-cl-bubble-collapsed')
          return
        }

        const expanded = bubbleExpandedByKey.get(bubbleKey) === true
        const targetAttr = expanded ? '0' : '1'
        if (bubble.getAttribute('data-cl-bubble-collapsed') !== targetAttr) {
          bubble.setAttribute('data-cl-bubble-collapsed', targetAttr)
        }

        let bar = existingBar
        let btn = bar ? bar.querySelector('.dsh-cl-bubble-toggle-btn') : null
        if (!bar) {
          bar = document.createElement('div')
          bar.className = 'dsh-cl-bubble-toggle-bar'
          btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'dsh-cl-bubble-toggle-btn'
          btn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            const curCollapsed = bubble.getAttribute('data-cl-bubble-collapsed') === '1'
            const nextExpanded = curCollapsed
            bubbleExpandedByKey.set(bubbleKey, nextExpanded)
            bubble.setAttribute('data-cl-bubble-collapsed', nextExpanded ? '0' : '1')
            btn.innerHTML = nextExpanded ? `收起 ${CHEVRON_UP_SVG}` : `显示更多 ${CHEVRON_DOWN_SVG}`
            btn.dataset.clState = nextExpanded ? '0' : '1'
          })
          bar.appendChild(btn)
          bubble.appendChild(bar)
        }
        const desiredHtml = expanded ? `收起 ${CHEVRON_UP_SVG}` : `显示更多 ${CHEVRON_DOWN_SVG}`
        if (btn && btn.dataset.clState !== targetAttr) {
          btn.innerHTML = desiredHtml
          btn.dataset.clState = targetAttr
        }
      }

      // Cache per code block by text length so settled blocks skip split('\n') & scrollHeight completely
      const syncCodeBlocks = (flow, enabled, sessionId) => {
        const blocks = flow.querySelectorAll('.md-code-block')
        let idx = 0
        for (const block of blocks) {
          idx += 1
          const existingTools = block.querySelector('.dsh-cl-code-tools')
          const existingExpandBar = block.querySelector('.dsh-cl-code-expand-bar')
          if (!enabled) {
            if (existingTools) existingTools.remove()
            if (existingExpandBar) existingExpandBar.remove()
            block.removeAttribute('data-cl-code-wrap')
            block.removeAttribute('data-cl-code-collapsed')
            delete block.dataset.clCodeKey
            delete block.dataset.clCodeLen
            continue
          }

          const content = block.querySelector('[data-code-block-content]')
          if (!content) continue
          const rawCodeText = content.textContent || ''
          const lenStr = String(rawCodeText.length)
          if (existingTools && block.dataset.clCodeLen === lenStr) continue
          block.dataset.clCodeLen = lenStr

          let lineCount = 1
          for (let k = 0; k < rawCodeText.length; k++) {
            if (rawCodeText.charCodeAt(k) === 10) lineCount += 1
          }
          const isLong = lineCount >= 28 || (lineCount >= 16 && content.scrollHeight > 460)
          const codeKey = `${sessionId || 's'}:code:${idx}:${rawCodeText.length}:${rawCodeText.slice(0, 24)}`
          block.dataset.clCodeKey = codeKey

          const bannerWrap = block.querySelector('[class*="bannerWrap"]')
          const headerRow = bannerWrap ? (bannerWrap.firstElementChild || bannerWrap) : null
          if (headerRow && !existingTools) {
            const tools = document.createElement('div')
            tools.className = 'dsh-cl-code-tools'

            const wrapBtn = document.createElement('button')
            wrapBtn.type = 'button'
            wrapBtn.className = 'dsh-cl-code-tool-btn'
            wrapBtn.textContent = '换行'
            wrapBtn.title = '切换代码自动换行'
            wrapBtn.addEventListener('click', (ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              const next = block.getAttribute('data-cl-code-wrap') !== '1'
              block.setAttribute('data-cl-code-wrap', next ? '1' : '0')
              wrapBtn.classList.toggle('is-active', next)
              wrapBtn.textContent = next ? '已换行' : '换行'
            })
            tools.appendChild(wrapBtn)

            const lastBtn = headerRow.querySelector('button')
            if (lastBtn && lastBtn.parentElement === headerRow) {
              headerRow.insertBefore(tools, lastBtn)
            } else {
              headerRow.appendChild(tools)
            }
          }

          if (isLong) {
            const tools = block.querySelector('.dsh-cl-code-tools')
            if (tools && !tools.querySelector('.dsh-cl-code-fold-btn')) {
              const foldBtn = document.createElement('button')
              foldBtn.type = 'button'
              foldBtn.className = 'dsh-cl-code-tool-btn dsh-cl-code-fold-btn'
              foldBtn.addEventListener('click', (ev) => {
                ev.preventDefault()
                ev.stopPropagation()
                const curKey = block.dataset.clCodeKey || codeKey
                const nextCollapsed = block.getAttribute('data-cl-code-collapsed') !== '1'
                codeCollapsedBySig.set(curKey, nextCollapsed)
                block.setAttribute('data-cl-code-collapsed', nextCollapsed ? '1' : '0')
                foldBtn.textContent = nextCollapsed ? '展开' : '折叠'
                foldBtn.classList.toggle('is-active', nextCollapsed)
              })
              tools.appendChild(foldBtn)
            }
            const shouldCollapse = codeCollapsedBySig.has(codeKey) ? codeCollapsedBySig.get(codeKey) : true
            const targetAttr = shouldCollapse ? '1' : '0'
            if (block.getAttribute('data-cl-code-collapsed') !== targetAttr) {
              block.setAttribute('data-cl-code-collapsed', targetAttr)
            }
            const foldBtn = block.querySelector('.dsh-cl-code-fold-btn')
            if (foldBtn) {
              foldBtn.textContent = shouldCollapse ? '展开' : '折叠'
              foldBtn.classList.toggle('is-active', shouldCollapse)
            }
            if (!existingExpandBar) {
              const expBar = document.createElement('div')
              expBar.className = 'dsh-cl-code-expand-bar'
              const expBtn = document.createElement('button')
              expBtn.type = 'button'
              expBtn.className = 'dsh-cl-code-expand-btn'
              expBtn.innerHTML = `展开全部代码（共 ${lineCount} 行） ${CHEVRON_DOWN_SVG}`
              expBtn.addEventListener('click', (ev) => {
                ev.preventDefault()
                ev.stopPropagation()
                const curKey = block.dataset.clCodeKey || codeKey
                codeCollapsedBySig.set(curKey, false)
                block.setAttribute('data-cl-code-collapsed', '0')
                const fb = block.querySelector('.dsh-cl-code-fold-btn')
                if (fb) {
                  fb.textContent = '折叠'
                  fb.classList.remove('is-active')
                }
              })
              expBar.appendChild(expBtn)
              content.appendChild(expBar)
            } else {
              const expBtn = existingExpandBar.querySelector('.dsh-cl-code-expand-btn')
              if (expBtn) expBtn.innerHTML = `展开全部代码（共 ${lineCount} 行） ${CHEVRON_DOWN_SVG}`
            }
          }
        }
      }

      // Mount lightweight top action bar ONCE per tableScroll (Copy TSV/MD, Download CSV, Fullscreen)
      const syncEnhancedTables = (flow, enabled) => {
        const wrappers = flow.querySelectorAll('[data-chat-flow-kind="assistant-step"] [class*="markdown"] [class*="tableScroll"]')
        for (const wrap of wrappers) {
          const existingHead = wrap.querySelector(':scope > .dsh-cl-tbl-head')
          if (!enabled) {
            if (existingHead) existingHead.remove()
            delete wrap.dataset.clTblInit
            continue
          }
          if (existingHead && wrap.dataset.clTblInit === '1') continue
          const tableEl = wrap.querySelector(':scope > table')
          if (!tableEl) continue

          const head = existingHead || document.createElement('div')
          head.className = 'dsh-cl-tbl-head'
          head.replaceChildren()

          const title = document.createElement('span')
          title.className = 'dsh-cl-tbl-title'
          title.textContent = '表格'

          const actions = document.createElement('div')
          actions.className = 'dsh-cl-tbl-actions'

          const copyBtn = document.createElement('button')
          copyBtn.type = 'button'
          copyBtn.className = 'dsh-cl-tbl-btn'
          copyBtn.title = '复制表格（Shift+点击复制 Markdown）'
          copyBtn.innerHTML = TBL_COPY_SVG
          copyBtn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            copyTableToClipboard(wrap.querySelector(':scope > table'), ev.shiftKey, copyBtn)
          })

          const dlBtn = document.createElement('button')
          dlBtn.type = 'button'
          dlBtn.className = 'dsh-cl-tbl-btn'
          dlBtn.title = '下载 CSV 表格'
          dlBtn.innerHTML = TBL_DOWNLOAD_SVG
          dlBtn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            downloadTableCsv(wrap.querySelector(':scope > table'))
          })

          const expBtn = document.createElement('button')
          expBtn.type = 'button'
          expBtn.className = 'dsh-cl-tbl-btn'
          expBtn.title = '全屏展开查看'
          expBtn.innerHTML = TBL_EXPAND_SVG
          expBtn.addEventListener('click', (ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            const tbl = wrap.querySelector(':scope > table')
            if (tbl) openFullscreenTableModal(tbl)
          })

          actions.append(copyBtn, dlBtn, expBtn)
          head.append(title, actions)
          if (!existingHead) wrap.insertBefore(head, tableEl)
          wrap.dataset.clTblInit = '1'
        }
      }

      // New F17: Pure CSS horizontal equal-height card grid (zero React DOM cloning/hiding!)
      const syncImageCardGrids = (flow, enabled) => {
        const mdBlocks = flow.querySelectorAll('[data-chat-flow-kind="assistant-step"] [class*="markdown"]')
        for (const md of mdBlocks) {
          if (!enabled) {
            if (md.dataset.clImgGridSig) {
              for (const el of md.querySelectorAll('.dsh-cl-img-group, .dsh-cl-img-inline-row, .dsh-cl-img-single')) {
                el.classList.remove('dsh-cl-img-group', 'dsh-cl-img-inline-row', 'dsh-cl-img-single')
                el.removeAttribute('data-cl-img-cols')
                el.removeAttribute('data-cl-img-last')
              }
              delete md.dataset.clImgGridSig
            }
            continue
          }

          const imgButtons = md.querySelectorAll('button[class*="imageButton"]')
          if (imgButtons.length === 0) continue
          const sig = `${imgButtons.length}:${md.children.length}`
          if (md.dataset.clImgGridSig === sig) continue

          // Clear stale classes inside this block before applying fresh horizontal grid classes
          for (const el of md.querySelectorAll('.dsh-cl-img-group, .dsh-cl-img-inline-row, .dsh-cl-img-single')) {
            el.classList.remove('dsh-cl-img-group', 'dsh-cl-img-inline-row', 'dsh-cl-img-single')
            el.removeAttribute('data-cl-img-cols')
            el.removeAttribute('data-cl-img-last')
          }

          const isPureSingleImagePara = (el) => {
            if (!el || el.tagName !== 'P') return false
            const btns = el.querySelectorAll(':scope > button[class*="imageButton"]')
            return btns.length === 1 && (el.textContent || '').trim() === ''
          }

          const children = [...md.children]
          let i = 0
          while (i < children.length) {
            const el = children[i]
            if (el.tagName === 'P') {
              const directBtns = el.querySelectorAll(':scope > button[class*="imageButton"]')
              if (directBtns.length >= 2) {
                el.classList.add('dsh-cl-img-inline-row')
                i += 1
                continue
              }
              if (isPureSingleImagePara(el)) {
                const run = [el]
                let j = i + 1
                while (j < children.length && isPureSingleImagePara(children[j])) {
                  run.push(children[j])
                  j += 1
                }
                if (run.length >= 2) {
                  const cols = run.length === 2 ? '2' : '3'
                  run.forEach((pEl, k) => {
                    pEl.classList.add('dsh-cl-img-group')
                    pEl.setAttribute('data-cl-img-cols', cols)
                    if ((cols === '2' && k % 2 === 1) || (cols === '3' && k % 3 === 2) || k === run.length - 1) {
                      pEl.setAttribute('data-cl-img-last', '1')
                    }
                  })
                } else {
                  el.classList.add('dsh-cl-img-single')
                }
                i = j
                continue
              }
            }
            i += 1
          }
          md.dataset.clImgGridSig = sig
        }
      }

      const reconcileNow = () => {
        if (reconcileTimer) {
          clearTimeout(reconcileTimer)
          reconcileTimer = 0
        }
        if (disposed) return
        const cfg = configStore.get()
        const feats = cfg.features
        const enableAnno = Boolean(feats.selectionComments)
        const enableCollapse = Boolean(feats.collapseLongPrompt)
        const enableCode = Boolean(feats.codeBlockEnhance)
        const enableGallery = Boolean(feats.imageViewerEnhance)
        const enableTables = Boolean(cfg.appearance.enabled)

        const flows = document.querySelectorAll('[data-slot="conversation.chat.flow"]')
        for (const flow of flows) {
          const rows = flow.querySelectorAll(':scope > [data-chat-flow-kind]')
          if (rows.length === 0) continue

          const flowSessionId = readFiberInfo(rows[0]).sessionId || ''
          const bucket = flowSessionId ? deletedBySession[flowSessionId] : null

          for (const row of rows) {
            const fk = row.getAttribute('data-chat-flow-kind') || ''
            const isUser = fk === 'user' || fk === 'steering'
            const turnAttr = row.getAttribute('data-chat-turn')
            const turn = turnAttr !== null && turnAttr !== '' && Number.isFinite(Number(turnAttr)) ? Number(turnAttr) : undefined
            const nodeKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || ''

            if (isUser) {
              const bubble = row.querySelector('[data-message-bubble]')
              if (bubble) {
                syncSentUserAnnotations(row, bubble, enableAnno)
                syncUserBubbleCollapse(row, bubble, enableCollapse, flowSessionId, nodeKey, turn)
              }
            }

            let hidden = false
            if (bucket) {
              if (isUser) {
                let seq
                if (bucket.users?.some((u) => typeof u.seq === 'number')) seq = readFiberInfo(row).seq
                hidden = isUserRowDeleted(bucket, turn, seq, nodeKey)
              } else {
                let seq
                let messageId
                if (bucket.assistants?.some((a) => a.messageId || typeof a.seq === 'number')) {
                  const fi = readFiberInfo(row)
                  seq = fi.seq
                  messageId = fi.messageId
                }
                hidden = isAssistantRowDeleted(bucket, turn, seq, messageId)
              }
            }
            if (hidden) {
              if (row.getAttribute('data-chatgpt-look-deleted') !== '1') {
                row.setAttribute('data-chatgpt-look-deleted', '1')
              }
            } else if (row.hasAttribute('data-chatgpt-look-deleted')) {
              row.removeAttribute('data-chatgpt-look-deleted')
            }
          }

          syncCodeBlocks(flow, enableCode, flowSessionId)
          syncEnhancedTables(flow, enableTables)
          syncImageCardGrids(flow, enableGallery)
        }
      }

      const scheduleReconcile = (delayMs = 240) => {
        if (disposed || reconcileTimer) return
        reconcileTimer = setTimeout(reconcileNow, delayMs)
      }

      // Attach observer strictly to the active chat flow container (never full document.body per-frame!)
      const attachFlowObserver = () => {
        if (disposed) return
        const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
        if (flow === observedFlow) return
        if (flowObserver) {
          flowObserver.disconnect()
          flowObserver = null
        }
        observedFlow = flow
        if (flow) {
          flowObserver = new MutationObserver(() => scheduleReconcile(240))
          flowObserver.observe(flow, { childList: true, subtree: true })
          scheduleReconcile(40)
        }
        if (sharedAnnoPopupBridge.onFlowChanged) {
          setTimeout(() => sharedAnnoPopupBridge.onFlowChanged?.(), 60)
        }
      }

      // Lightweight low-frequency watcher ONLY to detect session switch / flow mount/unmount
      // (early-returns in O(1) while current flow is connected)
      const mountWatcher = new MutationObserver(() => {
        if (disposed) return
        if (observedFlow && observedFlow.isConnected) return
        if (attachTimer) return
        attachTimer = setTimeout(() => {
          attachTimer = 0
          attachFlowObserver()
        }, 160)
      })
      mountWatcher.observe(document.body, { childList: true, subtree: true })

      fetch('/api-chatgpt-look/deleted')
        .then((r) => r.json())
        .then((data) => {
          if (disposed || !data || !data.ok || !data.sessions) return
          deletedBySession = data.sessions
          saveDeletedCacheLocal(deletedBySession)
          scheduleReconcile(20)
        })
        .catch(() => {})

      let lastReconcileSig = ''
      const getReconcileConfigSig = (c) => [
        c.features.selectionComments,
        c.features.collapseLongPrompt,
        c.features.codeBlockEnhance,
        c.features.imageViewerEnhance,
        c.appearance.enabled,
        c.appearance.typography.promptFontSize,
      ].join('|')
      lastReconcileSig = getReconcileConfigSig(configStore.get())

      const unsubConfig = configStore.subscribe((nextCfg) => {
        const sig = getReconcileConfigSig(nextCfg)
        if (sig === lastReconcileSig) return
        lastReconcileSig = sig
        // Clear measurement caches only when reconciler-relevant config changes
        for (const el of document.querySelectorAll('[data-cl-collapse-measured]')) delete el.dataset.clCollapseMeasured
        for (const el of document.querySelectorAll('[data-cl-anno-scan-sig]')) delete el.dataset.clAnnoScanSig
        scheduleReconcile(30)
      })
      attachFlowObserver()
      scheduleReconcile(60)

      return () => {
        disposed = true
        if (actionsBridgeRef) actionsBridgeRef.current = null
        unsubConfig()
        mountWatcher.disconnect()
        if (flowObserver) flowObserver.disconnect()
        if (reconcileTimer) clearTimeout(reconcileTimer)
        if (attachTimer) clearTimeout(attachTimer)
        bubbleExpandedByKey.clear()
        codeCollapsedBySig.clear()
        for (const modal of document.querySelectorAll('.dsh-cl-tbl-modal')) {
          if (typeof modal._clClose === 'function') modal._clClose()
          else modal.remove()
        }
        for (const btn of document.querySelectorAll('.dsh-cl-edit-box, .dsh-cl-sent-anno-row, .dsh-cl-bubble-toggle-bar, .dsh-cl-md-view, .dsh-cl-code-tools, .dsh-cl-code-expand-bar, .dsh-cl-tbl-head')) btn.remove()
        for (const el of document.querySelectorAll('.dsh-cl-md-raw')) el.classList.remove('dsh-cl-md-raw')
        for (const el of document.querySelectorAll('.dsh-cl-img-group, .dsh-cl-img-inline-row, .dsh-cl-img-single')) {
          el.classList.remove('dsh-cl-img-group', 'dsh-cl-img-inline-row', 'dsh-cl-img-single')
          el.removeAttribute('data-cl-img-cols')
          el.removeAttribute('data-cl-img-last')
        }
        for (const el of document.querySelectorAll('[data-cl-bubble-empty-after-anno]')) el.removeAttribute('data-cl-bubble-empty-after-anno')
        for (const el of document.querySelectorAll('[data-cl-bubble-collapsed]')) el.removeAttribute('data-cl-bubble-collapsed')
        for (const el of document.querySelectorAll('[data-cl-code-wrap]')) el.removeAttribute('data-cl-code-wrap')
        for (const el of document.querySelectorAll('[data-cl-code-collapsed]')) el.removeAttribute('data-cl-code-collapsed')
        for (const el of document.querySelectorAll('[data-chatgpt-look-deleted]')) el.removeAttribute('data-chatgpt-look-deleted')
      }
    }

    // ── Session Handoff (Plan A: Self-Extraction + Dual Mode + Streaming) ──
    const activeHandoffExtractions = new Set()

    function cleanHandoffTitle(rawTitle) {
      let s = String(rawTitle || '').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim()
      if (!s) return '未命名对话'
      const prefixPatterns = [
        /^\[续\]\s*/,
        /^续[｜|:：]\s*/,
        /^【会话交接】\s*(?:承接旧对话)?\s*[「『《"“]?\s*/,
        /^承接旧对话\s*[「『《"“]?\s*/,
      ]
      for (let pass = 0; pass < 8; pass++) {
        const before = s
        for (const re of prefixPatterns) s = s.replace(re, '').trim()
        if (s === before) break
      }
      if (/^这是一份从上一阶段带过来的【(?:创意|逻辑)交接卡】/.test(s)) {
        return '未命名对话'
      }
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
            if (s.startsWith(open) && openCount > closeCount) s = s.slice(1).trim()
            if (s.endsWith(close) && closeCount > openCount) s = s.slice(0, -1).trim()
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

    function extractAssistantTextFromDurableEvent(ev) {
      if (!ev || typeof ev !== 'object') return ''
      const rawContent = ev.data?.message?.content ?? ev.data?.content ?? ev.content ?? ev.message?.content ?? ev.text
      if (typeof rawContent === 'string') return rawContent.trim()
      if (Array.isArray(rawContent)) {
        const parts = []
        for (const part of rawContent) {
          if (typeof part === 'string') {
            if (part.trim()) parts.push(part)
          } else if (part && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
            if (part.text.trim()) parts.push(part.text)
          }
        }
        return parts.join('\n').trim()
      }
      if (rawContent && typeof rawContent === 'object' && typeof rawContent.text === 'string') {
        return rawContent.text.trim()
      }
      return ''
    }

    function composeFinalHandoffMessage({ mode, cardBody, sessionTitle, cwd, templates }) {
      const tpls = templates || DEFAULT_HANDOFF_TEMPLATES
      const wrapperRaw = mode === 'creative'
        ? (tpls.creativeWrapper || DEFAULT_HANDOFF_TEMPLATES.creativeWrapper)
        : (tpls.logicWrapper || DEFAULT_HANDOFF_TEMPLATES.logicWrapper)
      const safeTitle = cleanHandoffTitle(sessionTitle)
      const metaLine = mode === 'creative'
        ? `> 承接旧对话：「${safeTitle}」`
        : `> 承接旧对话：「${safeTitle}」${cwd ? ` | 工作区：\`${cwd}\`` : ''}`
      const cleanBody = String(cardBody || '').replace(/\r\n/g, '\n').trim()
      const combinedBody = `${metaLine}\n\n${cleanBody}`
      if (wrapperRaw.includes('{{交接卡正文}}')) {
        return wrapperRaw.replace('{{交接卡正文}}', combinedBody)
      }
      return `${wrapperRaw.trim()}\n\n---\n\n${combinedBody}`
    }

    async function extractCardFromSourceSession({ menuCtx, sessionId, extractPrompt, signal, onStreamText, onStatus }) {
      if (activeHandoffExtractions.has(sessionId)) {
        throw new Error('该对话正在提炼交接卡，请勿重复触发')
      }
      activeHandoffExtractions.add(sessionId)
      try {
        return await menuCtx.sessions.using(
          sessionId,
          { source: 'controllerOperation', connection: true },
          async (ref) => {
          await ref.ready
          if (signal && signal.aborted) {
            const abortErr = new Error('已取消交接提炼')
            abortErr.name = 'AbortError'
            throw abortErr
          }
          const sessionFace = ref.binding && ref.binding.session
          const eventSource = ref.binding && ref.binding.eventSource
          if (!sessionFace || typeof sessionFace.prompt !== 'function' || !eventSource || typeof eventSource.getSnapshot !== 'function') {
            throw new Error('源对话会话通道尚未就绪，无法发起提炼')
          }

          const initSnap = typeof sessionFace.getSnapshot === 'function' ? sessionFace.getSnapshot() : null
          if (initSnap && initSnap.running) {
            throw new Error('当前对话正在回复，请等待回复结束后再交接')
          }

          // Capture strict baseline seq BEFORE sending prompt so we NEVER grab an older assistant reply
          let baselineMaxSeq = -1
          try {
            const win0 = eventSource.getSnapshot()
            const list0 = win0 && Array.isArray(win0.entries) ? win0.entries : []
            for (const entry of list0) {
              if (entry && entry.type === 'event' && entry.event && typeof entry.event.seq === 'number') {
                if (entry.event.seq > baselineMaxSeq) baselineMaxSeq = entry.event.seq
              }
            }
          } catch {}

          return await new Promise((resolve, reject) => {
            let settled = false
            let promptSeq = null
            let sawRunning = false
            let sawPostBaselineAssistant = false
            let latestDurableAssistant = ''
            let latestLiveText = ''
            let lastPushedPreview = ''
            let sawReasoning = false
            let settleTimer = 0
            let previewTimer = 0
            let unsubEvents = null
            let unsubSession = null

            const cleanup = () => {
              if (settleTimer) { clearTimeout(settleTimer); settleTimer = 0 }
              if (previewTimer) { clearTimeout(previewTimer); previewTimer = 0 }
              if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = 0 }
              if (unsubEvents) { try { unsubEvents() } catch {} unsubEvents = null }
              if (unsubSession) { try { unsubSession() } catch {} unsubSession = null }
              if (signal) signal.removeEventListener('abort', onAbort)
            }

            const finishResolve = (val) => {
              if (settled) return
              settled = true
              cleanup()
              resolve(val)
            }

            const finishReject = (err) => {
              if (settled) return
              settled = true
              cleanup()
              reject(err)
            }

            let aborting = false
            const onAbort = () => {
              if (settled || aborting) return
              aborting = true
              const abortErr = new Error('已取消交接提炼')
              abortErr.name = 'AbortError'
              const cancelPromise = (typeof sessionFace.cancel === 'function')
                ? Promise.resolve().then(() => sessionFace.cancel()).catch(() => {})
                : Promise.resolve()
              Promise.race([cancelPromise, new Promise((r) => setTimeout(r, 400))])
                .finally(() => finishReject(abortErr))
            }

            if (signal) {
              if (signal.aborted) {
                onAbort()
                return
              }
              signal.addEventListener('abort', onAbort, { once: true })
            }

            let timeoutTimer = setTimeout(() => {
              finishReject(new Error('等待老对话提炼超时（超过 6 分钟），旧对话未被归档，请重试'))
            }, 360000)

            const pushPreviewThrottled = (text) => {
              if (!onStreamText || text === lastPushedPreview) return
              if (previewTimer) return
              previewTimer = setTimeout(() => {
                previewTimer = 0
                if (settled) return
                const current = latestLiveText || latestDurableAssistant
                if (current && current !== lastPushedPreview) {
                  lastPushedPreview = current
                  try { onStreamText(current) } catch {}
                }
              }, 80)
            }

            const scanEvents = () => {
              let win = null
              try { win = eventSource.getSnapshot() } catch { return }
              const entries = win && Array.isArray(win.entries) ? win.entries : []
              const attemptBuffers = new Map()
              let newestAttemptId = null

              for (const entry of entries) {
                const ev = entry && entry.event
                if (!ev || typeof ev.seq !== 'number' || ev.seq <= baselineMaxSeq) continue

                if (entry.type === 'event' && ev.type === 'user/message' && promptSeq === null) {
                  promptSeq = ev.seq
                  continue
                }

                const cutoff = promptSeq !== null ? promptSeq : baselineMaxSeq
                if (ev.seq <= cutoff) continue

                if (entry.type === 'transient' && ev.type === 'assistant/live-chunk') {
                  sawPostBaselineAssistant = true
                  const chunk = ev.data && ev.data.chunk
                  const aid = ev.data && ev.data.attemptId != null ? String(ev.data.attemptId) : 'default'
                  newestAttemptId = aid
                  if (chunk && chunk.type === 'text-delta' && typeof chunk.text === 'string') {
                    attemptBuffers.set(aid, (attemptBuffers.get(aid) || '') + chunk.text)
                  } else if (chunk && chunk.type === 'reasoning-delta') {
                    sawReasoning = true
                  }
                } else if (entry.type === 'event' && ev.type === 'assistant/message') {
                  const fullTxt = extractAssistantTextFromDurableEvent(ev)
                  if (fullTxt) {
                    sawPostBaselineAssistant = true
                    latestDurableAssistant = fullTxt
                  }
                }
              }

              if (newestAttemptId && attemptBuffers.has(newestAttemptId)) {
                latestLiveText = attemptBuffers.get(newestAttemptId) || ''
              }

              const preview = latestLiveText || latestDurableAssistant
              if (preview) {
                pushPreviewThrottled(preview)
              } else if (sawReasoning && onStatus) {
                try { onStatus('thinking') } catch {}
              }
            }

            const checkCompletion = () => {
              if (settled) return
              let snap = null
              try { snap = typeof sessionFace.getSnapshot === 'function' ? sessionFace.getSnapshot() : null } catch {}
              if (!snap) return

              if (snap.running) {
                sawRunning = true
                if (settleTimer) {
                  clearTimeout(settleTimer)
                  settleTimer = 0
                }
                return
              }

              if (snap.promptError) {
                const msg = snap.promptError.error && snap.promptError.error.message
                  ? snap.promptError.error.message
                  : '发送交接提取指令失败'
                finishReject(new Error(msg))
                return
              }

              if (sawRunning || sawPostBaselineAssistant) {
                if (settleTimer) clearTimeout(settleTimer)
                settleTimer = setTimeout(() => {
                  settleTimer = 0
                  if (settled) return
                  const latestSnap = typeof sessionFace.getSnapshot === 'function' ? sessionFace.getSnapshot() : null
                  if (latestSnap && latestSnap.running) return
                  scanEvents()
                  const finalCard = (latestDurableAssistant || latestLiveText || '').trim()
                  if (!finalCard) {
                    if (latestSnap && latestSnap.lastAgentError) {
                      finishReject(new Error(`老对话提炼失败：${latestSnap.lastAgentError}`))
                    } else {
                      finishReject(new Error('老对话未输出有效的交接卡正文，请重试'))
                    }
                    return
                  }
                  finishResolve({ cardBody: finalCard, baselineMaxSeq, promptSeq })
                }, 320)
              }
            }

            // Subscribe BEFORE sending prompt to avoid missing ultra-fast turns
            unsubEvents = eventSource.subscribe(() => {
              if (settled) return
              scanEvents()
              checkCompletion()
            })
            if (typeof sessionFace.subscribe === 'function') {
              unsubSession = sessionFace.subscribe(() => {
                if (settled) return
                scanEvents()
                checkCompletion()
              })
            }

            Promise.resolve()
              .then(() => withBypassAnnotationMerge(() => sessionFace.prompt(
                [{ type: 'text', text: extractPrompt }],
                'queue',
                signal,
              )))
              .then((res) => {
                if (settled) return
                if (res && res.ok === false) {
                  const errMsg = res.error ? `${res.error.code || 'ERROR'}: ${res.error.message || '发送提取指令被拒绝'}` : '发送提取指令被拒绝'
                  finishReject(new Error(errMsg))
                  return
                }
                scanEvents()
                checkCompletion()
              })
              .catch((err) => {
                if (settled) return
                finishReject(err)
              })
          })
        },
      )
      } finally {
        activeHandoffExtractions.delete(sessionId)
      }
    }

    // ── Session Handoff Dialog (One-Click Stream -> Auto-Create & Send) ─────
    function showSessionHandoffDialog({ sessionId, initialData, menuCtx, configStore }) {
      return new Promise((resolve) => {
        const backdrop = document.createElement('div')
        backdrop.className = 'dsh-cl-confirm-backdrop'
        backdrop.setAttribute('role', 'dialog')
        backdrop.setAttribute('aria-modal', 'true')

        const dialog = document.createElement('div')
        dialog.className = 'dsh-cl-confirm-dialog dsh-cl-handoff-dialog'

        const title = document.createElement('h3')
        title.className = 'dsh-cl-confirm-title'
        title.textContent = '交接并开新对话'

        const desc = document.createElement('p')
        desc.className = 'dsh-cl-confirm-desc'
        desc.style.marginBottom = '10px'
        desc.textContent = '由当前老对话按所选模式提炼交接卡，并在当前工作区自动新建干净对话发送：'

        const metaBar = document.createElement('div')
        metaBar.className = 'dsh-cl-handoff-meta'
        const addChip = (text, extraClass = '') => {
          const span = document.createElement('span')
          span.className = extraClass ? `dsh-cl-handoff-chip ${extraClass}` : 'dsh-cl-handoff-chip'
          span.textContent = text
          metaBar.append(span)
        }
        const cleanSourceTitle = cleanHandoffTitle(initialData.sessionTitle || sessionId)
        addChip(`源对话：${cleanSourceTitle}`)
        if (initialData.workspaceTitle) addChip(`工作区：${initialData.workspaceTitle}`)
        if (initialData.turnCount > 0) addChip(`共 ${initialData.turnCount} 轮`)
        if (initialData.hasAgentsMd) addChip('已检测 AGENTS.md', 'dsh-cl-handoff-chip-ok')
        if (initialData.isRunning) addChip('源对话运行中', 'dsh-cl-handoff-chip-warn')

        // Mode switcher (creative / logic) with persisted preference
        const cfgNow = configStore.get()
        let selectedMode = (cfgNow.handoff && cfgNow.handoff.mode === 'creative') ? 'creative' : 'logic'
        let phase = 'ready' // 'ready' | 'extracting' | 'sending' | 'retry'
        let activeAbort = null
        let extractedBaselineSeq = typeof initialData.latestSeq === 'number' ? initialData.latestSeq : null
        const recordedExtractionSeqs = new Set()
        let exportedArchiveInfo = null
        let createdNewSessionId = null

        const modeBox = document.createElement('div')
        modeBox.className = 'dsh-cl-handoff-mode-box'
        const modeRow = document.createElement('div')
        modeRow.className = 'dsh-cl-handoff-mode-row'
        const modeTitle = document.createElement('span')
        modeTitle.className = 'dsh-cl-handoff-mode-label'
        modeTitle.textContent = '交接模式：'

        const modeHint = document.createElement('div')
        modeHint.className = 'dsh-cl-handoff-mode-hint'

        const radioName = `dsh-cl-handoff-mode-${Date.now()}`
        const modeOptEls = {}
        const modeRadioEls = {}

        const makeModeOption = (key) => {
          const meta = HANDOFF_MODE_META[key]
          const label = document.createElement('label')
          label.className = 'dsh-cl-handoff-mode-opt'
          const radio = document.createElement('input')
          radio.type = 'radio'
          radio.name = radioName
          radio.value = key
          radio.checked = selectedMode === key
          const text = document.createElement('span')
          text.textContent = meta.label
          label.append(radio, text)
          modeOptEls[key] = label
          modeRadioEls[key] = radio
          return label
        }

        modeRow.append(modeTitle, makeModeOption('creative'), makeModeOption('logic'))
        modeBox.append(modeRow, modeHint)

        // Banner for running guard & errors
        const banner = document.createElement('div')
        banner.className = 'dsh-cl-handoff-banner'
        banner.style.display = 'none'
        const showBanner = (msg) => {
          if (!msg) {
            banner.style.display = 'none'
            banner.textContent = ''
            return
          }
          banner.textContent = msg
          banner.style.display = 'block'
        }

        // Live streaming output box (hidden until user clicks handoff)
        const promptWrap = document.createElement('div')
        promptWrap.className = 'dsh-cl-handoff-field'
        promptWrap.style.display = 'none'
        const promptHead = document.createElement('div')
        promptHead.className = 'dsh-cl-handoff-field-head'
        const promptLabel = document.createElement('span')
        promptLabel.textContent = '交接卡实时生成进度'
        const statusSpan = document.createElement('span')
        statusSpan.className = 'dsh-cl-handoff-status'
        promptHead.append(promptLabel, statusSpan)

        const promptArea = document.createElement('textarea')
        promptArea.className = 'dsh-cl-handoff-textarea'
        promptArea.rows = 11
        promptArea.value = ''
        promptArea.readOnly = true
        promptWrap.append(promptHead, promptArea)

        // Bottom checkboxes
        const checksWrap = document.createElement('div')
        checksWrap.className = 'dsh-cl-handoff-checks'

        const archiveLabel = document.createElement('label')
        archiveLabel.className = 'dsh-cl-move-check'
        const archiveCheck = document.createElement('input')
        archiveCheck.type = 'checkbox'
        archiveCheck.checked = !initialData.isRunning
        archiveCheck.disabled = Boolean(initialData.isRunning)
        const archiveText = document.createElement('span')
        archiveText.textContent = initialData.isRunning
          ? '交接后自动归档旧对话（检测到旧对话仍在运行，暂不可交接）'
          : '交接成功后自动归档旧对话（可在左侧栏已归档列表中随时查看）'
        archiveLabel.append(archiveCheck, archiveText)

        const mdArchiveLabel = document.createElement('label')
        mdArchiveLabel.className = 'dsh-cl-move-check'
        const mdArchiveCheck = document.createElement('input')
        mdArchiveCheck.type = 'checkbox'
        const hasCwd = Boolean(initialData.cwd)
        mdArchiveCheck.checked = hasCwd && Boolean(cfgNow.handoff ? cfgNow.handoff.saveArchiveMd !== false : true)
        mdArchiveCheck.disabled = !hasCwd
        const mdArchiveText = document.createElement('span')
        mdArchiveText.textContent = hasCwd
          ? '交接时备份纯文字完整记录（新对话平时不读，仅你要求时回查）'
          : '交接时备份纯文字完整记录（当前会话无有效工作区路径，已跳过）'
        mdArchiveLabel.append(mdArchiveCheck, mdArchiveText)

        mdArchiveCheck.addEventListener('change', () => {
          if (!hasCwd) return
          configStore.update((prev) => ({
            ...prev,
            handoff: { ...prev.handoff, saveArchiveMd: Boolean(mdArchiveCheck.checked) },
          }), { immediate: true })
        })

        checksWrap.append(archiveLabel, mdArchiveLabel)

        // Bottom action buttons: [ 取消 ] [ 一键提炼并交接 ]
        const actions = document.createElement('div')
        actions.className = 'dsh-cl-confirm-actions'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-confirm-btn'
        cancelBtn.textContent = '取消'

        const primaryBtn = document.createElement('button')
        primaryBtn.type = 'button'
        primaryBtn.className = 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
        primaryBtn.textContent = '一键提炼并交接'

        const syncUi = () => {
          const locked = phase === 'extracting' || phase === 'sending'
          const blockedByRunning = Boolean(initialData.isRunning)

          for (const k of ['creative', 'logic']) {
            modeRadioEls[k].checked = selectedMode === k
            modeRadioEls[k].disabled = locked || blockedByRunning || phase === 'retry'
            modeOptEls[k].classList.toggle('is-active', selectedMode === k)
            modeOptEls[k].classList.toggle('is-disabled', locked || blockedByRunning || phase === 'retry')
          }
          modeHint.textContent = HANDOFF_MODE_META[selectedMode].hint

          promptWrap.style.display = phase === 'ready' ? 'none' : ''
          promptArea.readOnly = phase !== 'retry'
          promptLabel.textContent = phase === 'retry'
            ? '交接消息（发送失败，可直接重试或复制）'
            : '交接卡实时生成进度'
          archiveCheck.disabled = locked || blockedByRunning
          mdArchiveCheck.disabled = locked || !hasCwd
          cancelBtn.disabled = phase === 'sending'

          if (phase === 'ready') {
            primaryBtn.textContent = '一键提炼并交接'
            primaryBtn.disabled = blockedByRunning
          } else if (phase === 'extracting') {
            primaryBtn.disabled = true
            primaryBtn.textContent = '正在提炼交接卡…'
          } else if (phase === 'retry') {
            primaryBtn.textContent = '重试发送并开新对话'
            primaryBtn.disabled = blockedByRunning
          } else if (phase === 'sending') {
            primaryBtn.disabled = true
            primaryBtn.textContent = '正在创建新对话并发送…'
          }
        }

        const handleModeChange = (nextMode) => {
          if (phase !== 'ready') return
          if (nextMode !== 'creative' && nextMode !== 'logic') return
          selectedMode = nextMode
          configStore.update((prev) => ({
            ...prev,
            handoff: { ...prev.handoff, mode: nextMode },
          }), { immediate: true })
          syncUi()
        }

        for (const k of ['creative', 'logic']) {
          modeRadioEls[k].addEventListener('change', () => {
            if (modeRadioEls[k].checked) handleModeChange(k)
          })
        }

        let settled = false
        const close = (result) => {
          if (settled) return
          settled = true
          if (activeAbort) {
            try { activeAbort.abort() } catch {}
            activeAbort = null
          }
          window.removeEventListener('keydown', onKeyDown, true)
          backdrop.remove()
          resolve(result)
        }

        const onKeyDown = (e) => {
          if (e.key === 'Escape') {
            if (phase === 'sending') return
            e.preventDefault()
            e.stopPropagation()
            close(null)
          }
        }

        const runExtractAndHandoff = async () => {
          if (phase === 'extracting' || phase === 'sending') return
          if (initialData.isRunning) {
            showBanner('当前对话正在回复，请等待回复结束后再交接')
            return
          }

          showBanner('')
          phase = 'extracting'
          const modeMeta = HANDOFF_MODE_META[selectedMode]
          statusSpan.className = 'dsh-cl-handoff-status'
          statusSpan.textContent = `⏳ 正在按「${modeMeta.label}」提炼…`
          promptArea.value = `⏳ 正在由当前老对话按「${modeMeta.label}」提炼交接卡，请稍候…`
          syncUi()

          const ctrl = new AbortController()
          activeAbort = ctrl

          try {
            const cfg = configStore.get()
            const tpls = (cfg.handoff && cfg.handoff.templates) || DEFAULT_HANDOFF_TEMPLATES
            const extractPrompt = selectedMode === 'creative'
              ? (tpls.creativeExtract || DEFAULT_HANDOFF_TEMPLATES.creativeExtract)
              : (tpls.logicExtract || DEFAULT_HANDOFF_TEMPLATES.logicExtract)

            const { cardBody, baselineMaxSeq, promptSeq } = await extractCardFromSourceSession({
              menuCtx,
              sessionId,
              extractPrompt,
              signal: ctrl.signal,
              onStatus: (st) => {
                if (settled || ctrl.signal.aborted) return
                if (st === 'thinking') {
                  statusSpan.textContent = `⏳ 老对话正在深度思考整理「${modeMeta.short}」交接卡…`
                }
              },
              onStreamText: (liveTxt) => {
                if (settled || ctrl.signal.aborted) return
                const nearBottom = (promptArea.scrollHeight - promptArea.scrollTop - promptArea.clientHeight) < 40
                promptArea.value = liveTxt
                if (nearBottom) promptArea.scrollTop = promptArea.scrollHeight
                statusSpan.textContent = `⏳ 正在流式生成交接卡（已接收 ${liveTxt.length} 字）…`
              },
            })

            if (settled || ctrl.signal.aborted) return
            activeAbort = null

            if (typeof promptSeq === 'number' && promptSeq >= 0) {
              recordedExtractionSeqs.add(promptSeq)
            }
            if (typeof baselineMaxSeq === 'number' && baselineMaxSeq >= 0) {
              extractedBaselineSeq = baselineMaxSeq
            }
            const composed = composeFinalHandoffMessage({
              mode: selectedMode,
              cardBody,
              sessionTitle: cleanSourceTitle,
              cwd: initialData.cwd || '',
              templates: tpls,
            })
            promptArea.value = composed
            promptArea.scrollTop = 0
            statusSpan.className = 'dsh-cl-handoff-status'
            statusSpan.textContent = `✓ 提炼完成（全文 ${composed.length} 字），正在开启新对话…`

            await executeCreateAndSend()
          } catch (err) {
            if (activeAbort === ctrl) activeAbort = null
            if (settled || (err && err.name === 'AbortError')) return
            phase = 'ready'
            promptArea.value = ''
            const msg = String((err && err.message) || err || '提炼失败')
            statusSpan.className = 'dsh-cl-handoff-status is-error'
            statusSpan.textContent = '提炼未完成'
            showBanner(`提炼失败（旧对话未被归档）：${msg}`)
            syncUi()
          }
        }

        const executeCreateAndSend = async () => {
          if (phase === 'sending') return
          const basePrompt = promptArea.value.trim()
          if (!basePrompt) {
            showBanner('交接消息不能为空，请先提炼或填写内容')
            return
          }

          showBanner('')
          phase = 'sending'
          statusSpan.className = 'dsh-cl-handoff-status'
          statusSpan.textContent = '正在准备交接并开启新对话…'
          syncUi()

          let outgoingPrompt = basePrompt
          let savedArchiveRel = exportedArchiveInfo ? exportedArchiveInfo.relativePath : ''

          try {
            // Optional Step 0: export full clean pre-handoff Markdown archive to <workspace>/.dsh-handoff-archive/
            if (mdArchiveCheck.checked && initialData.cwd) {
              if (!exportedArchiveInfo) {
                try {
                  statusSpan.textContent = '正在导出完整历史原档 (.md)…'
                  const archResp = await fetch('/api-chatgpt-look/export-handoff-archive', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      sessionId,
                      excludeAfterSeq: extractedBaselineSeq,
                      excludeSeqs: Array.from(recordedExtractionSeqs),
                      mode: selectedMode,
                    }),
                  })
                  const archData = await archResp.json().catch(() => null)
                  if (archResp.ok && archData && archData.ok && archData.archivePath) {
                    exportedArchiveInfo = {
                      archivePath: archData.archivePath,
                      relativePath: archData.relativePath || archData.archivePath,
                    }
                    savedArchiveRel = exportedArchiveInfo.relativePath
                  } else {
                    const reason = (archData && archData.error) || `HTTP ${archResp.status}`
                    showNoticeToast(`完整原档导出跳过：${reason}`, { durationMs: 3600 })
                  }
                } catch (archErr) {
                  console.warn(`[${PLUGIN_ID}] export handoff archive failed:`, archErr)
                  showNoticeToast('完整原档导出异常，已继续交接', { durationMs: 3200 })
                }
              }
              if (exportedArchiveInfo) {
                const hasTrailingArchiveFooter = /\n---\n（完整历史原档已留存至：[^\n]+$/.test(outgoingPrompt.trimEnd())
                const hasThisArchivePath = outgoingPrompt.includes(exportedArchiveInfo.archivePath)
                if (!hasTrailingArchiveFooter && !hasThisArchivePath) {
                  outgoingPrompt = `${outgoingPrompt}\n\n---\n（完整历史原档已留存至：\`${exportedArchiveInfo.archivePath}\`，仅在我明确指令核对历史细节时按需查阅，平时严禁主动读取）`
                }
              }
            }

            // Step 1: create brand-new session in the same workspace (reused on retry)
            let newSessionId = createdNewSessionId
            if (!newSessionId) {
              statusSpan.textContent = '正在当前工作区创建新对话…'
              const createReq = initialData.workspaceId
                ? { workspaceId: initialData.workspaceId }
                : initialData.cwd
                  ? { cwd: initialData.cwd }
                  : {}
              newSessionId = await menuCtx.sessions.create(createReq)
              if (!newSessionId) throw new Error('未能获取新建对话 ID')
              createdNewSessionId = newSessionId
            }

            // Step 2: send the final handoff message as the first turn and confirm acceptance
            statusSpan.textContent = '正在向新对话发送交接消息…'
            await menuCtx.sessions.using(
              newSessionId,
              { source: 'controllerOperation' },
              async (ref) => {
                await ref.ready
                const sessionFace = ref.binding && ref.binding.session
                if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                  throw new Error('新会话尚未就绪，未能自动发送交接消息')
                }
                const res = await withBypassAnnotationMerge(() => sessionFace.prompt(
                  [{ type: 'text', text: outgoingPrompt }],
                  'queue',
                ))
                if (res && res.ok === false) {
                  throw new Error(res.error ? `${res.error.code}: ${res.error.message}` : '发送交接消息被拒绝')
                }
                // Auto-rename new session cleanly (`[续] <cleanTitle>`) so sidebar never collides on wrapper intro
                if (typeof sessionFace.rename === 'function') {
                  try {
                    const nextTitle = `[续] ${cleanSourceTitle.slice(0, 56)}`
                    await sessionFace.rename(nextTitle)
                  } catch (renErr) {
                    console.warn(`[${PLUGIN_ID}] auto-rename new handoff session failed:`, renErr)
                  }
                }
              },
            )

            // Step 3: ONLY after create + send BOTH succeed, archive the old session if checked
            let archivedNote = ''
            if (archiveCheck.checked && !initialData.isRunning) {
              try {
                await menuCtx.workspaces.archiveSession(sessionId)
                archivedNote = '，旧对话已归档'
              } catch (archErr) {
                console.warn(`[${PLUGIN_ID}] archive old session after handoff failed:`, archErr)
                archivedNote = '（旧对话未能自动归档，可手动归档）'
              }
            }

            // Step 4: switch to the new session & close dialog
            menuCtx.uiWorkspace.openSession(newSessionId)
            const mdNote = savedArchiveRel ? `，原档已存入 ${savedArchiveRel}` : ''
            showNoticeToast(`已开启新对话并发送交接消息${archivedNote}${mdNote}`, { durationMs: 4200 })
            close({ ok: true, newSessionId })
          } catch (err) {
            console.error(`[${PLUGIN_ID}] handoff create/send failed:`, err)
            phase = 'retry'
            statusSpan.className = 'dsh-cl-handoff-status is-error'
            statusSpan.textContent = '发送失败（旧对话已安全保留）'
            const msg = String((err && err.message) || err || '未知错误')
            showBanner(`新建或发送交接消息失败（旧对话未被归档，可直接重试或复制上方内容）：${msg}`)
            showNoticeToast(`交接失败：${msg}`, { error: true, durationMs: 5000 })
            syncUi()
          }
        }

        cancelBtn.addEventListener('click', () => {
          if (phase === 'sending') return
          close(null)
        })

        primaryBtn.addEventListener('click', () => {
          if (phase === 'retry') {
            executeCreateAndSend()
          } else if (phase === 'ready') {
            runExtractAndHandoff()
          }
        })

        backdrop.addEventListener('mousedown', (e) => {
          if (e.target === backdrop && (phase === 'ready' || phase === 'retry')) {
            close(null)
          }
        })
        window.addEventListener('keydown', onKeyDown, true)

        if (initialData.isRunning) {
          showBanner('当前对话正在回复，请等待回复结束后再交接。')
        }

        actions.append(cancelBtn, primaryBtn)
        dialog.append(title, desc, metaBar, modeBox, banner, promptWrap, checksWrap, actions)
        backdrop.append(dialog)
        document.body.append(backdrop)
        syncUi()
      })
    }

    // ── Top-level Floating Live Appearance Drawer (mounted on document.body) ─
    function createAppearanceDrawerController(configStore, onSwitchToChat) {
      const DEFAULTS = createDefaultConfig()
      let rootEl = null
      let unsubConfig = null
      let keyListener = null
      let dragCleanup = null
      let collapsed = false
      let syncFns = []

      const patchAppearance = (patch, immediate = false) => {
        configStore.update((prev) => ({
          ...prev,
          appearance: { ...prev.appearance, ...patch },
        }), { immediate })
      }
      const patchTypography = (patch) => {
        configStore.update((prev) => ({
          ...prev,
          appearance: {
            ...prev.appearance,
            typography: { ...prev.appearance.typography, ...patch },
          },
        }))
      }
      const patchLayout = (patch) => {
        configStore.update((prev) => ({
          ...prev,
          appearance: {
            ...prev.appearance,
            layout: { ...prev.appearance.layout, ...patch },
          },
        }))
      }
      const patchColors = (patch) => {
        configStore.update((prev) => ({
          ...prev,
          appearance: {
            ...prev.appearance,
            colors: { ...prev.appearance.colors, ...patch },
          },
        }))
      }

      const makeSwitch = (ariaLabel, getVal, onToggle) => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.setAttribute('role', 'switch')
        btn.setAttribute('aria-label', ariaLabel)
        btn.className = 'dsh-cl-cfg-switch'
        const thumb = document.createElement('span')
        thumb.className = 'dsh-cl-cfg-switch-thumb'
        btn.append(thumb)
        btn.addEventListener('click', (e) => {
          e.stopPropagation()
          onToggle(!getVal(configStore.get()))
        })
        syncFns.push((cfg) => {
          btn.setAttribute('aria-checked', getVal(cfg) ? 'true' : 'false')
        })
        return btn
      }

      const makeSection = (title, { defaultOpen = true, rightEl = null, getDisabled = null } = {}) => {
        const sec = document.createElement('div')
        sec.className = 'dsh-cl-drawer-sec'

        const head = document.createElement('div')
        head.className = 'dsh-cl-drawer-sec-head'
        const titleSpan = document.createElement('span')
        titleSpan.textContent = title
        const rightWrap = document.createElement('div')
        rightWrap.className = 'dsh-cl-cfg-ctrl'
        const chev = document.createElement('span')
        chev.className = 'dsh-cl-cfg-chevron'
        chev.textContent = defaultOpen ? '▼' : '▶'
        if (rightEl) rightWrap.append(rightEl)
        rightWrap.append(chev)
        head.append(titleSpan, rightWrap)

        const body = document.createElement('div')
        body.className = 'dsh-cl-drawer-sec-body'
        let isOpen = defaultOpen
        body.style.display = isOpen ? 'flex' : 'none'

        head.addEventListener('click', () => {
          isOpen = !isOpen
          body.style.display = isOpen ? 'flex' : 'none'
          chev.textContent = isOpen ? '▼' : '▶'
        })

        if (getDisabled) {
          syncFns.push((cfg) => {
            body.classList.toggle('dsh-cl-cfg-row-disabled', Boolean(getDisabled(cfg)))
          })
        }

        sec.append(head, body)
        return { sec, body }
      }

      const addRangeRow = (parent, { label, min, max, step = 1, unit = '', defaultValue, getVal, onSet }) => {
        const row = document.createElement('div')
        row.className = 'dsh-cl-drawer-row'
        const lbl = document.createElement('span')
        lbl.className = 'dsh-cl-drawer-row-label'
        lbl.textContent = label

        const ctrl = document.createElement('div')
        ctrl.className = 'dsh-cl-cfg-ctrl'
        ctrl.style.gap = '5px'

        const input = document.createElement('input')
        input.type = 'range'
        input.className = 'dsh-cl-drawer-range'
        input.min = String(min)
        input.max = String(max)
        input.step = String(step)

        const valEl = document.createElement('span')
        valEl.className = 'dsh-cl-drawer-val'

        const resetBtn = document.createElement('button')
        resetBtn.type = 'button'
        resetBtn.className = 'dsh-cl-cfg-reset-mini'
        resetBtn.title = `恢复默认 (${defaultValue}${unit})`
        resetBtn.textContent = '↺'

        input.addEventListener('input', () => {
          const n = Number(input.value)
          valEl.textContent = `${n}${unit}`
          onSet(n)
        })
        resetBtn.addEventListener('click', () => onSet(defaultValue))

        syncFns.push((cfg) => {
          const v = getVal(cfg)
          if (document.activeElement !== input) input.value = String(v)
          valEl.textContent = `${v}${unit}`
          resetBtn.disabled = v === defaultValue
        })

        ctrl.append(input, valEl, resetBtn)
        row.append(lbl, ctrl)
        parent.append(row)
      }

      const addSegRow = (parent, { label, options, getVal, onSet }) => {
        const row = document.createElement('div')
        row.className = 'dsh-cl-drawer-row'
        const lbl = document.createElement('span')
        lbl.className = 'dsh-cl-drawer-row-label'
        lbl.textContent = label

        const seg = document.createElement('div')
        seg.className = 'dsh-cl-cfg-seg'
        const btns = options.map(([val, text]) => {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'dsh-cl-cfg-seg-btn'
          b.textContent = text
          b.addEventListener('click', () => onSet(val))
          seg.append(b)
          return { val, b }
        })
        syncFns.push((cfg) => {
          const cur = getVal(cfg)
          for (const item of btns) {
            item.b.classList.toggle('dsh-cl-cfg-seg-btn-active', item.val === cur)
          }
        })
        row.append(lbl, seg)
        parent.append(row)
      }

      const addColorRow = (parent, { label, defaultValue, getVal, onSet }) => {
        const row = document.createElement('div')
        row.className = 'dsh-cl-drawer-row'
        const lbl = document.createElement('span')
        lbl.className = 'dsh-cl-drawer-row-label'
        lbl.textContent = label

        const ctrl = document.createElement('div')
        ctrl.className = 'dsh-cl-cfg-ctrl'
        ctrl.style.gap = '5px'

        const swatch = document.createElement('input')
        swatch.type = 'color'
        swatch.className = 'dsh-cl-cfg-color-swatch'

        const hexInput = document.createElement('input')
        hexInput.type = 'text'
        hexInput.className = 'dsh-cl-cfg-hex'
        hexInput.maxLength = 7
        hexInput.spellcheck = false

        const resetBtn = document.createElement('button')
        resetBtn.type = 'button'
        resetBtn.className = 'dsh-cl-cfg-reset-mini'
        resetBtn.title = `恢复默认 (${defaultValue})`
        resetBtn.textContent = '↺'

        swatch.addEventListener('input', () => {
          const v = swatch.value.toLowerCase()
          hexInput.value = v
          onSet(v)
        })
        hexInput.addEventListener('input', () => {
          const next = hexInput.value.trim()
          if (HEX_COLOR_RE.test(next)) {
            const lower = next.toLowerCase()
            swatch.value = lower
            onSet(lower)
          }
        })
        hexInput.addEventListener('blur', () => {
          if (!HEX_COLOR_RE.test(hexInput.value.trim())) {
            hexInput.value = getVal(configStore.get())
          }
        })
        resetBtn.addEventListener('click', () => onSet(defaultValue))

        syncFns.push((cfg) => {
          const v = getVal(cfg)
          if (document.activeElement !== swatch) swatch.value = v
          if (document.activeElement !== hexInput) hexInput.value = v
          resetBtn.disabled = v.toLowerCase() === defaultValue.toLowerCase()
        })

        ctrl.append(swatch, hexInput, resetBtn)
        row.append(lbl, ctrl)
        parent.append(row)
      }

      const syncAll = (cfg) => {
        for (const fn of syncFns) {
          try { fn(cfg) } catch {}
        }
      }

      const close = () => {
        if (unsubConfig) { unsubConfig(); unsubConfig = null }
        if (dragCleanup) { dragCleanup(); dragCleanup = null }
        if (keyListener) { window.removeEventListener('keydown', keyListener, true); keyListener = null }
        if (rootEl) { rootEl.remove(); rootEl = null }
        syncFns = []
        collapsed = false
      }

      const open = () => {
        if (typeof onSwitchToChat === 'function') {
          try { onSwitchToChat() } catch {}
        }
        if (rootEl) {
          collapsed = false
          rootEl.classList.remove('dsh-cl-drawer-collapsed')
          const bar = rootEl.querySelector('.dsh-cl-drawer-bar')
          const body = rootEl.querySelector('.dsh-cl-drawer-body')
          const toggle = rootEl.querySelector('.dsh-cl-drawer-head-btns .dsh-cl-drawer-icon-btn')
          if (bar) bar.style.display = 'flex'
          if (body) body.style.display = 'flex'
          if (toggle) toggle.textContent = '—'
          return
        }

        syncFns = []
        collapsed = false
        const drawer = document.createElement('aside')
        drawer.className = 'dsh-cl-drawer'
        drawer.setAttribute('aria-label', '外观实时调参抽屉')

        // Header (draggable)
        const head = document.createElement('div')
        head.className = 'dsh-cl-drawer-head'
        const titleWrap = document.createElement('div')
        titleWrap.className = 'dsh-cl-drawer-title-wrap'
        const h4 = document.createElement('h4')
        h4.className = 'dsh-cl-drawer-title'
        h4.textContent = '外观实时调参'
        const badge = document.createElement('span')
        badge.className = 'dsh-cl-drawer-badge'
        badge.textContent = '实时生效'
        titleWrap.append(h4, badge)

        const headBtns = document.createElement('div')
        headBtns.className = 'dsh-cl-drawer-head-btns'
        const toggleBtn = document.createElement('button')
        toggleBtn.type = 'button'
        toggleBtn.className = 'dsh-cl-drawer-icon-btn'
        toggleBtn.title = '收起 / 展开'
        toggleBtn.textContent = '—'

        const closeBtn = document.createElement('button')
        closeBtn.type = 'button'
        closeBtn.className = 'dsh-cl-drawer-icon-btn'
        closeBtn.title = '关闭 (Esc)'
        closeBtn.textContent = '✕'

        headBtns.append(toggleBtn, closeBtn)
        head.append(titleWrap, headBtns)

        // Dragging support on header
        let dragState = null
        head.addEventListener('mousedown', (e) => {
          if (e.button !== 0 || e.target.closest('button')) return
          const rect = drawer.getBoundingClientRect()
          dragState = {
            startX: e.clientX,
            startY: e.clientY,
            origLeft: rect.left,
            origTop: rect.top,
          }
          drawer.style.right = 'auto'
          drawer.style.left = `${rect.left}px`
          drawer.style.top = `${rect.top}px`
          const onMove = (me) => {
            if (!dragState) return
            const dx = me.clientX - dragState.startX
            const dy = me.clientY - dragState.startY
            const maxLeft = Math.max(8, window.innerWidth - drawer.offsetWidth - 8)
            const maxTop = Math.max(8, window.innerHeight - 48)
            const nextLeft = Math.min(maxLeft, Math.max(8, dragState.origLeft + dx))
            const nextTop = Math.min(maxTop, Math.max(8, dragState.origTop + dy))
            drawer.style.left = `${nextLeft}px`
            drawer.style.top = `${nextTop}px`
          }
          const onUp = () => {
            dragState = null
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
            if (dragCleanup === onUp) dragCleanup = null
          }
          if (dragCleanup) dragCleanup()
          dragCleanup = onUp
          window.addEventListener('mousemove', onMove)
          window.addEventListener('mouseup', onUp)
        })

        // Top quick bar: master switch + presets + reset appearance
        const bar = document.createElement('div')
        bar.className = 'dsh-cl-drawer-bar'

        const masterWrap = document.createElement('div')
        masterWrap.className = 'dsh-cl-cfg-ctrl'
        const masterLabel = document.createElement('span')
        masterLabel.style.fontSize = '12px'
        masterLabel.style.fontWeight = '500'
        masterLabel.textContent = '自定义外观'
        const masterSw = makeSwitch('启用自定义外观', (c) => c.appearance.enabled, (v) => patchAppearance({ enabled: v }, true))
        masterWrap.append(masterLabel, masterSw)

        const presetWrap = document.createElement('div')
        presetWrap.className = 'dsh-cl-cfg-toolbar-group'
        presetWrap.style.gap = '4px'
        const resetApBtn = document.createElement('button')
        resetApBtn.type = 'button'
        resetApBtn.className = 'dsh-cl-cfg-btn'
        resetApBtn.style.height = '24px'
        resetApBtn.style.padding = '0 10px'
        resetApBtn.title = '恢复 ChatGPT 暖灰默认外观参数'
        resetApBtn.textContent = '恢复默认暖灰'
        resetApBtn.addEventListener('click', () => {
          configStore.update((prev) => ({
            ...prev,
            appearance: createDefaultConfig().appearance,
          }), { immediate: true })
          showNoticeToast('外观参数已恢复默认暖灰', { durationMs: 2000 })
        })
        presetWrap.append(resetApBtn)
        bar.append(masterWrap, presetWrap)

        // Scroll body containing the 3 fine-tuning modules
        const body = document.createElement('div')
        body.className = 'dsh-cl-drawer-body'

        const dLa = DEFAULTS.appearance.layout
        const dTy = DEFAULTS.appearance.typography
        const dCo = DEFAULTS.appearance.colors

        // Module 1: Spacing & Layout
        const secSpacing = makeSection('段落与排版间距', {
          defaultOpen: true,
          getDisabled: (c) => !c.appearance.enabled,
        })
        addRangeRow(secSpacing.body, { label: '段落上间距', min: 2, max: 44, unit: 'px', defaultValue: dLa.paragraphTop, getVal: (c) => c.appearance.layout.paragraphTop, onSet: (v) => patchLayout({ paragraphTop: v }) })
        addRangeRow(secSpacing.body, { label: '段落下间距', min: 0, max: 28, unit: 'px', defaultValue: dLa.paragraphBottom, getVal: (c) => c.appearance.layout.paragraphBottom, onSet: (v) => patchLayout({ paragraphBottom: v }) })
        addRangeRow(secSpacing.body, { label: '标题上间距', min: 6, max: 48, unit: 'px', defaultValue: dLa.headingTop, getVal: (c) => c.appearance.layout.headingTop, onSet: (v) => patchLayout({ headingTop: v }) })
        addRangeRow(secSpacing.body, { label: '标题下间距', min: 0, max: 28, unit: 'px', defaultValue: dLa.headingBottom, getVal: (c) => c.appearance.layout.headingBottom, onSet: (v) => patchLayout({ headingBottom: v }) })
        addRangeRow(secSpacing.body, { label: '列表缩进距离', min: 14, max: 52, unit: 'px', defaultValue: dLa.listIndent, getVal: (c) => c.appearance.layout.listIndent, onSet: (v) => patchLayout({ listIndent: v }) })

        // Module 2: Typography (bubble width fixed at 60%, bubble & composer radius fixed at 22px)
        const secTypo = makeSection('文字大小与字重', {
          defaultOpen: true,
          getDisabled: (c) => !c.appearance.enabled,
        })
        addRangeRow(secTypo.body, { label: '回答正文字号', min: 13, max: 28, unit: 'px', defaultValue: dTy.answerFontSize, getVal: (c) => c.appearance.typography.answerFontSize, onSet: (v) => patchTypography({ answerFontSize: v }) })
        addRangeRow(secTypo.body, { label: '回答行高倍数', min: 1.25, max: 2.2, step: 0.05, unit: '×', defaultValue: dTy.answerLineHeight, getVal: (c) => c.appearance.typography.answerLineHeight, onSet: (v) => patchTypography({ answerLineHeight: v }) })
        addSegRow(secTypo.body, {
          label: '正文字重',
          options: [[400, '400'], [430, '430'], [500, '500']],
          getVal: (c) => c.appearance.typography.answerFontWeight,
          onSet: (v) => patchTypography({ answerFontWeight: v }),
        })
        addRangeRow(secTypo.body, { label: '提问气泡字号', min: 12, max: 26, unit: 'px', defaultValue: dTy.promptFontSize, getVal: (c) => c.appearance.typography.promptFontSize, onSet: (v) => patchTypography({ promptFontSize: v }) })
        addRangeRow(secTypo.body, { label: '输入框字号', min: 12, max: 24, unit: 'px', defaultValue: dTy.composerFontSize, getVal: (c) => c.appearance.typography.composerFontSize, onSet: (v) => patchTypography({ composerFontSize: v }) })
        addRangeRow(secTypo.body, { label: '侧栏会话字号', min: 11, max: 18, unit: 'px', defaultValue: dTy.sidebarItemFontSize, getVal: (c) => c.appearance.typography.sidebarItemFontSize, onSet: (v) => patchTypography({ sidebarItemFontSize: v }) })

        // Module 3: Light-mode Colors
        const colorSw = makeSwitch('启用浅色配色自定义', (c) => c.appearance.colors.enabled, (v) => patchColors({ enabled: v }))
        const secColors = makeSection('浅色模式各模块配色', {
          defaultOpen: true,
          rightEl: colorSw,
          getDisabled: (c) => !c.appearance.enabled || !c.appearance.colors.enabled,
        })
        addColorRow(secColors.body, { label: '主对话区背景', defaultValue: dCo.bgBase, getVal: (c) => c.appearance.colors.bgBase, onSet: (v) => patchColors({ bgBase: v }) })
        addColorRow(secColors.body, { label: '左侧边栏背景', defaultValue: dCo.bgSidebar, getVal: (c) => c.appearance.colors.bgSidebar, onSet: (v) => patchColors({ bgSidebar: v }) })
        addColorRow(secColors.body, { label: '提问气泡背景', defaultValue: dCo.bgBubble, getVal: (c) => c.appearance.colors.bgBubble, onSet: (v) => patchColors({ bgBubble: v }) })
        addColorRow(secColors.body, { label: '底部输入框背景', defaultValue: dCo.bgComposer, getVal: (c) => c.appearance.colors.bgComposer, onSet: (v) => patchColors({ bgComposer: v }) })
        addColorRow(secColors.body, { label: '次级卡片 / 工具区', defaultValue: dCo.bgLayer1, getVal: (c) => c.appearance.colors.bgLayer1, onSet: (v) => patchColors({ bgLayer1: v }) })
        addColorRow(secColors.body, { label: '弹窗与右键菜单', defaultValue: dCo.bgOverlay, getVal: (c) => c.appearance.colors.bgOverlay, onSet: (v) => patchColors({ bgOverlay: v }) })
        addColorRow(secColors.body, { label: '代码块底色', defaultValue: dCo.bgCode, getVal: (c) => c.appearance.colors.bgCode, onSet: (v) => patchColors({ bgCode: v }) })
        addColorRow(secColors.body, { label: '主文字颜色', defaultValue: dCo.textPrimary, getVal: (c) => c.appearance.colors.textPrimary, onSet: (v) => patchColors({ textPrimary: v }) })
        addColorRow(secColors.body, { label: '强调色与高亮', defaultValue: dCo.accent, getVal: (c) => c.appearance.colors.accent, onSet: (v) => patchColors({ accent: v }) })

        body.append(secSpacing.sec, secTypo.sec, secColors.sec)
        drawer.append(head, bar, body)

        toggleBtn.addEventListener('click', () => {
          collapsed = !collapsed
          drawer.classList.toggle('dsh-cl-drawer-collapsed', collapsed)
          bar.style.display = collapsed ? 'none' : 'flex'
          body.style.display = collapsed ? 'none' : 'flex'
          toggleBtn.textContent = collapsed ? '+' : '—'
        })
        closeBtn.addEventListener('click', close)

        keyListener = (e) => {
          if (e.key === 'Escape' && rootEl && !document.querySelector('.dsh-cl-confirm-backdrop')) {
            close()
          }
        }
        window.addEventListener('keydown', keyListener, true)

        document.body.append(drawer)
        rootEl = drawer
        syncAll(configStore.getSnapshot())
        unsubConfig = configStore.subscribe(syncAll)
      }

      return {
        open,
        close,
        isOpen: () => Boolean(rootEl),
        dispose: close,
      }
    }

    // ── Plugin Settings Page UI (mounted ONLY in plugins.bundle.config) ─────
    function createSettingsPanelComponent(configStore, drawerController) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect, useRef } = React

      function Switch({ checked, onChange, label }) {
        return h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': checked ? 'true' : 'false',
          'aria-label': label,
          className: 'dsh-cl-cfg-switch',
          onClick: () => onChange(!checked),
        }, h('span', { className: 'dsh-cl-cfg-switch-thumb' }))
      }

      function ToggleRow({ label, hint, checked, onChange }) {
        return h('div', { className: 'dsh-cl-cfg-row' },
          h('div', { className: 'dsh-cl-cfg-label-col' },
            h('span', { className: 'dsh-cl-cfg-label' }, label),
            hint ? h('span', { className: 'dsh-cl-cfg-hint' }, hint) : null,
          ),
          h('div', { className: 'dsh-cl-cfg-ctrl' },
            h(Switch, { checked, onChange, label }),
          ),
        )
      }

      return function ChatGptLookSettingsPanel() {
        const [cfg, setCfg] = useState(() => configStore.getSnapshot())
        const [saveInfo, setSaveInfo] = useState(() => configStore.getSaveStatus())
        const [handoffTplOpen, setHandoffTplOpen] = useState(false)
        const [handoffTplTab, setHandoffTplTab] = useState('creative')
        const [tplDraft, setTplDraft] = useState(null)
        const fileInputRef = useRef(null)

        useEffect(() => {
          const u1 = configStore.subscribe((next) => setCfg(next))
          const u2 = configStore.subscribeStatus((st) => setSaveInfo(st))
          return () => { u1(); u2() }
        }, [])

        const patchFeatures = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            features: { ...prev.features, ...patch },
          }), { immediate })
        }

        const patchHandoff = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            handoff: { ...prev.handoff, ...patch },
          }), { immediate })
        }

        const patchHandoffTemplates = (patch, immediate = false) => {
          configStore.update((prev) => ({
            ...prev,
            handoff: {
              ...prev.handoff,
              templates: { ...(prev.handoff && prev.handoff.templates), ...patch },
            },
          }), { immediate })
        }

        const handleResetHandoffTemplates = (scope) => {
          setTplDraft(null)
          if (scope === 'creative') {
            patchHandoffTemplates({
              creativeExtract: DEFAULT_HANDOFF_TEMPLATES.creativeExtract,
              creativeWrapper: DEFAULT_HANDOFF_TEMPLATES.creativeWrapper,
            }, true)
            showNoticeToast('已恢复「创意模式」默认模板')
          } else if (scope === 'logic') {
            patchHandoffTemplates({
              logicExtract: DEFAULT_HANDOFF_TEMPLATES.logicExtract,
              logicWrapper: DEFAULT_HANDOFF_TEMPLATES.logicWrapper,
            }, true)
            showNoticeToast('已恢复「逻辑模式」默认模板')
          } else {
            patchHandoffTemplates({ ...DEFAULT_HANDOFF_TEMPLATES }, true)
            showNoticeToast('已恢复全部默认交接模板')
          }
        }

        const patchAppearance = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, ...patch },
          }), { immediate })
        }

        const handleResetAppearance = () => {
          configStore.update((prev) => ({
            ...prev,
            appearance: createDefaultConfig().appearance,
          }), { immediate: true })
          showNoticeToast('已恢复默认暖灰外观')
        }

        const handleExport = () => {
          try {
            const blob = new Blob([JSON.stringify(cfg, null, 2) + '\n'], { type: 'application/json;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'dsh-chatgpt-look-config.json'
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
            showNoticeToast('已导出插件配置文件')
          } catch (err) {
            showNoticeToast(`导出失败：${String((err && err.message) || err)}`, { error: true })
          }
        }

        const handleImportFile = (e) => {
          const file = e.target.files && e.target.files[0]
          e.target.value = ''
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => {
            try {
              const parsed = JSON.parse(String(reader.result || '{}'))
              configStore.update(parsed, { immediate: true })
              showNoticeToast('配置已导入并实时生效')
            } catch {
              showNoticeToast('导入失败：JSON 格式无效', { error: true })
            }
          }
          reader.readAsText(file, 'utf-8')
        }

        const handleResetAll = () => {
          showConfirmDialog({
            title: '恢复全部默认设置？',
            desc: '将把所有功能开关、字号间距和浅色配色恢复为 ChatGPT 暖灰默认配置（不会影响任何对话或文件）。',
            confirmLabel: '恢复默认',
            danger: false,
          }).then((ok) => {
            if (!ok) return
            configStore.update(createDefaultConfig(), { immediate: true })
            showNoticeToast('已恢复全部默认设置')
          })
        }

        const f = cfg.features
        const ho = cfg.handoff || createDefaultConfig().handoff
        const hoTpls = ho.templates || DEFAULT_HANDOFF_TEMPLATES
        const ap = cfg.appearance

        const statusLabel = saveInfo.status === 'saving'
          ? '正在保存…'
          : saveInfo.status === 'error'
            ? `保存失败：${saveInfo.error}`
            : '所有更改实时生效并自动持久化（升级 DSH 不丢失）'

        return h('div', { className: 'dsh-cl-cfg' },
          h('input', {
            ref: fileInputRef,
            type: 'file',
            accept: '.json,application/json',
            style: { display: 'none' },
            onChange: handleImportFile,
          }),

          h('div', null,
            h('span', {
              className: saveInfo.status === 'error' ? 'dsh-cl-cfg-badge dsh-cl-cfg-badge-err' : 'dsh-cl-cfg-badge',
            }, statusLabel),
          ),

          // Card 1: Flat feature toggles (15 top-level switches)
          h('div', { className: 'dsh-cl-cfg-card' },
            h('div', { className: 'dsh-cl-cfg-card-head' },
              h('div', null,
                h('h4', { className: 'dsh-cl-cfg-card-title' }, '功能增强开关'),
                h('p', { className: 'dsh-cl-cfg-card-sub' }, '每一项均可独立启停，立即生效，无需重启客户端'),
              ),
            ),
            h('div', { className: 'dsh-cl-cfg-card-body' },
              h(ToggleRow, {
                label: '隐藏「好的回答 / 有问题的回答」按钮',
                hint: '让回答底部操作栏更清爽，关闭后立刻恢复原生点赞/点踩按钮',
                checked: f.hideFeedbackButtons,
                onChange: (v) => patchFeatures({ hideFeedbackButtons: v }),
              }),
              h(ToggleRow, {
                label: '单条消息独立删除按钮（🗑️）',
                hint: '为提问气泡和回答底部添加独立删除按钮（默认带二次确认，同步从模型上下文剔除）',
                checked: f.deleteMessage,
                onChange: (v) => patchFeatures({ deleteMessage: v }),
              }),
              h(ToggleRow, {
                label: '已归档对话右键显示「彻底删除对话」',
                hint: '仅在左侧栏已归档列表中显示，带二次确认，永久删除本地对话日志与缓存（绝不删除工作区里的项目文件）',
                checked: f.archivedPurgeMenu,
                onChange: (v) => patchFeatures({ archivedPurgeMenu: v }),
              }),
              h(ToggleRow, {
                label: '对话右键显示「移动到工作区…」',
                hint: '在左侧栏任意对话的右键菜单中添加跨工作区移动入口，自动重写 cwd 并真剪切专属引用文件（保留共用文件）',
                checked: f.sessionMoveMenu,
                onChange: (v) => patchFeatures({ sessionMoveMenu: v }),
              }),
              h(ToggleRow, {
                label: '对话右键显示「交接并开新对话…」',
                hint: '由老对话按创意/逻辑双模式本人提炼完整交接卡，在当前工作区新建干净对话发送（支持工作区完整原档 .md 留存与自动归档旧对话）',
                checked: f.sessionHandoffMenu,
                onChange: (v) => patchFeatures({ sessionHandoffMenu: v }),
              }),
              h(ToggleRow, {
                label: '侧栏顶部导航仅保留「插件」',
                hint: '隐藏左侧栏顶部的插件市场、自动化等入口及「更多」按钮，重启后也不再出现',
                checked: f.sidebarPluginsOnly,
                onChange: (v) => patchFeatures({ sidebarPluginsOnly: v }),
              }),
              h(ToggleRow, {
                label: '插件页面「已安装」分组置顶',
                hint: '将插件页三大分组顺序调整为：已安装 → 实验性插件 → 内置插件配置',
                checked: f.reorderPluginGroups,
                onChange: (v) => patchFeatures({ reorderPluginGroups: v }),
              }),
              h(ToggleRow, {
                label: '超长提问气泡自动折叠（显示更多 / 收起）',
                hint: '发送大段文本后自动折叠气泡并在左下角显示「显示更多 ∨」，点击即可完全展开或收起',
                checked: f.collapseLongPrompt,
                onChange: (v) => patchFeatures({ collapseLongPrompt: v }),
              }),
              h(ToggleRow, {
                label: '粘贴超长文本自动提示转为 .txt 附件（> 3,000 字）',
                hint: '在输入框粘贴超长文本/聊天记录时弹窗一键转为 .txt 文件卡片防霸屏，点击卡片可随时预览或编辑',
                checked: f.longPasteToFile,
                onChange: (v) => patchFeatures({ longPasteToFile: v }),
              }),
              h(ToggleRow, {
                label: '正文文稿框 / 邮件框（含划词提出修改要求）',
                hint: '将 doc / email / text 块渲染为 ChatGPT 风格富文本卡片，支持右上角一键复制与划选文字「提出修改要求」',
                checked: f.writingBlock,
                onChange: (v) => patchFeatures({ writingBlock: v }),
              }),
              h(ToggleRow, {
                label: '代码块自动换行切换与超长折叠',
                hint: '为普通代码块顶栏添加「换行」与超长代码「折叠/展开」按钮，长行与长代码不再刷屏',
                checked: f.codeBlockEnhance,
                onChange: (v) => patchFeatures({ codeBlockEnhance: v }),
              }),
              h(ToggleRow, {
                label: '当前对话主页面内搜索（Ctrl + F）',
                hint: '按 Ctrl+F 弹出右上角查找条并高亮跳转（自动展开已折叠块，焦点在右侧代码预览器内时自动放行）',
                checked: f.inChatSearch,
                onChange: (v) => patchFeatures({ inChatSearch: v }),
              }),
              h(ToggleRow, {
                label: '提问气泡原位编辑并重新发送（✏️）',
                hint: '点击提问下方铅笔图标即可原地修改文本，发送后自动隐藏并从上下文剔除该轮及之后旧回复并重新生成',
                checked: f.editPrompt,
                onChange: (v) => patchFeatures({ editPrompt: v }),
              }),
              h(ToggleRow, {
                label: '划词多条批注（并排「引用文本 | 批注」）',
                hint: '输入框与已发送提问栏统一折叠为「N 条批注」胶囊（悬停弹浮窗二次编辑/跳转高亮）；原生蓝色引用在输入框与提问栏均支持点击跳回原文精准高亮',
                checked: f.selectionComments,
                onChange: (v) => patchFeatures({ selectionComments: v }),
              }),
              h(ToggleRow, {
                label: '图片查看增强器',
                hint: 'AI 多图横排卡片网格与透明底保护；对话内图片及输入框粘贴缩略图点击均支持滚轮缩放、方向键切图、7合1标注/精细橡皮擦（输入框草稿图支持一键原位替换缩略图）',
                checked: f.imageViewerEnhance,
                onChange: (v) => patchFeatures({ imageViewerEnhance: v }),
              }),
            ),
          ),

          // Card 2: Session Handoff Mode, Archive & Custom Prompt Templates
          h('div', { className: 'dsh-cl-cfg-card' },
            h('div', { className: 'dsh-cl-cfg-card-head' },
              h('div', null,
                h('h4', { className: 'dsh-cl-cfg-card-title' }, '会话交接与 Prompt 模板'),
                h('p', { className: 'dsh-cl-cfg-card-sub' }, '配置默认交接模式、完整历史原档留存及创意/逻辑双模式提炼与接棒指令（支持跨设备同步）'),
              ),
              h('div', { className: 'dsh-cl-cfg-ctrl' },
                h('button', {
                  type: 'button',
                  className: 'dsh-cl-cfg-btn',
                  onClick: () => {
                    setTplDraft(null)
                    setHandoffTplOpen((v) => !v)
                  },
                }, handoffTplOpen ? '收起模板编辑 ▴' : '编辑 Prompt 模板 ▾'),
              ),
            ),
            h('div', { className: 'dsh-cl-cfg-card-body' },
              h('div', { className: 'dsh-cl-cfg-row' },
                h('div', { className: 'dsh-cl-cfg-label-col' },
                  h('span', { className: 'dsh-cl-cfg-label' }, '默认交接模式'),
                  h('span', { className: 'dsh-cl-cfg-hint' }, '与交接弹窗保持同步，自动记住你上次切换的模式'),
                ),
                h('div', { className: 'dsh-cl-tpl-tab-group' },
                  h('button', {
                    type: 'button',
                    className: ho.mode === 'creative' ? 'dsh-cl-tpl-tab is-active' : 'dsh-cl-tpl-tab',
                    onClick: () => patchHandoff({ mode: 'creative' }, true),
                  }, '🎨 创意模式'),
                  h('button', {
                    type: 'button',
                    className: ho.mode !== 'creative' ? 'dsh-cl-tpl-tab is-active' : 'dsh-cl-tpl-tab',
                    onClick: () => patchHandoff({ mode: 'logic' }, true),
                  }, '⚙️ 逻辑模式'),
                ),
              ),
              h(ToggleRow, {
                label: '交接时备份纯文字完整记录 (.md)',
                hint: '保存在当前工作区 .dsh-handoff-archive/ 子目录（不含图片本体，体积很小）；新对话平时不读，仅你要求时按需回查',
                checked: ho.saveArchiveMd !== false,
                onChange: (v) => patchHandoff({ saveArchiveMd: v }, true),
              }),
              handoffTplOpen
                ? h('div', { className: 'dsh-cl-tpl-box' },
                  h('div', { className: 'dsh-cl-tpl-tabs' },
                    h('div', { className: 'dsh-cl-tpl-tab-group' },
                      h('button', {
                        type: 'button',
                        className: handoffTplTab === 'creative' ? 'dsh-cl-tpl-tab is-active' : 'dsh-cl-tpl-tab',
                        onClick: () => { setTplDraft(null); setHandoffTplTab('creative') },
                      }, '🎨 创意模式模板'),
                      h('button', {
                        type: 'button',
                        className: handoffTplTab === 'logic' ? 'dsh-cl-tpl-tab is-active' : 'dsh-cl-tpl-tab',
                        onClick: () => { setTplDraft(null); setHandoffTplTab('logic') },
                      }, '⚙️ 逻辑模式模板'),
                    ),
                    h('div', { className: 'dsh-cl-cfg-toolbar-group' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-cl-cfg-btn',
                        onClick: () => handleResetHandoffTemplates(handoffTplTab),
                      }, '恢复本模式默认'),
                      h('button', {
                        type: 'button',
                        className: 'dsh-cl-cfg-btn',
                        onClick: () => handleResetHandoffTemplates('all'),
                      }, '恢复全部默认'),
                    ),
                  ),
                  h('div', { className: 'dsh-cl-tpl-field' },
                    h('span', { className: 'dsh-cl-tpl-label' },
                      handoffTplTab === 'creative' ? '1. 旧窗口提取指令（创意模式）' : '1. 旧窗口提取指令（逻辑模式）',
                    ),
                    h('span', { className: 'dsh-cl-tpl-hint' }, '交接时自动发给当前老对话执行，要求其基于完整上下文提炼交接卡正文'),
                    h('textarea', {
                      className: 'dsh-cl-tpl-textarea',
                      rows: 10,
                      value: (() => {
                        const key = handoffTplTab === 'creative' ? 'creativeExtract' : 'logicExtract'
                        return tplDraft && tplDraft.key === key ? tplDraft.val : hoTpls[key]
                      })(),
                      onChange: (e) => {
                        const key = handoffTplTab === 'creative' ? 'creativeExtract' : 'logicExtract'
                        const val = e.target.value
                        setTplDraft({ key, val })
                        if (val.trim()) patchHandoffTemplates({ [key]: val }, false)
                      },
                      onBlur: (e) => {
                        const key = handoffTplTab === 'creative' ? 'creativeExtract' : 'logicExtract'
                        const val = e.target.value
                        setTplDraft(null)
                        if (val.trim()) {
                          patchHandoffTemplates({ [key]: val }, true)
                        } else {
                          patchHandoffTemplates({ [key]: DEFAULT_HANDOFF_TEMPLATES[key] }, true)
                          showNoticeToast('模板为空，已自动还原默认值', { durationMs: 2200 })
                        }
                      },
                    }),
                  ),
                  h('div', { className: 'dsh-cl-tpl-field' },
                    h('span', { className: 'dsh-cl-tpl-label' },
                      handoffTplTab === 'creative' ? '2. 新窗口接棒外框（创意模式）' : '2. 新窗口接棒外框（逻辑模式）',
                    ),
                    h('span', { className: 'dsh-cl-tpl-hint' }, '拼在交接卡正文顶部发给新对话；支持占位符 {{交接卡正文}}（清空失焦后将自动还原默认值）'),
                    h('textarea', {
                      className: 'dsh-cl-tpl-textarea',
                      rows: 6,
                      value: (() => {
                        const key = handoffTplTab === 'creative' ? 'creativeWrapper' : 'logicWrapper'
                        return tplDraft && tplDraft.key === key ? tplDraft.val : hoTpls[key]
                      })(),
                      onChange: (e) => {
                        const key = handoffTplTab === 'creative' ? 'creativeWrapper' : 'logicWrapper'
                        const val = e.target.value
                        setTplDraft({ key, val })
                        if (val.trim()) patchHandoffTemplates({ [key]: val }, false)
                      },
                      onBlur: (e) => {
                        const key = handoffTplTab === 'creative' ? 'creativeWrapper' : 'logicWrapper'
                        const val = e.target.value
                        setTplDraft(null)
                        if (val.trim()) {
                          patchHandoffTemplates({ [key]: val }, true)
                        } else {
                          patchHandoffTemplates({ [key]: DEFAULT_HANDOFF_TEMPLATES[key] }, true)
                          showNoticeToast('模板为空，已自动还原默认值', { durationMs: 2200 })
                        }
                      },
                    }),
                  ),
                )
                : null,
            ),
          ),

          // Card 3: Compact Appearance & Theme launcher card (live floating drawer is the default tuning UX)
          h('div', { className: 'dsh-cl-cfg-card' },
            h('div', { className: 'dsh-cl-cfg-card-head' },
              h('div', null,
                h('h4', { className: 'dsh-cl-cfg-card-title' }, '外观与表格美化'),
                h('p', { className: 'dsh-cl-cfg-card-sub' }, '字号、段落间距、卡片式表格与浅色暖灰配色统一在主对话页右侧悬浮抽屉中实时调参预览（气泡宽固定 60%、圆角 22px；对话宽度使用 DSH 原生边缘拖拽）'),
              ),
              h('div', { className: 'dsh-cl-cfg-ctrl' },
                h(Switch, {
                  checked: ap.enabled,
                  onChange: (v) => patchAppearance({ enabled: v }, true),
                  label: '启用自定义外观',
                }),
              ),
            ),
            h('div', { className: 'dsh-cl-cfg-card-body' },
              h('div', { className: 'dsh-cl-cfg-row' },
                h('div', { className: 'dsh-cl-cfg-label-col' },
                  h('span', { className: 'dsh-cl-cfg-label' }, '主屏实时调参（推荐）'),
                  h('span', { className: 'dsh-cl-cfg-hint' }, '自动切回主对话页面并在右侧展开窄条悬浮面板，拖动滑块与色块时即时看到真实对话变化'),
                ),
                h('div', { className: 'dsh-cl-cfg-toolbar-group' },
                  h('button', {
                    type: 'button',
                    className: 'dsh-cl-cfg-btn-primary',
                    onClick: () => drawerController.open(),
                  }, '调参并实时预览'),
                  h('button', {
                    type: 'button',
                    className: 'dsh-cl-cfg-btn',
                    onClick: handleResetAppearance,
                  }, '恢复暖灰默认'),
                ),
              ),
              h('div', { className: 'dsh-cl-cfg-row' },
                h('div', { className: 'dsh-cl-cfg-label-col' },
                  h('span', { className: 'dsh-cl-cfg-label' }, '配置备份与重置'),
                  h('span', { className: 'dsh-cl-cfg-hint' }, '导出或导入全部开关与外观配置 JSON，或恢复全部默认项'),
                ),
                h('div', { className: 'dsh-cl-cfg-toolbar-group' },
                  h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: handleExport }, '导出 JSON'),
                  h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: () => fileInputRef.current?.click() }, '导入 JSON'),
                  h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: handleResetAll }, '恢复默认'),
                ),
              ),
            ),
          ),
        )
      }
    }

    return {
      apply(ctx) {
        const servicesRef = { current: null }
        const fileUploadRef = { current: null }
        const promptHookRef = { current: null }
        const annotateBridgeRef = { current: null }
        const actionsBridgeRef = { current: null }
        const layoutRef = { current: null }
        const configStore = createConfigStore()

        releaseLegacyWidthOwnership()

        const drawerController = createAppearanceDrawerController(configStore, () => {
          try {
            if (layoutRef.current && typeof layoutRef.current.selectPanel === 'function') {
              layoutRef.current.selectPanel(null)
            }
          } catch {}
        })

        ctx.effect(() => {
          configStore.syncFromHost()
          return () => {
            drawerController.dispose()
            configStore.dispose()
          }
        }, `${PLUGIN_ID}: config store & appearance drawer lifecycle`)

        // Layout service bridge (for switching back to main conversation screen from Settings)
        ctx.inject(['layout'], (layoutCtx) => {
          layoutRef.current = layoutCtx.layout
          layoutCtx.effect(() => () => { layoutRef.current = null }, `${PLUGIN_ID}: layout bridge`)
        })

        // Split static base stylesheet (injected once) & lightweight dynamic stylesheet
        ctx.effect(() => {
          const baseTag = document.createElement('style')
          baseTag.dataset.plugin = PLUGIN_ID
          baseTag.dataset.pluginCss = `${PLUGIN_ID}/base.css`
          baseTag.textContent = BASE_PLUGIN_CSS
          document.head.appendChild(baseTag)

          const dynTag = document.createElement('style')
          dynTag.dataset.plugin = PLUGIN_ID
          dynTag.dataset.pluginCss = `${PLUGIN_ID}/layout.css`
          let lastCss = ''
          const applyStyle = (cfg) => {
            const nextCss = buildRuntimeCss(cfg)
            if (nextCss === lastCss) return
            lastCss = nextCss
            dynTag.textContent = nextCss
          }
          applyStyle(configStore.getSnapshot())
          document.head.appendChild(dynTag)
          const unsub = configStore.subscribe(applyStyle)
          return () => {
            unsub()
            dynTag.remove()
            baseTag.remove()
          }
        }, `${PLUGIN_ID}: static & dynamic stylesheets`)

        // Native open-in-app RPC bridge + lightweight SessionFace.prototype.prompt merge wrapper
        ctx.inject(['remote', 'remote.session', 'remote.workspaceFiles', 'sessions'], (child) => {
          const CORDIS_ORIGINAL = Symbol.for('cordis.original')
          const unwrapCordis = (obj) => {
            let cur = obj
            for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
              const next = cur[CORDIS_ORIGINAL]
              if (!next || next === cur) break
              cur = next
            }
            return cur
          }

          let restoreFacePrompt = null
          let faceHookInstalled = false

          const installFaceHook = (face) => {
            if (faceHookInstalled || !face || typeof face !== 'object') return faceHookInstalled
            try {
              const rawFace = unwrapCordis(face)
              const proto = Object.getPrototypeOf(rawFace)
              if (!proto || typeof proto.prompt !== 'function') return false
              if (proto.prompt.__dshClWrapped) {
                faceHookInstalled = true
                return true
              }
              const origProtoPrompt = proto.prompt
              const wrappedProtoPrompt = async function dshClWrappedPrompt(content, mode, signal, requestId) {
                const hook = promptHookRef.current
                const sid = this && typeof this.sessionId === 'string' ? this.sessionId : ''
                let merged = null
                if (hook && sid) {
                  try { merged = hook.merge(sid, content) } catch {}
                }
                const nextContent = merged ? merged.content : content
                const res = await origProtoPrompt.call(this, nextContent, mode, signal, requestId)
                if (merged && res && res.ok !== false) {
                  try { merged.commit() } catch {}
                }
                return res
              }
              wrappedProtoPrompt.__dshClWrapped = true
              proto.prompt = wrappedProtoPrompt
              faceHookInstalled = true
              restoreFacePrompt = () => {
                try {
                  if (proto.prompt === wrappedProtoPrompt) proto.prompt = origProtoPrompt
                } catch {}
                faceHookInstalled = false
              }
              return true
            } catch (err) {
              console.warn(`[${PLUGIN_ID}] installFaceHook skipped:`, err)
              return false
            }
          }

          const tryScanExistingFaces = () => {
            if (faceHookInstalled) return
            try {
              const rawSessions = unwrapCordis(child.sessions)
              const mgr = rawSessions && unwrapCordis(rawSessions.manager)
              const pools = [mgr && mgr.sessions, mgr && mgr.entries, mgr && mgr.instances, rawSessions && rawSessions.scopes]
              for (const pool of pools) {
                if (!pool || typeof pool.values !== 'function') continue
                for (const entry of pool.values()) {
                  const candidate = entry && (entry.session || (entry.binding && entry.binding.session) || entry)
                  if (candidate && typeof candidate.prompt === 'function' && installFaceHook(candidate)) return
                }
              }
            } catch {}
          }

          const ensureFaceHookForSession = (sid) => {
            if (faceHookInstalled || !sid) return
            tryScanExistingFaces()
            if (faceHookInstalled) return
            try {
              child.sessions.using(sid, { source: 'controllerOperation' }, async (ref) => {
                await ref.ready
                const face = ref && ref.binding && ref.binding.session
                if (face) installFaceHook(face)
              }).catch(() => {})
            } catch {}
          }

          tryScanExistingFaces()

          servicesRef.current = {
            session: child.remote && child.remote.session,
            workspaceFiles: child.remote.workspaceFiles,
            sessions: child.sessions,
            installFaceHook,
            ensureFaceHookForSession,
          }
          child.effect(() => () => {
            if (restoreFacePrompt) restoreFacePrompt()
            servicesRef.current = null
          }, `${PLUGIN_ID}: native open-in-app bridge`)
        })

        // Optional fileUpload bridge (for F18 sending annotated composite images)
        ctx.inject(['fileUpload'], (fuCtx) => {
          fileUploadRef.current = fuCtx.fileUpload
          fuCtx.effect(() => () => { fileUploadRef.current = null }, `${PLUGIN_ID}: fileUpload bridge`)
        })

        // Feature: Low-overhead incremental flow reconciler + official action slots
        ctx.effect(() => installMessageDeleteFeature(configStore, servicesRef, actionsBridgeRef), `${PLUGIN_ID}: flow reconciler (collapse, code, tables, image grid, sent annotations, deleted hiding)`)

        const UserMessageActions = createUserMessageActionsComponent(configStore, actionsBridgeRef)
        const AssistantMessageActions = createAssistantMessageActionsComponent(configStore, actionsBridgeRef)
        if (UserMessageActions || AssistantMessageActions) {
          ctx.inject(['slots'], (slotsCtx) => {
            if (UserMessageActions) {
              slotsCtx.slots.inject('conversation.chat.user-actions', () =>
                slotsCtx.slots.register(
                  { name: 'conversation.chat.user-actions', id: `${PLUGIN_ID}.user-actions`, order: 40 },
                  UserMessageActions,
                ),
              )
            }
            if (AssistantMessageActions) {
              slotsCtx.slots.inject('conversation.chat.assistant-actions', () =>
                slotsCtx.slots.register(
                  { name: 'conversation.chat.assistant-actions', id: `${PLUGIN_ID}.assistant-actions`, order: 40 },
                  AssistantMessageActions,
                ),
              )
            }
          })
        }

        // Feature: Long paste (> 3000 chars) -> .txt attachment with click-to-preview/edit
        ctx.effect(() => installLongPasteToFileFeature(configStore), `${PLUGIN_ID}: long paste to .txt attachment`)

        // Feature: F10 In-conversation Ctrl+F search
        ctx.effect(() => installInChatSearchFeature(configStore), `${PLUGIN_ID}: in-conversation Ctrl+F search`)

        // Feature: F2+ Selection "Ask for changes" inside Writing / Email Blocks
        ctx.effect(() => installWritingBlockAskChangesFeature(configStore, servicesRef), `${PLUGIN_ID}: writing block ask-for-changes`)

        // Feature: F15 Official selection-actions "批注", numbered cards, floating badges & native send merge
        ctx.effect(() => installSelectionCommentsFeature(configStore, servicesRef, promptHookRef, annotateBridgeRef), `${PLUGIN_ID}: selection annotations`)

        const SelectionAnnotateAction = createSelectionAnnotateActionComponent(configStore, annotateBridgeRef)
        if (SelectionAnnotateAction) {
          ctx.inject(['slots'], (slotsCtx) => {
            slotsCtx.slots.inject('conversation.chat.selection-actions', () =>
              slotsCtx.slots.register(
                { name: 'conversation.chat.selection-actions', id: `${PLUGIN_ID}.annotate`, order: 50, label: '批注' },
                SelectionAnnotateAction,
              ),
            )
          })
        }

        // Feature: F18 Fullscreen Image Viewer + 7-in-1 Vector Annotator & Numbered Comments
        ctx.effect(() => installImageViewerFeature(configStore, servicesRef, fileUploadRef), `${PLUGIN_ID}: fullscreen image viewer and annotator`)

        // Feature: F2 Official FenceLayer for ChatGPT-style Writing & Email Blocks
        const WritingBlockFence = createWritingBlockFenceComponent(configStore)
        if (WritingBlockFence) {
          const WRITING_FENCE_KEYS = ['doc', 'document', 'writing', 'email', 'mail', 'text', 'txt', 'plaintext']
          ctx.inject(['slots'], (slotsCtx) => {
            slotsCtx.slots.inject('conversation.chat.markdown.fence', () => {
              const disposers = WRITING_FENCE_KEYS.map((key) =>
                slotsCtx.slots.register(
                  { name: 'conversation.chat.markdown.fence', key, id: `${PLUGIN_ID}/fence/${key}` },
                  WritingBlockFence,
                ),
              )
              return () => { for (const d of disposers.splice(0).reverse()) d() }
            })
          })
        }

        // Feature: Handoff & start fresh conversation context menu
        ctx.inject(['contextMenus', 'workspaces', 'sessions', 'uiWorkspace'], (menuCtx) => {
          menuCtx.effect(() => menuCtx.contextMenus.register({
            id: `${PLUGIN_ID}.session.handoff`,
            target: 'session',
            order: 840,
            observe: () => [menuCtx.workspaces.list, configStore],
            resolve: (target) => {
              if (!configStore.get().features.sessionHandoffMenu) return []
              const sid = target && typeof target.sessionId === 'string' ? target.sessionId : ''
              if (!sid) return []
              return [{
                id: 'handoff-new-session',
                label: '交接并开新对话…',
                icon: { key: 'workspace.newSession' },
                separatorBefore: true,
                run: async () => {
                  try {
                    const prepResp = await fetch('/api-chatgpt-look/prepare-handoff', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ sessionId: sid }),
                    })
                    const prepData = await prepResp.json().catch(() => null)
                    if (!prepResp.ok || !prepData || !prepData.ok) {
                      showNoticeToast(`读取旧对话信息失败：${(prepData && prepData.error) || `HTTP ${prepResp.status}`}`, { error: true, durationMs: 5000 })
                      return
                    }

                    await showSessionHandoffDialog({
                      sessionId: sid,
                      initialData: prepData,
                      menuCtx,
                      configStore,
                    })
                  } catch (err) {
                    console.error(`[${PLUGIN_ID}] handoff-new-session failed:`, err)
                    showNoticeToast(`交接失败：${String((err && err.message) || err)}`, { error: true, durationMs: 5200 })
                  }
                },
              }]
            },
          }), `${PLUGIN_ID}: session handoff context menu`)
        })

        // Feature: Move session to another workspace context menu
        ctx.inject(['contextMenus', 'workspaces', 'sessions'], (menuCtx) => {
          menuCtx.effect(() => menuCtx.contextMenus.register({
            id: `${PLUGIN_ID}.session.move`,
            target: 'session',
            order: 850,
            observe: () => [menuCtx.workspaces.list, configStore],
            resolve: (target) => {
              if (!configStore.get().features.sessionMoveMenu) return []
              const sid = target && typeof target.sessionId === 'string' ? target.sessionId : ''
              if (!sid) return []
              return [{
                id: 'move-session-workspace',
                label: '移动到工作区…',
                icon: { key: 'workspace.folder' },
                separatorBefore: !configStore.get().features.sessionHandoffMenu,
                run: async () => {
                  const row = menuCtx.sessions?.list?.getSnapshot?.()?.byId?.[sid]
                  const displayTitle = (row && typeof row.title === 'string' && row.title.trim())
                    ? row.title.trim()
                    : sid
                  try {
                    const wsResp = await fetch(`/api-chatgpt-look/workspaces?sessionId=${encodeURIComponent(sid)}`)
                    const wsData = await wsResp.json().catch(() => null)
                    if (!wsResp.ok || !wsData || !wsData.ok || !Array.isArray(wsData.workspaces)) {
                      showNoticeToast(`读取工作区列表失败：${(wsData && wsData.error) || `HTTP ${wsResp.status}`}`, { error: true })
                      return
                    }
                    const choice = await showMoveWorkspaceDialog({
                      sessionTitle: displayTitle,
                      workspaces: wsData.workspaces,
                    })
                    if (!choice || !choice.targetWorkspaceId) return
                    showNoticeToast(`正在移动「${displayTitle}」…`, { durationMs: 2500 })
                    const resp = await fetch('/api-chatgpt-look/move-session', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        sessionId: sid,
                        targetWorkspaceId: choice.targetWorkspaceId,
                        moveReferencedFiles: choice.moveReferencedFiles,
                      }),
                    })
                    const data = await resp.json().catch(() => null)
                    if (!resp.ok || !data || !data.ok) {
                      showNoticeToast(`移动失败：${(data && data.error) || `HTTP ${resp.status}`}`, { error: true, durationMs: 5000 })
                      return
                    }
                    // Immediately sync client workspace views and re-pull sessions.list
                    // (liveEntry.detach() on host emits api-session/removed which temporarily
                    // removes the session from sessions.list.byId until sessions.refresh() runs).
                    try {
                      if (Array.isArray(data.updatedWorkspaces) && menuCtx.workspaces && menuCtx.workspaces.list && typeof menuCtx.workspaces.list.upsertView === 'function') {
                        for (const wsView of data.updatedWorkspaces) {
                          if (wsView && wsView.workspaceId) menuCtx.workspaces.list.upsertView(wsView)
                        }
                      }
                    } catch {}
                    try {
                      if (menuCtx.sessions && typeof menuCtx.sessions.refresh === 'function') {
                        await menuCtx.sessions.refresh()
                        const byId = menuCtx.sessions.list && typeof menuCtx.sessions.list.getSnapshot === 'function'
                          ? menuCtx.sessions.list.getSnapshot()?.byId
                          : null
                        if (!byId || !byId[sid]) {
                          await new Promise((r) => setTimeout(r, 150))
                          await menuCtx.sessions.refresh()
                        }
                      }
                    } catch {}
                    const targetName = data.toWorkspace?.title || choice.targetWorkspaceId
                    const movedCnt = Number(data.movedFiles ?? data.copiedFiles ?? 0)
                    const sharedCnt = Number(data.keptSharedFiles ?? 0)
                    let fileNote = ''
                    if (movedCnt > 0 && sharedCnt > 0) {
                      fileNote = `（已移动 ${movedCnt} 个文件，${sharedCnt} 个共用文件保留原位）`
                    } else if (movedCnt > 0) {
                      fileNote = `（已移动 ${movedCnt} 个文件）`
                    } else if (sharedCnt > 0) {
                      fileNote = `（${sharedCnt} 个共用文件保留原位）`
                    }
                    const reloadNote = data.needsReload ? '，刷新/重启 DSH 后侧栏即显示在新位置' : ''
                    showNoticeToast(`已将「${displayTitle}」移动到「${targetName}」${fileNote}${reloadNote}`, { durationMs: 4200 })
                  } catch (err) {
                    console.error(`[${PLUGIN_ID}] move-session failed:`, err)
                    showNoticeToast(`移动失败：${String((err && err.message) || err)}`, { error: true, durationMs: 5000 })
                  }
                },
              }]
            },
          }), `${PLUGIN_ID}: session move to workspace menu`)
        })

        // Feature: Archived session permanent delete context menu
        ctx.inject(['contextMenus', 'workspaces', 'sessions'], (menuCtx) => {
          menuCtx.effect(() => menuCtx.contextMenus.register({
            id: `${PLUGIN_ID}.session.purge`,
            target: 'session',
            order: 900,
            observe: () => [menuCtx.workspaces.list, configStore],
            resolve: (target) => {
              if (!configStore.get().features.archivedPurgeMenu) return []
              const sid = target && typeof target.sessionId === 'string' ? target.sessionId : ''
              if (!sid) return []
              const archivedIds = menuCtx.workspaces.list.getSnapshot()?.archivedSessionIds
              if (!Array.isArray(archivedIds) || !archivedIds.includes(sid)) return []
              return [{
                id: 'purge-session',
                label: '彻底删除对话',
                icon: { key: 'workspace.delete' },
                danger: true,
                separatorBefore: true,
                run: () => {
                  const row = menuCtx.sessions?.list?.getSnapshot?.()?.byId?.[sid]
                  const displayTitle = (row && typeof row.title === 'string' && row.title.trim())
                    ? row.title.trim()
                    : sid
                  showConfirmDialog({
                    title: '彻底删除这条归档对话？',
                    desc: `将永久删除「${displayTitle}」的本地对话记录与缓存，无法恢复（不会删除工作区里的任何项目文件）。`,
                    confirmLabel: '彻底删除',
                    danger: true,
                  }).then(async (confirmed) => {
                    if (!confirmed) return
                    try {
                      const resp = await fetch('/api-chatgpt-look/purge-session', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ sessionId: sid }),
                      })
                      const data = await resp.json().catch(() => null)
                      if (!resp.ok || !data || !data.ok) {
                        showNoticeToast(`彻底删除失败：${(data && data.error) || `HTTP ${resp.status}`}`, { error: true })
                        return
                      }
                      try {
                        actionsBridgeRef.current?.forgetSession?.(sid)
                        const cache = loadDeletedCacheLocal()
                        if (Object.prototype.hasOwnProperty.call(cache, sid)) {
                          delete cache[sid]
                          saveDeletedCacheLocal(cache)
                        }
                      } catch {}
                      showNoticeToast(`已彻底删除「${displayTitle}」`)
                    } catch (err) {
                      console.error(`[${PLUGIN_ID}] purge-session failed:`, err)
                      showNoticeToast(`彻底删除失败：${String((err && err.message) || err)}`, { error: true })
                    }
                  })
                },
              }]
            },
          }), `${PLUGIN_ID}: archived session permanent delete menu`)
        })

        // Plugin settings UI — mounted ONLY inside "设置 → 插件 → dsh-chatgpt-look"
        const SettingsPanel = createSettingsPanelComponent(configStore, drawerController)
        if (SettingsPanel) {
          ctx.inject(['slots'], (slotsCtx) => {
            slotsCtx.slots.inject('plugins.bundle.config', () =>
              slotsCtx.slots.register(
                { name: 'plugins.bundle.config', key: PLUGIN_ID, label: 'ChatGPT 外观与增强设置' },
                SettingsPanel,
              ),
            )
          })
        }
      },
    }
  },
})
