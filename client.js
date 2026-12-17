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
    const WIDTH_PREF_KEY = 'dsh.conversation.contentWidth'
    const WIDTH_OWNED_KEY = 'dsh.chatgpt-look.widthOwned'
    const DELETED_CACHE_KEY = 'dsh.chatgpt-look.deleted.v1'
    const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

    // ── Config schema, normalization & presets ──────────────────────────────
    function createDefaultConfig() {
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

    function normalizeConfig(raw) {
      const d = createDefaultConfig()
      if (!raw || typeof raw !== 'object') return d
      const rf = raw.features && typeof raw.features === 'object' ? raw.features : {}
      const rma = rf.messageActions && typeof rf.messageActions === 'object' ? rf.messageActions : null
      const rrb = rf.restartButton && typeof rf.restartButton === 'object' ? rf.restartButton : null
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

      const restartButton = typeof rf.restartButton === 'boolean'
        ? rf.restartButton
        : rrb
          ? pickBool(rrb.enabled, d.features.restartButton)
          : d.features.restartButton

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

    const APPEARANCE_PRESETS = {
      'chatgpt-warm': {
        label: 'ChatGPT 暖灰（默认）',
        appearance: createDefaultConfig().appearance,
      },
      'eye-green': {
        label: '柔和护眼绿',
        appearance: {
          ...createDefaultConfig().appearance,
          colors: {
            enabled: true,
            bgBase: '#e6ede8',
            bgLayer1: '#edf3ef',
            bgSidebar: '#d3dfd7',
            bgBubble: '#d6e3da',
            bgComposer: '#edf3ef',
            bgOverlay: '#f2f7f3',
            bgCode: '#d8e3dc',
            textPrimary: '#1c2620',
            accent: '#347a56',
          },
        },
      },
      'dsh-native': {
        label: 'DSH 原生外观',
        appearance: {
          ...createDefaultConfig().appearance,
          enabled: false,
        },
      },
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
          if (!resp.ok || !data || !data.ok) {
            throw new Error((data && data.error) || `HTTP ${resp.status}`)
          }
          saveStatus = 'saved'
          saveError = ''
          notifyStatus()
        } catch (err) {
          saveStatus = 'error'
          saveError = String((err && err.message) || err)
          notifyStatus()
        }
      }

      const update = (updater, { immediate = false } = {}) => {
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
        try {
          const resp = await fetch('/api-chatgpt-look/config')
          const data = await resp.json().catch(() => null)
          if (disposed || !resp.ok || !data || !data.ok || !data.config) return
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

/* --- Sidebar header restart button (next to DeepSeek Harness logo) --------- */
.dsh-cl-restart-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 0 2px 0 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 7px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.68));
  cursor: pointer;
  flex: none;
  -webkit-app-region: no-drag;
  transition: color 140ms ease, background-color 140ms ease;
}

.dsh-cl-restart-btn svg {
  transition: transform 240ms ease;
}

.dsh-cl-restart-btn:hover {
  color: var(--dsw-alias-label-primary, #1b1b1b);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.07));
}

.dsh-cl-restart-btn:hover svg {
  transform: rotate(45deg);
}

.dsh-cl-restart-btn:active svg {
  transform: rotate(135deg);
}

.dsh-cl-restart-btn:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, #5e6ad2);
  outline-offset: -1px;
}

.dsh-cl-restart-btn:disabled {
  cursor: progress;
  opacity: 0.72;
}

.dsh-cl-restart-btn.dsh-cl-restart-btn-busy svg {
  animation: dsh-cl-spin 0.85s linear infinite;
}

@keyframes dsh-cl-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

[class*="collapsed"] .dsh-cl-restart-btn,
[class*="fading"] .dsh-cl-restart-btn {
  display: none !important;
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
  background: var(--dsw-alias-bg-layer1, rgba(0, 0, 0, 0.02));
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

.dsh-cl-cfg-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, rgba(0, 0, 0, 0.03));
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.1));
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

.dsh-cl-cfg-btn-active {
  border-color: var(--dsw-alias-brand-primary, #5e6ad2);
  color: var(--dsw-alias-brand-primary, #5e6ad2);
  background: rgba(94, 106, 210, 0.08);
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

.dsh-cl-cfg-card-head-clickable {
  cursor: pointer;
  user-select: none;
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

.dsh-cl-cfg-row-indent {
  padding-left: 28px;
  background: rgba(0, 0, 0, 0.015);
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

.dsh-cl-cfg-range {
  width: 136px;
  accent-color: var(--dsw-alias-brand-primary, #5e6ad2);
  cursor: pointer;
}

.dsh-cl-cfg-val {
  min-width: 52px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, inherit);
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

.dsh-cl-cfg-color-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 0;
}

.dsh-cl-cfg-color-cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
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

/* --- Composer bottom dock width slider ------------------------------------ */
.dsh-cl-width-dock {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  color: var(--dsw-alias-label-tertiary, rgba(27, 27, 27, 0.62));
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  transition: background-color 140ms ease, color 140ms ease;
}

.dsh-cl-width-dock:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.055));
  color: var(--dsw-alias-label-secondary, rgba(27, 27, 27, 0.85));
}

.dsh-cl-width-dock-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.75;
  flex-shrink: 0;
}

.dsh-cl-width-dock-range {
  width: 78px;
  height: 14px;
  margin: 0;
  padding: 0;
  accent-color: var(--dsw-alias-brand-primary, #5e6ad2);
  cursor: ew-resize;
  opacity: 0.82;
  transition: opacity 120ms ease;
}

.dsh-cl-width-dock:hover .dsh-cl-width-dock-range {
  opacity: 1;
}

.dsh-cl-width-dock-val {
  min-width: 34px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  cursor: pointer;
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
  width: min(560px, calc(100vw - 32px));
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

.dsh-cl-handoff-input,
.dsh-cl-handoff-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(27, 27, 27, 0.18));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #1b1b1b);
  font-family: var(--dsh-font-family-text, sans-serif);
  font-size: 12.5px;
  line-height: 1.5;
  resize: vertical;
}

.dsh-cl-handoff-input:focus,
.dsh-cl-handoff-textarea:focus {
  outline: 2px solid var(--dsw-focus-ring-color, #5e6ad2);
  outline-offset: -1px;
}
`

    function buildRuntimeCss(cfg) {
      const chunks = [BASE_PLUGIN_CSS]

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

      // Feature: hide sidebar footer "New version / Update" indicator & collapsed sidebar update badge
      // Scoped strictly to DesktopUpdateIndicator (has aria-disabled, no data-phase) so ConnectionIndicator is untouched.
      if (cfg.features.hideUpdateIndicator) {
        chunks.push(`
/* --- Hide sidebar footer desktop update prompt & collapsed update dot ----- */
[data-slot="sidebar.settings"] button[class*="indicator"][aria-disabled]:not([data-phase]),
[class*="settingsArea"] button[class*="indicator"][aria-disabled]:not([data-phase]),
[data-slot="sidebar.toggle.badge"] {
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

      const l = cfg.appearance.layout
      const widthActive = cfg.features.composerWidthSlider || cfg.appearance.enabled
      let widthCss = ''
      if (widthActive) {
        if (l.contentWidth === 0) {
          widthCss = `
body div:has(> [data-conversation-content]) {
  --dsh-chat-user-width: 100% !important;
  --dsh-chat-content-width: calc(100% - 32px) !important;
}
`
        } else {
          widthCss = `
body div:has(> [data-conversation-content]) {
  --dsh-chat-user-width: ${l.contentWidth}px !important;
}
`
        }
      }

      if (!cfg.appearance.enabled) {
        if (widthCss) chunks.push(`/* --- Reading Width --- */\n${widthCss}`)
        return chunks.join('\n')
      }

      const t = cfg.appearance.typography
      const c = cfg.appearance.colors

      const answerDelta = Math.max(2, Math.round(t.answerFontSize * (t.answerLineHeight - 1)))
      const answerLeading = t.answerFontSize + answerDelta
      const promptLeading = (t.promptFontSize * 1.65).toFixed(1)
      const composerLeading = (t.composerFontSize * 1.65).toFixed(1)
      const sidebarItemLeading = (t.sidebarItemFontSize * 1.43).toFixed(2)

      chunks.push(`
/* --- Typography & Fonts --------------------------------------------------- */
body {
  --dsh-content-font-size: ${t.answerFontSize}px !important;
  --dsh-content-font-delta: ${answerDelta}px !important;
  --dsh-font-family-text: "Inter Medium", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  font-family: "Inter Medium", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  font-optical-sizing: auto;
}

/* --- Content Width -------------------------------------------------------- */
${widthCss}

/* --- Answers & Paragraph Rhythm ------------------------------------------- */
body [data-chat-flow-kind="assistant-step"] [class*="markdown"] {
  font-weight: ${t.answerFontWeight};
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] p {
  margin: ${l.paragraphTop}px 0 ${l.paragraphBottom}px !important;
}

body [data-chat-flow-kind="assistant-step"] [class*="markdown"] :is(h1, h2, h3, h4, h5, h6) {
  margin: ${l.headingTop}px 0 ${l.headingBottom}px !important;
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

/* --- Prompts (user bubble) ------------------------------------------------ */
body div:has(> [data-message-bubble]) {
  max-width: ${t.promptMaxWidth}%;
}

body [data-message-bubble] {
  max-width: 100%;
  padding: 10px 16px;
  border-radius: ${t.promptRadius}px;
  font-size: ${t.promptFontSize}px;
  line-height: ${promptLeading}px;
  font-weight: ${t.answerFontWeight};
}

/* --- Composer ------------------------------------------------------------- */
body [data-composer-card] {
  font-size: ${t.composerFontSize}px;
  line-height: ${composerLeading}px;
  font-weight: ${t.answerFontWeight};
  border-radius: ${t.composerRadius}px;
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
}

[data-sidebar-list-area] [role="treeitem"] {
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

  --dsw-radius-panel: ${t.promptRadius}px;
  --dsw-radius-xl: ${t.promptRadius}px;
}

body:not([data-ds-dark-theme]) ::selection {
  background: ${hexToRgba(c.accent, 0.22)};
}
`)
      }

      return chunks.join('\n')
    }

    function syncReadingWidthPref(cfg) {
      const content = document.querySelector('[data-conversation-content]')
      const root = content === null ? null : content.parentElement
      const active = cfg.features.composerWidthSlider || cfg.appearance.enabled
      const cw = cfg.appearance.layout.contentWidth
      if (active && cw > 0) {
        const w = String(cw)
        try {
          localStorage.setItem(WIDTH_PREF_KEY, w)
          localStorage.setItem(WIDTH_OWNED_KEY, '1')
        } catch {}
        if (root !== null) {
          root.style.setProperty('--dsh-chat-user-width', `${w}px`)
          root.style.removeProperty('--dsh-chat-content-width')
        }
      } else if (active && cw === 0) {
        if (root !== null) {
          root.style.setProperty('--dsh-chat-user-width', '100%')
          root.style.setProperty('--dsh-chat-content-width', 'calc(100% - 32px)')
        }
      } else {
        if (root !== null) {
          root.style.removeProperty('--dsh-chat-user-width')
          root.style.removeProperty('--dsh-chat-content-width')
        }
        try {
          if (localStorage.getItem(WIDTH_OWNED_KEY) === '1') {
            localStorage.removeItem(WIDTH_PREF_KEY)
            localStorage.removeItem(WIDTH_OWNED_KEY)
          }
        } catch {}
      }
    }

    // ── Ctrl+Click open-in-default-app ──────────────────────────────────────
    function extractFileTargetFromElement(el) {
      if (!(el instanceof Element)) return null

      const findSessionIdFromFiber = (startEl) => {
        try {
          const fk = Object.keys(startEl).find((k) => k.startsWith('__reactFiber$'))
          if (!fk) return undefined
          let node = startEl[fk]
          for (let depth = 0; node && depth < 60; depth++) {
            const p = node.memoizedProps
            if (p && typeof p === 'object' && typeof p.sessionId === 'string' && p.sessionId) {
              return p.sessionId
            }
            node = node.return
          }
        } catch {}
        return undefined
      }

      const imgBtn = el.closest('button[class*="imageButton"]')
      if (imgBtn) {
        const img = imgBtn.querySelector('img[src]')
        if (img) {
          try {
            const u = new URL(img.getAttribute('src') || '', document.baseURI)
            const p = u.searchParams.get('path')
            if (p) return { path: p, sessionId: findSessionIdFromFiber(imgBtn) }
          } catch {}
        }
      }

      const fileAnchor = el.closest('a[href^="file://"]')
      if (fileAnchor) {
        const href = fileAnchor.getAttribute('href') || ''
        try {
          let p = decodeURIComponent(href.replace(/^file:\/\/\//i, ''))
          if (/^\/[A-Za-z]:[\\/]/.test(p)) p = p.slice(1)
          if (p) return { path: p, sessionId: findSessionIdFromFiber(fileAnchor) }
        } catch {}
      }

      const btn = el.closest('[data-ref-chip="file"], button[class*="fileLink"], button[class*="fileMention"]')
      if (!btn) return null

      const sessionId = findSessionIdFromFiber(btn)
      let foundPath = null

      const title = btn.getAttribute('title')
      if (title && title.trim()) {
        let s = title.trim()
        if (s.startsWith('@')) s = s.slice(1).trim()
        if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).trim()
        if (s) foundPath = s
      }

      if (!foundPath) {
        try {
          const fk = Object.keys(btn).find((k) => k.startsWith('__reactFiber$'))
          if (fk) {
            let node = btn[fk]
            for (let depth = 0; node && depth < 14; depth++) {
              const p = node.memoizedProps
              if (p && typeof p === 'object') {
                if (p.file && typeof p.file.path === 'string' && p.file.path) { foundPath = p.file.path; break }
                if (p.node && p.node.data && typeof p.node.data.path === 'string' && p.node.data.path) { foundPath = p.node.data.path; break }
                if (typeof p.path === 'string' && p.path && (/^[A-Za-z]:[\\/]/.test(p.path) || p.path.startsWith('\\\\') || p.path.startsWith('//'))) { foundPath = p.path; break }
              }
              node = node.return
            }
          }
        } catch {}
      }

      if (!foundPath) {
        const txt = (btn.textContent || '').trim()
        if (txt) foundPath = txt
      }

      return foundPath ? { path: foundPath, sessionId } : null
    }

    function normalizeWinPath(raw) {
      let s = String(raw || '').trim()
      if (s.startsWith('@')) s = s.slice(1).trim()
      if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('<') && s.endsWith('>'))) s = s.slice(1, -1).trim()
      if (/^\/[A-Za-z]:[\\/]/.test(s)) s = s.slice(1)
      if (s.startsWith('//')) return '\\\\' + s.slice(2).replace(/\//g, '\\')
      if (/^[A-Za-z]:[\\/]/.test(s) || s.startsWith('\\\\')) return s.replace(/\//g, '\\')
      return s
    }

    function isAbsolutePath(p) {
      return /^[A-Za-z]:[\\/]/.test(p) || p.startsWith('\\\\') || p.startsWith('//') || p.startsWith('/')
    }

    function joinWorkspacePath(cwd, rel) {
      if (!cwd || isAbsolutePath(rel)) return rel
      const cleanCwd = cwd.replace(/[/\\]+$/, '')
      const cleanRel = rel.replace(/^(?:\.?[/\\])+/, '').replace(/\//g, '\\')
      return `${cleanCwd}\\${cleanRel}`
    }

    function installCtrlClickExternalOpen(servicesRef, configStore) {
      const openInDefaultApp = async ({ path: rawPath, sessionId }) => {
        const svc = servicesRef.current
        let resolvedPath = normalizeWinPath(rawPath)
        let cwd

        if (svc && sessionId) {
          try {
            cwd = svc.sessions?.list?.getSnapshot?.()?.byId?.[sessionId]?.cwd
          } catch {}
          if (!isAbsolutePath(resolvedPath) && svc.workspaceFiles?.stat) {
            try {
              const st = await svc.workspaceFiles.stat(sessionId, rawPath)
              if (st && st.ok && st.value && st.value.absolutePath) {
                resolvedPath = normalizeWinPath(st.value.absolutePath)
              }
            } catch {}
          }
          if (!isAbsolutePath(resolvedPath) && cwd) {
            resolvedPath = normalizeWinPath(joinWorkspacePath(cwd, resolvedPath))
          }
        }

        if (svc?.session?.openWorkspacePath) {
          try {
            const res = await svc.session.openWorkspacePath({ path: resolvedPath })
            if (res && res.ok) return
          } catch {}
        }

        await fetch('/api-chatgpt-look/open-external', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: resolvedPath, ...(cwd ? { cwd } : {}) }),
        })
      }

      const onClick = (ev) => {
        if (!configStore.get().features.ctrlClickOpenExternal) return
        if (!ev.ctrlKey || ev.altKey || ev.shiftKey || ev.button !== 0) return
        const target = extractFileTargetFromElement(ev.target)
        if (!target) return
        ev.preventDefault()
        ev.stopPropagation()
        ev.stopImmediatePropagation()
        openInDefaultApp(target).catch((err) => {
          console.error(`[${PLUGIN_ID}] open in default app failed:`, err)
        })
      }
      document.addEventListener('click', onClick, true)
      return () => { document.removeEventListener('click', onClick, true) }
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

    function showConfirmDialog({ title: titleText, desc: descText, confirmLabel = '确认删除', danger = true, primary = false }) {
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
        cancelBtn.textContent = '取消'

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
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false) }
          else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(true) }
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
            close({ targetWorkspaceId: selectedId, copyReferencedFiles: checkInput.checked })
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
        checkText.textContent = '同时复制对话引用的原工作区文档/图片到目标目录并自动重写链接（不删原件）'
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
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null) }
          else if (e.key === 'Enter') {
            e.preventDefault()
            e.stopPropagation()
            close({ targetWorkspaceId: selectedId, copyReferencedFiles: checkInput.checked })
          }
        }

        cancelBtn.addEventListener('click', () => close(null))
        confirmBtn.addEventListener('click', () => close({
          targetWorkspaceId: selectedId,
          copyReferencedFiles: checkInput.checked,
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

    function installMessageDeleteFeature(configStore) {
      let deletedBySession = loadDeletedCacheLocal()
      let rafId = 0
      let disposed = false

      const isUserRowDeleted = (bucket, turn, seq, nodeKey) => {
        if (!bucket || !Array.isArray(bucket.users) || bucket.users.length === 0) return false
        return bucket.users.some((u) => {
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

      const handleDeleteClick = async (kind, row) => {
        const confirmed = await showDeleteConfirmDialog(kind)
        if (!confirmed || disposed) return

        const turnAttr = row.getAttribute('data-chat-turn')
        const turn = turnAttr !== null && turnAttr !== '' && Number.isFinite(Number(turnAttr)) ? Number(turnAttr) : undefined
        const nodeKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || undefined
        const { sessionId, seq, messageId } = readFiberInfo(row)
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

        if (!deletedBySession[sessionId]) deletedBySession[sessionId] = { users: [], assistants: [] }
        const bucket = deletedBySession[sessionId]
        if (kind === 'user') bucket.users.push({ turn, seq, nodeKey })
        else bucket.assistants.push({ turn, seq, messageId })
        saveDeletedCacheLocal(deletedBySession)
        reconcileNow()

        try {
          const resp = await fetch('/api-chatgpt-look/delete-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const data = await resp.json().catch(() => null)
          if (data && data.ok && data.sessionRecord) {
            deletedBySession[sessionId] = data.sessionRecord
            saveDeletedCacheLocal(deletedBySession)
            reconcileNow()
          }
        } catch (err) {
          console.error(`[${PLUGIN_ID}] delete-message failed:`, err)
        }
      }

      const syncDeleteButton = (row, kind, enabled) => {
        const clockSelector = kind === 'user' ? '[data-clock="start"]' : '[data-clock="end"]'
        const bar = row.querySelector(clockSelector)
        if (!bar) return
        const existing = bar.querySelector('.dsh-cl-del-btn')
        if (!enabled) {
          if (existing) existing.remove()
          return
        }
        if (existing) return

        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'dsh-cl-del-btn'
        const label = kind === 'user' ? '删除这条提问' : '删除这条回答'
        btn.title = label
        btn.setAttribute('aria-label', label)
        btn.innerHTML = TRASH_SVG
        btn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          handleDeleteClick(kind, row)
        })

        const firstBtn = bar.querySelector('button')
        if (firstBtn && firstBtn.parentElement === bar) {
          firstBtn.insertAdjacentElement('afterend', btn)
        } else {
          bar.appendChild(btn)
        }
      }

      const reconcileNow = () => {
        rafId = 0
        if (disposed) return
        const showDel = Boolean(configStore.get().features.deleteMessage)
        const showUserDel = showDel
        const showAsstDel = showDel

        const flows = document.querySelectorAll('[data-slot="conversation.chat.flow"]')
        for (const flow of flows) {
          const rows = flow.querySelectorAll(':scope > [data-chat-flow-kind]')
          if (rows.length === 0) continue

          const flowSessionId = readFiberInfo(rows[0]).sessionId || ''
          const bucket = flowSessionId ? deletedBySession[flowSessionId] : null

          for (const row of rows) {
            const fk = row.getAttribute('data-chat-flow-kind') || ''
            const isUser = fk === 'user' || fk === 'steering'
            const isTurnTail = fk === 'turn-tail'
            const turnAttr = row.getAttribute('data-chat-turn')
            const turn = turnAttr !== null && turnAttr !== '' && Number.isFinite(Number(turnAttr)) ? Number(turnAttr) : undefined
            const nodeKey = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-flow-key') || ''

            if (isUser) syncDeleteButton(row, 'user', showUserDel)
            else if (isTurnTail) syncDeleteButton(row, 'assistant', showAsstDel)

            let hidden = false
            if (bucket) {
              if (isUser) {
                let seq
                if (bucket.users?.some((u) => typeof u.seq === 'number')) seq = readFiberInfo(row).seq
                hidden = isUserRowDeleted(bucket, turn, seq, nodeKey)
              } else {
                hidden = isAssistantRowDeleted(bucket, turn, undefined, undefined)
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
        }
      }

      const scheduleReconcile = () => {
        if (disposed || rafId) return
        rafId = requestAnimationFrame(reconcileNow)
      }

      fetch('/api-chatgpt-look/deleted')
        .then((r) => r.json())
        .then((data) => {
          if (disposed || !data || !data.ok || !data.sessions) return
          deletedBySession = data.sessions
          saveDeletedCacheLocal(deletedBySession)
          scheduleReconcile()
        })
        .catch(() => {})

      const unsubConfig = configStore.subscribe(scheduleReconcile)
      const observer = new MutationObserver(scheduleReconcile)
      observer.observe(document.body, { childList: true, subtree: true })
      scheduleReconcile()

      return () => {
        disposed = true
        unsubConfig()
        observer.disconnect()
        if (rafId) cancelAnimationFrame(rafId)
        for (const btn of document.querySelectorAll('.dsh-cl-del-btn')) btn.remove()
        for (const el of document.querySelectorAll('[data-chatgpt-look-deleted]')) el.removeAttribute('data-chatgpt-look-deleted')
      }
    }

    // ── Sidebar logo-row Restart DSH button ─────────────────────────────────
    const RESTART_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>'

    function installRestartButtonFeature(configStore) {
      let rafId = 0
      let disposed = false
      let busy = false

      const setButtonsBusy = (nextBusy) => {
        busy = nextBusy
        for (const btn of document.querySelectorAll('.dsh-cl-restart-btn')) {
          btn.disabled = nextBusy
          btn.classList.toggle('dsh-cl-restart-btn-busy', nextBusy)
        }
      }

      const handleRestartClick = async () => {
        if (busy || disposed) return
        let status = null
        try {
          const stResp = await fetch('/api-chatgpt-look/restart-status')
          const stData = await stResp.json().catch(() => null)
          if (stResp.ok && stData && stData.ok) status = stData
        } catch {}
        if (disposed) return

        if (status && status.supported === false) {
          showNoticeToast('当前非桌面端运行模式，暂不支持一键重启', { error: true })
          return
        }

        const hasActive = Boolean(status && status.hasActiveTasks)
        if (hasActive) {
          const agentCount = Array.isArray(status.activeAgents) ? status.activeAgents.length : 0
          const jobCount = typeof status.activeJobCount === 'number' ? status.activeJobCount : 0
          const parts = []
          if (agentCount > 0) parts.push(`${agentCount} 个运行中的对话`)
          if (jobCount > 0) parts.push(`${jobCount} 个后台任务`)
          const summary = parts.length > 0 ? parts.join('、') : '活跃任务'
          const confirmed = await showConfirmDialog({
            title: '当前有运行中的任务，仍要重启 DSH？',
            desc: `检测到 ${summary}正在运行。强制重启会立即中断这些任务并重新启动 DeepSeek Harness。`,
            confirmLabel: '强制重启',
            danger: true,
          })
          if (!confirmed || disposed) return
        } else {
          const confirmed = await showConfirmDialog({
            title: '重启 DeepSeek Harness？',
            desc: '将关闭当前应用并立即重新启动，用于重新加载插件、工作区或刷新客户端状态。',
            confirmLabel: '立即重启',
            danger: false,
            primary: true,
          })
          if (!confirmed || disposed) return
        }

        setButtonsBusy(true)
        try {
          const resp = await fetch('/api-chatgpt-look/restart-app', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ force: true }),
          })
          const data = await resp.json().catch(() => null)
          if (!resp.ok || !data || !data.ok) {
            setButtonsBusy(false)
            showNoticeToast(`重启失败：${(data && data.error) || `HTTP ${resp.status}`}`, { error: true, durationMs: 5000 })
            return
          }
          showNoticeToast('正在重启 DeepSeek Harness，请稍候…', { durationMs: 8000 })
          // Safety reset in case window stays alive unexpectedly
          setTimeout(() => { if (!disposed) setButtonsBusy(false) }, 12000)
        } catch (err) {
          setButtonsBusy(false)
          showNoticeToast(`重启失败：${String((err && err.message) || err)}`, { error: true, durationMs: 5000 })
        }
      }

      const createButton = () => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'dsh-cl-restart-btn'
        btn.title = '重启 DeepSeek Harness'
        btn.setAttribute('aria-label', '重启 DeepSeek Harness')
        btn.innerHTML = RESTART_SVG
        if (busy) {
          btn.disabled = true
          btn.classList.add('dsh-cl-restart-btn-busy')
        }
        btn.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          handleRestartClick()
        })
        return btn
      }

      const reconcileNow = () => {
        if (disposed) return
        const enabled = Boolean(configStore.get().features.restartButton)
        if (!enabled) {
          for (const btn of document.querySelectorAll('.dsh-cl-restart-btn')) btn.remove()
          return
        }

        const logoRows = document.querySelectorAll('[class*="logoRow"]')
        for (const row of logoRows) {
          if (!row.querySelector('[class*="brand"]')) continue
          if (row.querySelector('.dsh-cl-restart-btn')) continue
          const btn = createButton()
          // Insert before an in-flow toggle button (non-Windows) or at the trailing edge (Windows)
          const toggle = row.querySelector('[class*="toggle"]')
          if (toggle && toggle.parentElement === row) {
            row.insertBefore(btn, toggle)
          } else {
            row.append(btn)
          }
        }
      }

      const scheduleReconcile = () => {
        if (disposed || rafId) return
        rafId = requestAnimationFrame(() => {
          rafId = 0
          reconcileNow()
        })
      }

      const unsubConfig = configStore.subscribe(scheduleReconcile)
      const observer = new MutationObserver(scheduleReconcile)
      observer.observe(document.body, { childList: true, subtree: true })
      scheduleReconcile()

      return () => {
        disposed = true
        unsubConfig()
        observer.disconnect()
        if (rafId) cancelAnimationFrame(rafId)
        for (const btn of document.querySelectorAll('.dsh-cl-restart-btn')) btn.remove()
      }
    }

    // ── Session Handoff Dialog ──────────────────────────────────────────────
    function showSessionHandoffDialog({ sessionId, initialData }) {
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
        desc.textContent = `在当前工作区自动新建一条干净对话，并将提炼好的交接上下文作为首条消息发送：`

        const metaBar = document.createElement('div')
        metaBar.className = 'dsh-cl-handoff-meta'
        const addChip = (text, extraClass = '') => {
          const span = document.createElement('span')
          span.className = extraClass ? `dsh-cl-handoff-chip ${extraClass}` : 'dsh-cl-handoff-chip'
          span.textContent = text
          metaBar.append(span)
        }
        addChip(`源对话：${initialData.sessionTitle || sessionId}`)
        if (initialData.workspaceTitle) addChip(`工作区：${initialData.workspaceTitle}`)
        if (initialData.turnCount > 0) addChip(`共 ${initialData.turnCount} 轮`)
        if (initialData.hasAgentsMd) addChip('已检测 AGENTS.md', 'dsh-cl-handoff-chip-ok')
        if (initialData.isRunning) addChip('源对话运行中', 'dsh-cl-handoff-chip-warn')

        // Focus note field
        const focusWrap = document.createElement('div')
        focusWrap.className = 'dsh-cl-handoff-field'
        const focusHead = document.createElement('div')
        focusHead.className = 'dsh-cl-handoff-field-head'
        const focusLabel = document.createElement('span')
        focusLabel.textContent = '本次接续重点 / 待办补充（可选）'
        const refreshBtn = document.createElement('button')
        refreshBtn.type = 'button'
        refreshBtn.className = 'dsh-cl-cfg-btn'
        refreshBtn.style.height = '24px'
        refreshBtn.textContent = '同步到交接消息'
        focusHead.append(focusLabel, refreshBtn)

        const focusInput = document.createElement('textarea')
        focusInput.className = 'dsh-cl-handoff-input'
        focusInput.rows = 2
        focusInput.placeholder = '例如：继续改造插件，先核对路由准入校验并做本地自测…'
        focusWrap.append(focusHead, focusInput)

        // Prompt preview / editor
        const promptWrap = document.createElement('div')
        promptWrap.className = 'dsh-cl-handoff-field'
        const promptHead = document.createElement('div')
        promptHead.className = 'dsh-cl-handoff-field-head'
        const promptLabel = document.createElement('span')
        promptLabel.textContent = '新对话首条交接消息（可直接微调）'
        promptHead.append(promptLabel)

        const promptArea = document.createElement('textarea')
        promptArea.className = 'dsh-cl-handoff-textarea'
        promptArea.rows = 9
        promptArea.value = initialData.handoffPrompt || ''
        promptWrap.append(promptHead, promptArea)

        let promptManuallyEdited = false
        promptArea.addEventListener('input', () => { promptManuallyEdited = true })

        const rebuildWithFocus = async () => {
          refreshBtn.disabled = true
          refreshBtn.textContent = '生成中…'
          try {
            const resp = await fetch('/api-chatgpt-look/prepare-handoff', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId, focusNote: focusInput.value }),
            })
            const data = await resp.json().catch(() => null)
            if (resp.ok && data && data.ok && typeof data.handoffPrompt === 'string') {
              promptArea.value = data.handoffPrompt
              promptManuallyEdited = false
            }
          } catch {}
          refreshBtn.disabled = false
          refreshBtn.textContent = '同步到交接消息'
        }
        refreshBtn.addEventListener('click', rebuildWithFocus)

        // Archive old session checkbox
        const checkLabel = document.createElement('label')
        checkLabel.className = 'dsh-cl-move-check'
        const archiveCheck = document.createElement('input')
        archiveCheck.type = 'checkbox'
        archiveCheck.checked = !initialData.isRunning
        archiveCheck.disabled = Boolean(initialData.isRunning)
        const checkText = document.createElement('span')
        checkText.textContent = initialData.isRunning
          ? '交接后自动归档旧对话（检测到旧对话仍在运行，暂跳过自动归档）'
          : '交接成功后自动归档旧对话（可在左侧栏已归档列表中随时查看）'
        checkLabel.append(archiveCheck, checkText)

        const actions = document.createElement('div')
        actions.className = 'dsh-cl-confirm-actions'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'dsh-cl-confirm-btn'
        cancelBtn.textContent = '取消'

        const confirmBtn = document.createElement('button')
        confirmBtn.type = 'button'
        confirmBtn.className = 'dsh-cl-confirm-btn dsh-cl-confirm-btn-primary'
        confirmBtn.textContent = '立即交接并开新对话'

        let settled = false
        const close = (result) => {
          if (settled) return
          settled = true
          window.removeEventListener('keydown', onKeyDown, true)
          backdrop.remove()
          resolve(result)
        }
        const onKeyDown = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            close(null)
          }
        }

        cancelBtn.addEventListener('click', () => close(null))
        confirmBtn.addEventListener('click', async () => {
          let finalPrompt = promptArea.value.trim()
          const extraFocus = focusInput.value.trim()
          if (extraFocus && !promptManuallyEdited && !finalPrompt.includes(extraFocus)) {
            await rebuildWithFocus()
            finalPrompt = promptArea.value.trim()
          }
          if (!finalPrompt) {
            showNoticeToast('交接消息不能为空', { error: true })
            return
          }
          close({
            handoffPrompt: finalPrompt,
            archiveOld: Boolean(archiveCheck.checked && !initialData.isRunning),
          })
        })
        backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(null) })
        window.addEventListener('keydown', onKeyDown, true)

        actions.append(cancelBtn, confirmBtn)
        dialog.append(title, desc, metaBar, focusWrap, promptWrap, checkLabel, actions)
        backdrop.append(dialog)
        document.body.append(backdrop)
        focusInput.focus()
      })
    }

    // ── Composer Bottom Dock Reading-Width Slider (conversation.composer.dock) ─
    const WIDTH_SLIDER_MIN = 720
    const WIDTH_SLIDER_MAX_FIXED = 2400
    const WIDTH_SLIDER_FULL_SENTINEL = 2420
    const WIDTH_SLIDER_DEFAULT = 1400

    function createComposerWidthSliderComponent(configStore) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect } = React

      return function ComposerWidthSlider() {
        const [cfg, setCfg] = useState(() => configStore.getSnapshot())
        useEffect(() => configStore.subscribe((next) => setCfg(next)), [])

        if (!cfg.features.composerWidthSlider) return null

        const cw = cfg.appearance.layout.contentWidth
        const sliderVal = cw === 0 ? WIDTH_SLIDER_FULL_SENTINEL : cw
        const displayLabel = cw === 0 ? '铺满' : `${cw}px`

        const applyWidthLive = (rawNum, immediate = false) => {
          const nextWidth = rawNum >= WIDTH_SLIDER_FULL_SENTINEL
            ? 0
            : clampNum(rawNum, WIDTH_SLIDER_MIN, WIDTH_SLIDER_MAX_FIXED, WIDTH_SLIDER_DEFAULT)
          const content = document.querySelector('[data-conversation-content]')
          const root = content === null ? null : content.parentElement
          if (root !== null) {
            if (nextWidth === 0) {
              root.style.setProperty('--dsh-chat-user-width', '100%')
              root.style.setProperty('--dsh-chat-content-width', 'calc(100% - 32px)')
            } else {
              root.style.setProperty('--dsh-chat-user-width', `${nextWidth}px`)
              root.style.removeProperty('--dsh-chat-content-width')
            }
          }
          configStore.update((prev) => ({
            ...prev,
            appearance: {
              ...prev.appearance,
              layout: { ...prev.appearance.layout, contentWidth: nextWidth },
            },
          }), { immediate })
        }

        const handleReset = () => {
          applyWidthLive(WIDTH_SLIDER_DEFAULT, true)
          showNoticeToast(`阅读宽度已恢复默认 (${WIDTH_SLIDER_DEFAULT}px)`, { durationMs: 1800 })
        }

        return h('div', {
          className: 'dsh-cl-width-dock',
          title: '拖动调节对话阅读宽度（最右端铺满窗口，双击恢复 1400px）',
          onDoubleClick: handleReset,
        },
          h('span', {
            className: 'dsh-cl-width-dock-icon',
            'aria-hidden': 'true',
          },
            h('svg', {
              width: 13,
              height: 13,
              viewBox: '0 0 16 16',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            },
              h('path', { d: 'M2 8h12' }),
              h('path', { d: 'M5 5L2 8l3 3' }),
              h('path', { d: 'M11 5l3 3-3 3' }),
            ),
          ),
          h('input', {
            type: 'range',
            className: 'dsh-cl-width-dock-range',
            'aria-label': '对话阅读宽度',
            min: WIDTH_SLIDER_MIN,
            max: WIDTH_SLIDER_FULL_SENTINEL,
            step: 20,
            value: sliderVal,
            onChange: (e) => applyWidthLive(Number(e.target.value), false),
            onMouseUp: (e) => applyWidthLive(Number(e.currentTarget.value), true),
            onTouchEnd: (e) => applyWidthLive(Number(e.currentTarget.value), true),
          }),
          h('span', {
            className: 'dsh-cl-width-dock-val',
            onDoubleClick: (e) => { e.stopPropagation(); handleReset() },
          }, displayLabel),
        )
      }
    }

    // ── Top-level Floating Live Appearance Drawer (mounted on document.body) ─
    function createAppearanceDrawerController(configStore, onSwitchToChat) {
      const DEFAULTS = createDefaultConfig()
      let rootEl = null
      let unsubConfig = null
      let keyListener = null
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
      const applyPreset = (presetKey) => {
        const preset = APPEARANCE_PRESETS[presetKey]
        if (!preset) return
        configStore.update((prev) => ({
          ...prev,
          appearance: {
            ...preset.appearance,
            layout: {
              ...preset.appearance.layout,
              contentWidth: prev.appearance.layout.contentWidth,
            },
          },
        }), { immediate: true })
        showNoticeToast(`已切换外观预设：${preset.label}`, { durationMs: 2000 })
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
          if (bar) bar.style.display = 'flex'
          if (body) body.style.display = 'flex'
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
          }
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
        for (const [key, shortName] of [['chatgpt-warm', '暖灰'], ['eye-green', '护眼绿'], ['dsh-native', '原生']]) {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'dsh-cl-cfg-btn'
          b.style.height = '24px'
          b.style.padding = '0 8px'
          b.textContent = shortName
          b.addEventListener('click', () => applyPreset(key))
          presetWrap.append(b)
        }
        const resetApBtn = document.createElement('button')
        resetApBtn.type = 'button'
        resetApBtn.className = 'dsh-cl-cfg-btn'
        resetApBtn.style.height = '24px'
        resetApBtn.style.padding = '0 8px'
        resetApBtn.title = '恢复默认外观参数'
        resetApBtn.textContent = '重置'
        resetApBtn.addEventListener('click', () => {
          configStore.update((prev) => ({
            ...prev,
            appearance: {
              ...createDefaultConfig().appearance,
              layout: {
                ...createDefaultConfig().appearance.layout,
                contentWidth: prev.appearance.layout.contentWidth,
              },
            },
          }), { immediate: true })
          showNoticeToast('外观参数已恢复默认', { durationMs: 2000 })
        })
        presetWrap.append(resetApBtn)
        bar.append(masterWrap, presetWrap)

        // Scroll body containing the 3 fine-tuning modules
        const body = document.createElement('div')
        body.className = 'dsh-cl-drawer-body'

        const dLa = DEFAULTS.appearance.layout
        const dTy = DEFAULTS.appearance.typography
        const dCo = DEFAULTS.appearance.colors

        // Module 1: Spacing & Layout (reading width moved to composer bottom dock)
        const secSpacing = makeSection('段落与排版间距', {
          defaultOpen: true,
          getDisabled: (c) => !c.appearance.enabled,
        })
        addRangeRow(secSpacing.body, { label: '段落上间距', min: 2, max: 44, unit: 'px', defaultValue: dLa.paragraphTop, getVal: (c) => c.appearance.layout.paragraphTop, onSet: (v) => patchLayout({ paragraphTop: v }) })
        addRangeRow(secSpacing.body, { label: '段落下间距', min: 0, max: 28, unit: 'px', defaultValue: dLa.paragraphBottom, getVal: (c) => c.appearance.layout.paragraphBottom, onSet: (v) => patchLayout({ paragraphBottom: v }) })
        addRangeRow(secSpacing.body, { label: '标题上间距', min: 6, max: 48, unit: 'px', defaultValue: dLa.headingTop, getVal: (c) => c.appearance.layout.headingTop, onSet: (v) => patchLayout({ headingTop: v }) })
        addRangeRow(secSpacing.body, { label: '标题下间距', min: 0, max: 28, unit: 'px', defaultValue: dLa.headingBottom, getVal: (c) => c.appearance.layout.headingBottom, onSet: (v) => patchLayout({ headingBottom: v }) })
        addRangeRow(secSpacing.body, { label: '列表缩进距离', min: 14, max: 52, unit: 'px', defaultValue: dLa.listIndent, getVal: (c) => c.appearance.layout.listIndent, onSet: (v) => patchLayout({ listIndent: v }) })

        // Module 2: Typography & Bubbles
        const secTypo = makeSection('文字大小与气泡外观', {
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
        addRangeRow(secTypo.body, { label: '提问气泡宽度', min: 45, max: 95, unit: '%', defaultValue: dTy.promptMaxWidth, getVal: (c) => c.appearance.typography.promptMaxWidth, onSet: (v) => patchTypography({ promptMaxWidth: v }) })
        addRangeRow(secTypo.body, { label: '提问气泡圆角', min: 6, max: 32, unit: 'px', defaultValue: dTy.promptRadius, getVal: (c) => c.appearance.typography.promptRadius, onSet: (v) => patchTypography({ promptRadius: v }) })
        addRangeRow(secTypo.body, { label: '输入框字号', min: 12, max: 24, unit: 'px', defaultValue: dTy.composerFontSize, getVal: (c) => c.appearance.typography.composerFontSize, onSet: (v) => patchTypography({ composerFontSize: v }) })
        addRangeRow(secTypo.body, { label: '输入框圆角', min: 8, max: 32, unit: 'px', defaultValue: dTy.composerRadius, getVal: (c) => c.appearance.typography.composerRadius, onSet: (v) => patchTypography({ composerRadius: v }) })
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

        const patchAppearance = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, ...patch },
          }), { immediate })
        }

        const applyPreset = (presetKey) => {
          const preset = APPEARANCE_PRESETS[presetKey]
          if (!preset) return
          configStore.update((prev) => ({
            ...prev,
            appearance: {
              ...preset.appearance,
              layout: {
                ...preset.appearance.layout,
                contentWidth: prev.appearance.layout.contentWidth,
              },
            },
          }), { immediate: true })
          showNoticeToast(`已切换外观预设：${preset.label}`)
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

          // Card 1: Flat feature toggles (11 top-level switches)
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
                label: 'Ctrl + 左键使用系统默认应用打开文件',
                hint: '普通左键继续在右侧栏预览；按住 Ctrl + 左键直接用外部默认程序打开对话里的文件链接、文件名和内嵌图片',
                checked: f.ctrlClickOpenExternal,
                onChange: (v) => patchFeatures({ ctrlClickOpenExternal: v }),
              }),
              h(ToggleRow, {
                label: '已归档对话右键显示「彻底删除对话」',
                hint: '仅在左侧栏已归档列表中显示，带二次确认，永久删除本地对话日志与缓存（绝不删除工作区里的项目文件）',
                checked: f.archivedPurgeMenu,
                onChange: (v) => patchFeatures({ archivedPurgeMenu: v }),
              }),
              h(ToggleRow, {
                label: '对话右键显示「移动到工作区…」',
                hint: '在左侧栏任意对话的右键菜单中添加跨工作区移动入口，自动重写 cwd 并同步复制引用的文档/图片',
                checked: f.sessionMoveMenu,
                onChange: (v) => patchFeatures({ sessionMoveMenu: v }),
              }),
              h(ToggleRow, {
                label: '对话右键显示「交接并开新对话…」',
                hint: '提炼旧对话结论、工作区档案与待办，在当前工作区自动新建对话并发送首条交接消息（可选自动归档旧对话）',
                checked: f.sessionHandoffMenu,
                onChange: (v) => patchFeatures({ sessionHandoffMenu: v }),
              }),
              h(ToggleRow, {
                label: '侧栏顶部显示「重启 DSH」快捷按钮',
                hint: '在左上角 DeepSeek Harness 标识右侧添加一键重启按钮（默认带二次确认，自动保留启动参数并检测运行中的任务）',
                checked: f.restartButton,
                onChange: (v) => patchFeatures({ restartButton: v }),
              }),
              h(ToggleRow, {
                label: '隐藏侧栏底部「新版本 / 更新」提示',
                hint: '隐藏左下角账号旁的新版本更新胶囊与收起侧栏时的更新小蓝点（不影响断线重连提示）',
                checked: f.hideUpdateIndicator,
                onChange: (v) => patchFeatures({ hideUpdateIndicator: v }),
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
                label: '对话框底部显示阅读宽度自由拖动滑块',
                hint: '在底部模型与上下文用量状态行直接拖动调节对话宽度（拉到最右端铺满窗口，双击恢复 1400px）',
                checked: f.composerWidthSlider,
                onChange: (v) => patchFeatures({ composerWidthSlider: v }),
              }),
            ),
          ),

          // Card 2: Compact Appearance & Theme launcher card (live floating drawer is the default tuning UX)
          h('div', { className: 'dsh-cl-cfg-card' },
            h('div', { className: 'dsh-cl-cfg-card-head' },
              h('div', null,
                h('h4', { className: 'dsh-cl-cfg-card-title' }, '外观与主题'),
                h('p', { className: 'dsh-cl-cfg-card-sub' }, '字号、段落间距与浅色配色统一在主对话页右侧悬浮抽屉中实时调参预览'),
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
                h('div', { className: 'dsh-cl-cfg-ctrl' },
                  h('button', {
                    type: 'button',
                    className: 'dsh-cl-cfg-btn-primary',
                    onClick: () => drawerController.open(),
                  }, '调参并实时预览'),
                ),
              ),
              h('div', { className: 'dsh-cl-cfg-row' },
                h('div', { className: 'dsh-cl-cfg-label-col' },
                  h('span', { className: 'dsh-cl-cfg-label' }, '外观主题预设'),
                  h('span', { className: 'dsh-cl-cfg-hint' }, '一键切换配色与排版基线（深色模式始终保持 DSH 原生）'),
                ),
                h('div', { className: 'dsh-cl-cfg-toolbar-group' },
                  Object.entries(APPEARANCE_PRESETS).map(([key, preset]) =>
                    h('button', {
                      key,
                      type: 'button',
                      className: 'dsh-cl-cfg-btn',
                      onClick: () => applyPreset(key),
                    }, preset.label),
                  ),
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
        const layoutRef = { current: null }
        const configStore = createConfigStore()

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

        // Dynamic stylesheet + width preference synced live with configStore
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = PLUGIN_ID
          tag.dataset.pluginCss = `${PLUGIN_ID}/layout.css`
          const applyStyle = (cfg) => {
            tag.textContent = buildRuntimeCss(cfg)
            syncReadingWidthPref(cfg)
          }
          applyStyle(configStore.getSnapshot())
          document.head.appendChild(tag)
          const unsub = configStore.subscribe(applyStyle)
          return () => {
            unsub()
            tag.remove()
            const content = document.querySelector('[data-conversation-content]')
            const root = content === null ? null : content.parentElement
            if (root !== null) {
              root.style.removeProperty('--dsh-chat-user-width')
              root.style.removeProperty('--dsh-chat-content-width')
            }
          }
        }, `${PLUGIN_ID}: dynamic stylesheet & reading width`)

        // Native open-in-app RPC bridge
        ctx.inject(['remote', 'remote.session', 'remote.workspaceFiles', 'sessions'], (child) => {
          servicesRef.current = {
            session: child.remote.session,
            workspaceFiles: child.remote.workspaceFiles,
            sessions: child.sessions,
          }
          child.effect(() => () => { servicesRef.current = null }, `${PLUGIN_ID}: native open-in-app bridge`)
        })

        // Feature: Ctrl+Click open in default app
        ctx.effect(() => installCtrlClickExternalOpen(servicesRef, configStore), `${PLUGIN_ID}: ctrl-click open in default app`)

        // Feature: Message delete buttons & persistent hiding
        ctx.effect(() => installMessageDeleteFeature(configStore), `${PLUGIN_ID}: message delete buttons and hiding`)

        // Feature: Sidebar header Restart DSH button
        ctx.effect(() => installRestartButtonFeature(configStore), `${PLUGIN_ID}: sidebar header restart DSH button`)

        // Feature: Composer bottom dock reading-width free slider
        const ComposerWidthSlider = createComposerWidthSliderComponent(configStore)
        if (ComposerWidthSlider) {
          ctx.inject(['slots'], (slotsCtx) => {
            slotsCtx.slots.inject('conversation.composer.dock', () =>
              slotsCtx.slots.register(
                { name: 'conversation.composer.dock', key: `${PLUGIN_ID}.width-slider`, order: 90 },
                ComposerWidthSlider,
              ),
            )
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
                    showNoticeToast('正在提炼旧对话交接上下文…', { durationMs: 2200 })
                    const prepResp = await fetch('/api-chatgpt-look/prepare-handoff', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ sessionId: sid }),
                    })
                    const prepData = await prepResp.json().catch(() => null)
                    if (!prepResp.ok || !prepData || !prepData.ok) {
                      showNoticeToast(`提炼交接上下文失败：${(prepData && prepData.error) || `HTTP ${prepResp.status}`}`, { error: true, durationMs: 5000 })
                      return
                    }

                    const choice = await showSessionHandoffDialog({
                      sessionId: sid,
                      initialData: prepData,
                    })
                    if (!choice || !choice.handoffPrompt) return

                    // 1) Create a brand-new session in the same workspace
                    const createReq = prepData.workspaceId
                      ? { workspaceId: prepData.workspaceId }
                      : prepData.cwd
                        ? { cwd: prepData.cwd }
                        : {}
                    const newSessionId = await menuCtx.sessions.create(createReq)

                    // 2) Navigate to the new session immediately
                    menuCtx.uiWorkspace.openSession(newSessionId)

                    // 3) Send the handoff message as the first turn via native SessionFace.prompt
                    await menuCtx.sessions.using(
                      newSessionId,
                      { source: 'controllerOperation' },
                      async (ref) => {
                        await ref.ready
                        const sessionFace = ref.binding && ref.binding.session
                        if (!sessionFace || typeof sessionFace.prompt !== 'function') {
                          throw new Error('新会话尚未就绪，未能自动发送交接消息')
                        }
                        const res = await sessionFace.prompt(
                          [{ type: 'text', text: choice.handoffPrompt }],
                          'queue',
                        )
                        if (res && res.ok === false) {
                          throw new Error(res.error ? `${res.error.code}: ${res.error.message}` : '发送交接消息被拒绝')
                        }
                      },
                    )

                    // 4) Optionally archive the old conversation
                    let archivedNote = ''
                    if (choice.archiveOld) {
                      try {
                        await menuCtx.workspaces.archiveSession(sid)
                        archivedNote = '，旧对话已归档'
                      } catch (archErr) {
                        console.warn(`[${PLUGIN_ID}] archive old session after handoff failed:`, archErr)
                        archivedNote = '（旧对话未能自动归档，可手动归档）'
                      }
                    }

                    showNoticeToast(`已开启新对话并发送交接消息${archivedNote}`, { durationMs: 3800 })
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
                  const row = menuCtx.sessions.list.getSnapshot()?.byId?.[sid]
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
                        copyReferencedFiles: choice.copyReferencedFiles,
                      }),
                    })
                    const data = await resp.json().catch(() => null)
                    if (!resp.ok || !data || !data.ok) {
                      showNoticeToast(`移动失败：${(data && data.error) || `HTTP ${resp.status}`}`, { error: true, durationMs: 5000 })
                      return
                    }
                    const targetName = data.toWorkspace?.title || choice.targetWorkspaceId
                    const fileNote = data.copiedFiles > 0 ? `（已同步 ${data.copiedFiles} 个文档/图片）` : ''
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
                  const row = menuCtx.sessions.list.getSnapshot()?.byId?.[sid]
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
