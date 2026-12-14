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
          messageActions: {
            enabled: true,
            hideFeedbackButtons: true,
            deleteUserMessage: true,
            deleteAssistantMessage: true,
            confirmBeforeDelete: true,
          },
          archivedPurgeMenu: true,
          sessionMoveMenu: true,
          restartButton: {
            enabled: true,
            confirmBeforeRestart: true,
          },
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

    function normalizeConfig(raw) {
      const d = createDefaultConfig()
      if (!raw || typeof raw !== 'object') return d
      const rf = raw.features && typeof raw.features === 'object' ? raw.features : {}
      const rma = rf.messageActions && typeof rf.messageActions === 'object' ? rf.messageActions : {}
      const rrb = rf.restartButton && typeof rf.restartButton === 'object' ? rf.restartButton : {}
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
          sessionMoveMenu: pickBool(rf.sessionMoveMenu, d.features.sessionMoveMenu),
          restartButton: {
            enabled: pickBool(rrb.enabled, d.features.restartButton.enabled),
            confirmBeforeRestart: pickBool(rrb.confirmBeforeRestart, d.features.restartButton.confirmBeforeRestart),
          },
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
`

    function buildRuntimeCss(cfg) {
      const chunks = [BASE_PLUGIN_CSS]

      // Merged feature: hide built-in Like ("好的回答") / Dislike ("有问题的回答") buttons
      if (cfg.features.messageActions.enabled && cfg.features.messageActions.hideFeedbackButtons) {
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

      if (!cfg.appearance.enabled) {
        return chunks.join('\n')
      }

      const t = cfg.appearance.typography
      const l = cfg.appearance.layout
      const c = cfg.appearance.colors

      const answerDelta = Math.max(2, Math.round(t.answerFontSize * (t.answerLineHeight - 1)))
      const answerLeading = t.answerFontSize + answerDelta
      const promptLeading = (t.promptFontSize * 1.65).toFixed(1)
      const composerLeading = (t.composerFontSize * 1.65).toFixed(1)
      const sidebarItemLeading = (t.sidebarItemFontSize * 1.43).toFixed(2)
      const sidebarHeaderLeading = (t.sidebarHeaderFontSize * 1.5).toFixed(1)

      let widthCss = ''
      if (l.contentWidthMode === 'fixed') {
        widthCss = `
body div:has(> [data-conversation-content]) {
  --dsh-chat-user-width: ${l.contentWidth}px !important;
}
`
      } else if (l.contentWidthMode === 'full') {
        widthCss = `
body div:has(> [data-conversation-content]) {
  --dsh-chat-user-width: 100% !important;
  --dsh-chat-content-width: calc(100% - 32px) !important;
}
`
      }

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

/* --- Content Width & Message Flow Spacing --------------------------------- */
${widthCss}
[data-slot="conversation.chat.flow"] {
  --dsh-chat-flow-gap: ${l.messageGap}px;
}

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
  font-size: ${t.sidebarHeaderFontSize}px !important;
  line-height: ${sidebarHeaderLeading}px !important;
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
      const activeFixed = cfg.appearance.enabled && cfg.appearance.layout.contentWidthMode === 'fixed'
      if (activeFixed) {
        const w = String(cfg.appearance.layout.contentWidth)
        try {
          localStorage.setItem(WIDTH_PREF_KEY, w)
          localStorage.setItem(WIDTH_OWNED_KEY, '1')
        } catch {}
        if (root !== null) root.style.setProperty('--dsh-chat-user-width', `${w}px`)
      } else {
        if (root !== null) root.style.removeProperty('--dsh-chat-user-width')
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
        const ma = configStore.get().features.messageActions
        if (ma.confirmBeforeDelete) {
          const confirmed = await showDeleteConfirmDialog(kind)
          if (!confirmed || disposed) return
        }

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
        const ma = configStore.get().features.messageActions
        const showUserDel = Boolean(ma.enabled && ma.deleteUserMessage)
        const showAsstDel = Boolean(ma.enabled && ma.deleteAssistantMessage)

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
        const rbCfg = configStore.get().features.restartButton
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
        } else if (rbCfg.confirmBeforeRestart) {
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
        const enabled = Boolean(configStore.get().features.restartButton.enabled)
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

    // ── Plugin Settings Page UI (mounted ONLY in plugins.bundle.config) ─────
    function createSettingsPanelComponent(configStore) {
      if (!React) return null
      const h = React.createElement
      const { useState, useEffect, useRef } = React
      const DEFAULTS = createDefaultConfig()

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

      function ToggleRow({ label, hint, checked, onChange, indent = false, disabled = false }) {
        const cls = [
          'dsh-cl-cfg-row',
          indent ? 'dsh-cl-cfg-row-indent' : '',
          disabled ? 'dsh-cl-cfg-row-disabled' : '',
        ].filter(Boolean).join(' ')
        return h('div', { className: cls },
          h('div', { className: 'dsh-cl-cfg-label-col' },
            h('span', { className: 'dsh-cl-cfg-label' }, label),
            hint ? h('span', { className: 'dsh-cl-cfg-hint' }, hint) : null,
          ),
          h('div', { className: 'dsh-cl-cfg-ctrl' },
            h(Switch, { checked, onChange, label }),
          ),
        )
      }

      function RangeRow({ label, hint, value, defaultValue, min, max, step = 1, unit = '', onChange, disabled = false }) {
        const isDefault = value === defaultValue
        const cls = ['dsh-cl-cfg-row', disabled ? 'dsh-cl-cfg-row-disabled' : ''].filter(Boolean).join(' ')
        return h('div', { className: cls },
          h('div', { className: 'dsh-cl-cfg-label-col' },
            h('span', { className: 'dsh-cl-cfg-label' }, label),
            hint ? h('span', { className: 'dsh-cl-cfg-hint' }, hint) : null,
          ),
          h('div', { className: 'dsh-cl-cfg-ctrl' },
            h('input', {
              type: 'range',
              className: 'dsh-cl-cfg-range',
              min,
              max,
              step,
              value,
              onChange: (e) => onChange(Number(e.target.value)),
            }),
            h('span', { className: 'dsh-cl-cfg-val' }, `${value}${unit}`),
            h('button', {
              type: 'button',
              className: 'dsh-cl-cfg-reset-mini',
              title: `恢复默认 (${defaultValue}${unit})`,
              disabled: isDefault,
              onClick: () => onChange(defaultValue),
            }, '↺'),
          ),
        )
      }

      function ColorCell({ label, value, defaultValue, onChange }) {
        const [draft, setDraft] = useState(value)
        useEffect(() => { setDraft(value) }, [value])
        const isDefault = value.toLowerCase() === defaultValue.toLowerCase()

        return h('div', { className: 'dsh-cl-cfg-color-cell' },
          h('span', { className: 'dsh-cl-cfg-label' }, label),
          h('div', { className: 'dsh-cl-cfg-ctrl' },
            h('input', {
              type: 'color',
              className: 'dsh-cl-cfg-color-swatch',
              value,
              onChange: (e) => onChange(e.target.value.toLowerCase()),
            }),
            h('input', {
              type: 'text',
              className: 'dsh-cl-cfg-hex',
              value: draft,
              maxLength: 7,
              spellCheck: false,
              onChange: (e) => {
                const next = e.target.value
                setDraft(next)
                if (HEX_COLOR_RE.test(next.trim())) onChange(next.trim().toLowerCase())
              },
              onBlur: () => {
                if (!HEX_COLOR_RE.test(draft.trim())) setDraft(value)
              },
            }),
            h('button', {
              type: 'button',
              className: 'dsh-cl-cfg-reset-mini',
              title: `恢复默认 (${defaultValue})`,
              disabled: isDefault,
              onClick: () => onChange(defaultValue),
            }, '↺'),
          ),
        )
      }

      function CollapsibleCard({ title, subtitle, defaultOpen = true, rightSlot = null, children }) {
        const [open, setOpen] = useState(defaultOpen)
        return h('div', { className: 'dsh-cl-cfg-card' },
          h('div', {
            className: 'dsh-cl-cfg-card-head dsh-cl-cfg-card-head-clickable',
            onClick: () => setOpen((v) => !v),
          },
            h('div', null,
              h('h4', { className: 'dsh-cl-cfg-card-title' }, title),
              subtitle ? h('p', { className: 'dsh-cl-cfg-card-sub' }, subtitle) : null,
            ),
            h('div', {
              className: 'dsh-cl-cfg-ctrl',
              onClick: (e) => e.stopPropagation(),
            },
              rightSlot,
              h('span', {
                className: 'dsh-cl-cfg-chevron',
                onClick: () => setOpen((v) => !v),
              }, open ? '▼' : '▶'),
            ),
          ),
          open ? h('div', { className: 'dsh-cl-cfg-card-body' }, children) : null,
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

        const patchMsgActions = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            features: {
              ...prev.features,
              messageActions: { ...prev.features.messageActions, ...patch },
            },
          }), { immediate })
        }

        const patchRestartBtn = (patch, immediate = true) => {
          configStore.update((prev) => ({
            ...prev,
            features: {
              ...prev.features,
              restartButton: { ...prev.features.restartButton, ...patch },
            },
          }), { immediate })
        }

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
            appearance: preset.appearance,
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
            } catch (err) {
              showNoticeToast(`导入失败：JSON 格式无效`, { error: true })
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

        const ma = cfg.features.messageActions
        const rb = cfg.features.restartButton
        const ap = cfg.appearance
        const ty = ap.typography
        const la = ap.layout
        const co = ap.colors
        const dTy = DEFAULTS.appearance.typography
        const dLa = DEFAULTS.appearance.layout
        const dCo = DEFAULTS.appearance.colors

        const statusLabel = saveInfo.status === 'saving'
          ? '正在保存…'
          : saveInfo.status === 'error'
            ? `保存失败：${saveInfo.error}`
            : '所有更改实时生效并自动持久化（升级 DSH 不丢失）'

        return h('div', { className: 'dsh-cl-cfg' },
          // Hidden import file input
          h('input', {
            ref: fileInputRef,
            type: 'file',
            accept: '.json,application/json',
            style: { display: 'none' },
            onChange: handleImportFile,
          }),

          // Top toolbar: presets & config import/export
          h('div', { className: 'dsh-cl-cfg-toolbar' },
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
            h('div', { className: 'dsh-cl-cfg-toolbar-group' },
              h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: handleExport }, '导出 JSON'),
              h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: () => fileInputRef.current?.click() }, '导入 JSON'),
              h('button', { type: 'button', className: 'dsh-cl-cfg-btn', onClick: handleResetAll }, '恢复默认'),
            ),
          ),

          h('div', null,
            h('span', {
              className: saveInfo.status === 'error' ? 'dsh-cl-cfg-badge dsh-cl-cfg-badge-err' : 'dsh-cl-cfg-badge',
            }, statusLabel),
          ),

          // Section 1: Feature toggles (with Message Actions merged cleanly)
          h(CollapsibleCard, {
            title: '功能增强开关',
            subtitle: '每一项均可独立启停，立即生效，无需重启客户端',
            defaultOpen: true,
          },
            h(ToggleRow, {
              label: '消息操作栏改造（精简反馈按钮 + 单条独立删除）',
              hint: '隐藏「好的回答 / 有问题的回答」，并为提问气泡和回答底部添加独立 🗑️ 删除按钮（同步从上下文剔除）',
              checked: ma.enabled,
              onChange: (v) => patchMsgActions({ enabled: v }),
            }),
            h(ToggleRow, {
              label: '隐藏「好的回答 / 有问题的回答」按钮',
              hint: '让回答底部操作栏更清爽，关闭后立刻恢复原生点赞/点踩按钮',
              checked: ma.hideFeedbackButtons,
              onChange: (v) => patchMsgActions({ hideFeedbackButtons: v }),
              indent: true,
              disabled: !ma.enabled,
            }),
            h(ToggleRow, {
              label: '提问气泡底部显示删除按钮（🗑️）',
              hint: '点击只删除该条提问并从模型上下文剔除，保留对应回答',
              checked: ma.deleteUserMessage,
              onChange: (v) => patchMsgActions({ deleteUserMessage: v }),
              indent: true,
              disabled: !ma.enabled,
            }),
            h(ToggleRow, {
              label: '回答底部显示删除按钮（🗑️）',
              hint: '点击只删除该条回答并从模型上下文剔除，保留你的提问',
              checked: ma.deleteAssistantMessage,
              onChange: (v) => patchMsgActions({ deleteAssistantMessage: v }),
              indent: true,
              disabled: !ma.enabled,
            }),
            h(ToggleRow, {
              label: '删除单条消息前弹出二次确认框',
              hint: '防止误触删除重要内容',
              checked: ma.confirmBeforeDelete,
              onChange: (v) => patchMsgActions({ confirmBeforeDelete: v }),
              indent: true,
              disabled: !ma.enabled || (!ma.deleteUserMessage && !ma.deleteAssistantMessage),
            }),
            h(ToggleRow, {
              label: 'Ctrl + 左键使用系统默认应用打开文件',
              hint: '普通左键继续在右侧栏预览；按住 Ctrl + 左键直接用外部默认程序打开对话里的文件链接、文件名和内嵌图片',
              checked: cfg.features.ctrlClickOpenExternal,
              onChange: (v) => patchFeatures({ ctrlClickOpenExternal: v }),
            }),
            h(ToggleRow, {
              label: '已归档对话右键显示「彻底删除对话」',
              hint: '仅在左侧栏已归档列表中显示，带二次确认，永久删除本地对话日志与缓存（绝不删除工作区里的项目文件）',
              checked: cfg.features.archivedPurgeMenu,
              onChange: (v) => patchFeatures({ archivedPurgeMenu: v }),
            }),
            h(ToggleRow, {
              label: '对话右键显示「移动到工作区…」',
              hint: '在左侧栏任意对话的右键菜单中添加跨工作区移动入口，自动重写 cwd 并同步复制引用的文档/图片',
              checked: cfg.features.sessionMoveMenu,
              onChange: (v) => patchFeatures({ sessionMoveMenu: v }),
            }),
            h(ToggleRow, {
              label: '侧栏顶部显示「重启 DSH」快捷按钮',
              hint: '在左上角 DeepSeek Harness 标识右侧添加一键重启按钮（自动保留启动参数并检测运行中的任务）',
              checked: rb.enabled,
              onChange: (v) => patchRestartBtn({ enabled: v }),
            }),
            h(ToggleRow, {
              label: '点击重启按钮前弹出确认框',
              hint: '关闭后无活跃任务时点击即直接重启；若有运行中的对话/后台任务仍会强制弹窗提醒',
              checked: rb.confirmBeforeRestart,
              onChange: (v) => patchRestartBtn({ confirmBeforeRestart: v }),
              indent: true,
              disabled: !rb.enabled,
            }),
          ),

          // Section 2: Master appearance switch + Layout & Spacing
          h(CollapsibleCard, {
            title: '外观总开关与页面宽度 / 间距',
            subtitle: '关闭总开关将立即还原 DSH 原生排版与配色（不影响上方功能增强）',
            defaultOpen: true,
            rightSlot: h(Switch, {
              checked: ap.enabled,
              onChange: (v) => patchAppearance({ enabled: v }, true),
              label: '启用自定义外观',
            }),
          },
            h('div', { className: ['dsh-cl-cfg-row', !ap.enabled ? 'dsh-cl-cfg-row-disabled' : ''].filter(Boolean).join(' ') },
              h('div', { className: 'dsh-cl-cfg-label-col' },
                h('span', { className: 'dsh-cl-cfg-label' }, '回答页面内容区宽度模式'),
                h('span', { className: 'dsh-cl-cfg-hint' }, '「固定宽度」可自由拖滑块；「铺满窗口」占满中间阅读区；「DSH 原生」交回官方拖动条'),
              ),
              h('div', { className: 'dsh-cl-cfg-seg' },
                [
                  ['fixed', '固定宽度'],
                  ['full', '铺满窗口'],
                  ['native', 'DSH 原生'],
                ].map(([mode, text]) =>
                  h('button', {
                    key: mode,
                    type: 'button',
                    className: la.contentWidthMode === mode ? 'dsh-cl-cfg-seg-btn dsh-cl-cfg-seg-btn-active' : 'dsh-cl-cfg-seg-btn',
                    onClick: () => patchLayout({ contentWidthMode: mode }),
                  }, text),
                ),
              ),
            ),
            h(RangeRow, {
              label: '回答页面文本框宽度',
              hint: '仅在「固定宽度」模式下生效',
              value: la.contentWidth,
              defaultValue: dLa.contentWidth,
              min: 720,
              max: 2400,
              step: 20,
              unit: 'px',
              disabled: !ap.enabled || la.contentWidthMode !== 'fixed',
              onChange: (v) => patchLayout({ contentWidth: v }),
            }),
            h(RangeRow, {
              label: '对话段落上间距',
              hint: '回答中段落、列表、表格与代码块之间的上方留白',
              value: la.paragraphTop,
              defaultValue: dLa.paragraphTop,
              min: 2,
              max: 44,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ paragraphTop: v }),
            }),
            h(RangeRow, {
              label: '对话段落下间距',
              value: la.paragraphBottom,
              defaultValue: dLa.paragraphBottom,
              min: 0,
              max: 28,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ paragraphBottom: v }),
            }),
            h(RangeRow, {
              label: '标题上间距',
              hint: 'Markdown H1~H6 标题上方的留白',
              value: la.headingTop,
              defaultValue: dLa.headingTop,
              min: 6,
              max: 48,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ headingTop: v }),
            }),
            h(RangeRow, {
              label: '标题下间距',
              value: la.headingBottom,
              defaultValue: dLa.headingBottom,
              min: 0,
              max: 28,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ headingBottom: v }),
            }),
            h(RangeRow, {
              label: '列表缩进距离',
              value: la.listIndent,
              defaultValue: dLa.listIndent,
              min: 14,
              max: 52,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ listIndent: v }),
            }),
            h(RangeRow, {
              label: '消息块垂直间距',
              hint: '提问气泡、回答块与工具步骤之间的纵向间隔',
              value: la.messageGap,
              defaultValue: dLa.messageGap,
              min: 0,
              max: 44,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchLayout({ messageGap: v }),
            }),
          ),

          // Section 3: Typography & Bubbles
          h(CollapsibleCard, {
            title: '文字大小与气泡外观',
            subtitle: '分别调节回答正文、提问气泡、底部输入框和左侧边栏文字',
            defaultOpen: true,
          },
            h(RangeRow, {
              label: '回答正文字号',
              value: ty.answerFontSize,
              defaultValue: dTy.answerFontSize,
              min: 13,
              max: 28,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ answerFontSize: v }),
            }),
            h(RangeRow, {
              label: '回答行高倍数',
              hint: '数值越大，行与行之间越宽松',
              value: ty.answerLineHeight,
              defaultValue: dTy.answerLineHeight,
              min: 1.25,
              max: 2.2,
              step: 0.05,
              unit: '×',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ answerLineHeight: v }),
            }),
            h('div', { className: ['dsh-cl-cfg-row', !ap.enabled ? 'dsh-cl-cfg-row-disabled' : ''].filter(Boolean).join(' ') },
              h('div', { className: 'dsh-cl-cfg-label-col' },
                h('span', { className: 'dsh-cl-cfg-label' }, '正文字重'),
              ),
              h('div', { className: 'dsh-cl-cfg-seg' },
                [
                  [400, '标准 400'],
                  [430, 'ChatGPT 430'],
                  [500, '稍粗 500'],
                ].map(([w, text]) =>
                  h('button', {
                    key: w,
                    type: 'button',
                    className: ty.answerFontWeight === w ? 'dsh-cl-cfg-seg-btn dsh-cl-cfg-seg-btn-active' : 'dsh-cl-cfg-seg-btn',
                    onClick: () => patchTypography({ answerFontWeight: w }),
                  }, text),
                ),
              ),
            ),
            h(RangeRow, {
              label: '提问气泡字号',
              value: ty.promptFontSize,
              defaultValue: dTy.promptFontSize,
              min: 12,
              max: 26,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ promptFontSize: v }),
            }),
            h(RangeRow, {
              label: '提问气泡最大宽度占比',
              value: ty.promptMaxWidth,
              defaultValue: dTy.promptMaxWidth,
              min: 45,
              max: 95,
              step: 1,
              unit: '%',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ promptMaxWidth: v }),
            }),
            h(RangeRow, {
              label: '提问气泡圆角',
              value: ty.promptRadius,
              defaultValue: dTy.promptRadius,
              min: 6,
              max: 32,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ promptRadius: v }),
            }),
            h(RangeRow, {
              label: '底部输入框字号',
              value: ty.composerFontSize,
              defaultValue: dTy.composerFontSize,
              min: 12,
              max: 24,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ composerFontSize: v }),
            }),
            h(RangeRow, {
              label: '底部输入框圆角',
              value: ty.composerRadius,
              defaultValue: dTy.composerRadius,
              min: 8,
              max: 32,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ composerRadius: v }),
            }),
            h(RangeRow, {
              label: '左侧栏会话标题字号',
              value: ty.sidebarItemFontSize,
              defaultValue: dTy.sidebarItemFontSize,
              min: 11,
              max: 18,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ sidebarItemFontSize: v }),
            }),
            h(RangeRow, {
              label: '左侧栏工作区标题字号',
              value: ty.sidebarHeaderFontSize,
              defaultValue: dTy.sidebarHeaderFontSize,
              min: 11,
              max: 20,
              step: 1,
              unit: 'px',
              disabled: !ap.enabled,
              onChange: (v) => patchTypography({ sidebarHeaderFontSize: v }),
            }),
          ),

          // Section 4: Light-mode module colors (Option A: dark mode remains DSH native)
          h(CollapsibleCard, {
            title: '各模块背景与主题配色（仅浅色模式）',
            subtitle: '深色模式保持 DSH 原生配色不干扰；点击色块或输入 HEX 实时预览',
            defaultOpen: true,
            rightSlot: h(Switch, {
              checked: co.enabled,
              onChange: (v) => patchColors({ enabled: v }),
              label: '启用浅色配色自定义',
            }),
          },
            h('div', {
              className: ['dsh-cl-cfg-color-grid', (!ap.enabled || !co.enabled) ? 'dsh-cl-cfg-row-disabled' : ''].filter(Boolean).join(' '),
            },
              h(ColorCell, { label: '主对话区背景', value: co.bgBase, defaultValue: dCo.bgBase, onChange: (v) => patchColors({ bgBase: v }) }),
              h(ColorCell, { label: '左侧边栏背景', value: co.bgSidebar, defaultValue: dCo.bgSidebar, onChange: (v) => patchColors({ bgSidebar: v }) }),
              h(ColorCell, { label: '提问气泡背景', value: co.bgBubble, defaultValue: dCo.bgBubble, onChange: (v) => patchColors({ bgBubble: v }) }),
              h(ColorCell, { label: '底部输入框背景', value: co.bgComposer, defaultValue: dCo.bgComposer, onChange: (v) => patchColors({ bgComposer: v }) }),
              h(ColorCell, { label: '次级卡片 / 工具区背景', value: co.bgLayer1, defaultValue: dCo.bgLayer1, onChange: (v) => patchColors({ bgLayer1: v }) }),
              h(ColorCell, { label: '弹窗与右键菜单背景', value: co.bgOverlay, defaultValue: dCo.bgOverlay, onChange: (v) => patchColors({ bgOverlay: v }) }),
              h(ColorCell, { label: '代码块与行内代码底色', value: co.bgCode, defaultValue: dCo.bgCode, onChange: (v) => patchColors({ bgCode: v }) }),
              h(ColorCell, { label: '主文字颜色', value: co.textPrimary, defaultValue: dCo.textPrimary, onChange: (v) => patchColors({ textPrimary: v }) }),
              h(ColorCell, { label: '强调色与选中高亮', value: co.accent, defaultValue: dCo.accent, onChange: (v) => patchColors({ accent: v }) }),
            ),
          ),
        )
      }
    }

    return {
      apply(ctx) {
        const servicesRef = { current: null }
        const configStore = createConfigStore()

        ctx.effect(() => {
          configStore.syncFromHost()
          return () => { configStore.dispose() }
        }, `${PLUGIN_ID}: config store lifecycle`)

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
            if (root !== null) root.style.removeProperty('--dsh-chat-user-width')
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
                separatorBefore: true,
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
        const SettingsPanel = createSettingsPanelComponent(configStore)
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
