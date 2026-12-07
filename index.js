import { eventSource, event_types, saveSettingsDebounced } from '../../../../script.js';
import { extension_settings } from '../../../extensions.js';
import { chat_completion_sources, oai_settings } from '../../../openai.js';
import { yaml } from '../../../../lib.js';
import { normalizeOpenCodeBaseUrl, OPENCODE_ENDPOINTS } from './endpoints.js';
import { OPENCODE_USER_AGENT, prepareOpenCodeRequest } from './request.js';
import {
    createSessionId,
    ensureSessionId,
    isValidSessionId,
    SESSION_METADATA_KEY,
} from './session.js';

const MODULE_NAME = 'STopencode';
const SOURCE_VALUE = 'opencode';
const CORE_SOURCE_VALUE = chat_completion_sources.CUSTOM ?? 'custom';
const VERSION = '0.1.1';

const ENDPOINT_PRESETS = Object.freeze({
    go: OPENCODE_ENDPOINTS.GO,
    console: OPENCODE_ENDPOINTS.CONSOLE,
    legacyGo: OPENCODE_ENDPOINTS.LEGACY_GO,
    legacyZen: OPENCODE_ENDPOINTS.LEGACY_ZEN,
});

const DEFAULT_SETTINGS = Object.freeze({
    enabled: false,
    endpoint: 'go',
    autoSession: true,
    debugSession: false,
});

let sourceOption;
let initializationPromise;
let fallbackSessionId = '';
let lastSessionStatus = '等待发送请求';

function getSettings() {
    extension_settings[MODULE_NAME] ??= {};
    const settings = extension_settings[MODULE_NAME];
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        if (settings[key] === undefined) settings[key] = value;
    }
    if (!Object.hasOwn(ENDPOINT_PRESETS, settings.endpoint) && settings.endpoint !== 'custom') {
        settings.endpoint = DEFAULT_SETTINGS.endpoint;
    }
    return settings;
}

function getContext() {
    return globalThis.SillyTavern?.getContext?.();
}

function randomUuid() {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
    }
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        globalThis.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function getCurrentSessionId() {
    const context = getContext();
    if (!context?.chatMetadata) return fallbackSessionId;
    const value = context.chatMetadata[SESSION_METADATA_KEY];
    return isValidSessionId(value) ? value : '';
}

function showToast(kind, message) {
    globalThis.toastr?.[kind]?.(message, 'OpenCode');
}

function updateSessionUi() {
    const session = document.getElementById('stopencode_session_id');
    const status = document.getElementById('stopencode_session_status');
    if (session) session.textContent = getCurrentSessionId() || '首次请求时自动创建';
    if (status) status.textContent = lastSessionStatus;
}

function getSessionForRequest() {
    const context = getContext();
    if (!context?.chatMetadata) {
        if (!isValidSessionId(fallbackSessionId)) {
            fallbackSessionId = createSessionId(randomUuid);
        }
        return { id: fallbackSessionId, created: false };
    }

    const session = ensureSessionId(context.chatMetadata, randomUuid);
    if (session.created) context.saveMetadataDebounced?.();
    return session;
}

function updateActiveUi() {
    const enabled = Boolean(getSettings().enabled);
    document.body.classList.toggle('stopencode-active', enabled);
    document.getElementById('stopencode_active_note')?.classList.toggle('displayNone', !enabled);

    if (enabled && sourceOption) {
        sourceOption.value = CORE_SOURCE_VALUE;
        sourceOption.selected = true;
    }
    updateSessionUi();
}

function applyEndpointPreset() {
    const settings = getSettings();
    const endpoint = ENDPOINT_PRESETS[settings.endpoint];
    if (!endpoint) return;

    oai_settings.custom_url = endpoint;
    const input = document.getElementById('custom_api_url_text');
    if (input) input.value = endpoint;
    saveSettingsDebounced();
}

function setEnabled(enabled, applyEndpoint = false) {
    const settings = getSettings();
    settings.enabled = enabled;
    if (enabled && applyEndpoint) applyEndpointPreset();
    saveSettingsDebounced();
    updateActiveUi();
}

function onSourceChangeCapture(event) {
    const select = event.currentTarget;
    const selected = select.selectedOptions?.[0];
    const selectedOpenCode = selected?.dataset?.stopencode === 'true';

    if (selectedOpenCode) {
        // The native Custom source owns keys, models, streaming, tools and headers.
        selected.value = CORE_SOURCE_VALUE;
        setEnabled(true, true);
    } else {
        if (sourceOption) sourceOption.value = SOURCE_VALUE;
        setEnabled(false);
    }
}

function installSourceOption() {
    const select = document.getElementById('chat_completion_source');
    if (!(select instanceof HTMLSelectElement)) {
        throw new Error('Chat Completion Source selector was not found.');
    }

    sourceOption = [...select.options].find(option => option.dataset.stopencode === 'true');
    if (!sourceOption) {
        sourceOption = document.createElement('option');
        sourceOption.textContent = 'OpenCode';
        sourceOption.dataset.stopencode = 'true';
        const customOption = [...select.options].find(option => option.value === CORE_SOURCE_VALUE);
        if (customOption) customOption.before(sourceOption);
        else select.prepend(sourceOption);
        select.addEventListener('change', onSourceChangeCapture, true);
    }

    sourceOption.value = getSettings().enabled ? CORE_SOURCE_VALUE : SOURCE_VALUE;
}

function installConnectionNote() {
    const select = document.getElementById('chat_completion_source');
    if (!select || document.getElementById('stopencode_active_note')) return;

    const note = document.createElement('div');
    note.id = 'stopencode_active_note';
    note.className = 'stopencode-note displayNone';
    note.textContent = 'OpenCode 已启用。下方 Custom 地址、API Key 和模型设置将用于 OpenCode 请求。';
    select.insertAdjacentElement('afterend', note);
}

function installEndpointNormalizer() {
    const input = document.getElementById('custom_api_url_text');
    if (!input) return;

    input.addEventListener('change', () => {
        if (!getSettings().enabled) return;
        const normalized = normalizeOpenCodeBaseUrl(input.value);
        if (!normalized || input.value.trim() === normalized) return;

        input.value = normalized;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

function installSettingsPanel() {
    const host = document.getElementById('extensions_settings2') ?? document.getElementById('extensions_settings');
    if (!host || document.getElementById('stopencode_settings')) return;

    const settings = getSettings();
    const panel = document.createElement('div');
    panel.id = 'stopencode_settings';
    panel.className = 'extension_container stopencode-settings';
    panel.innerHTML = `
        <div class="inline-drawer">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>OpenCode <small>v${VERSION}</small></b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <label for="stopencode_endpoint">API 地址预设</label>
                <select id="stopencode_endpoint" class="text_pole">
                    <option value="go">OpenCode Go（订阅）</option>
                    <option value="console">OpenCode Console（按量付费）</option>
                    <option value="legacyGo">旧版 OpenCode Go / Zen Go</option>
                    <option value="legacyZen">旧版 OpenCode Zen</option>
                    <option value="custom">保留当前 Custom 地址</option>
                </select>
                <div class="stopencode-endpoint" id="stopencode_endpoint_value"></div>
                <label class="checkbox_label">
                    <input id="stopencode_auto_session" type="checkbox">
                    <span>自动添加按聊天复用的 x-opencode-session</span>
                </label>
                <div class="stopencode-session-row">
                    <span>当前会话 ID</span>
                    <code id="stopencode_session_id">首次请求时自动创建</code>
                </div>
                <div class="flex-container stopencode-actions">
                    <button id="stopencode_copy_session" type="button" class="menu_button">
                        <span class="fa-solid fa-copy"></span> 复制 ID
                    </button>
                    <button id="stopencode_rotate_session" type="button" class="menu_button">
                        <span class="fa-solid fa-rotate"></span> 重新生成
                    </button>
                </div>
                <div class="stopencode-session-row">
                    <span>状态</span>
                    <span id="stopencode_session_status" role="status" aria-live="polite"></span>
                </div>
                <label class="checkbox_label">
                    <input id="stopencode_debug_session" type="checkbox">
                    <span>在浏览器控制台记录会话 ID</span>
                </label>
            </div>
        </div>`;
    host.append(panel);

    const endpointSelect = panel.querySelector('#stopencode_endpoint');
    endpointSelect.value = settings.endpoint;
    panel.querySelector('#stopencode_auto_session').checked = settings.autoSession;
    panel.querySelector('#stopencode_debug_session').checked = settings.debugSession;

    function updateEndpointUi() {
        const endpoint = ENDPOINT_PRESETS[settings.endpoint];
        panel.querySelector('#stopencode_endpoint_value').textContent = endpoint || oai_settings.custom_url || '当前未设置地址';
    }

    endpointSelect.addEventListener('change', event => {
        settings.endpoint = String(event.currentTarget.value);
        if (settings.enabled) applyEndpointPreset();
        saveSettingsDebounced();
        updateEndpointUi();
    });
    panel.querySelector('#stopencode_auto_session').addEventListener('change', event => {
        settings.autoSession = Boolean(event.currentTarget.checked);
        lastSessionStatus = settings.autoSession ? '等待发送请求' : '自动会话请求头已关闭';
        saveSettingsDebounced();
        updateSessionUi();
    });
    panel.querySelector('#stopencode_debug_session').addEventListener('change', event => {
        settings.debugSession = Boolean(event.currentTarget.checked);
        saveSettingsDebounced();
    });
    panel.querySelector('#stopencode_copy_session').addEventListener('click', async () => {
        const id = getCurrentSessionId();
        if (!id) return showToast('warning', '当前还没有会话 ID，请先发送一条消息。');
        try {
            await navigator.clipboard.writeText(id);
            showToast('success', '会话 ID 已复制。');
        } catch {
            showToast('error', '复制失败，请手动选择会话 ID。');
        }
    });
    panel.querySelector('#stopencode_rotate_session').addEventListener('click', () => {
        const context = getContext();
        if (context?.chatMetadata) {
            context.chatMetadata[SESSION_METADATA_KEY] = createSessionId(randomUuid);
            context.saveMetadataDebounced?.();
        } else {
            fallbackSessionId = createSessionId(randomUuid);
        }
        lastSessionStatus = '已生成新的会话 ID，下次请求开始使用';
        updateSessionUi();
        showToast('success', '已重新生成会话 ID。');
    });

    updateEndpointUi();
    updateSessionUi();
}

function onGenerationSettingsReady(generationData) {
    const settings = getSettings();
    if (!settings.enabled || oai_settings.chat_completion_source !== CORE_SOURCE_VALUE) return;

    if (!normalizeOpenCodeBaseUrl(generationData?.custom_url)) {
        lastSessionStatus = '非受支持的 OpenCode 官方地址，未自动添加会话 ID';
        updateSessionUi();
        return;
    }

    try {
        const session = settings.autoSession ? getSessionForRequest() : { id: '' };
        prepareOpenCodeRequest(generationData, {
            sessionId: session.id,
            userAgent: OPENCODE_USER_AGENT,
            yaml,
        });

        lastSessionStatus = settings.autoSession
            ? '已为本次请求添加当前聊天的会话 ID'
            : '自动会话请求头已关闭，保留附加参数中的设置';
        if (settings.debugSession && session.id) {
            console.info(`[OpenCode] x-opencode-session=${session.id}`);
        }
        updateSessionUi();
    } catch (error) {
        lastSessionStatus = `请求准备失败：${error.message}`;
        updateSessionUi();
        showToast('error', error.message);
        throw error;
    }
}

async function waitForDocumentReady() {
    if (document.readyState !== 'loading') return;
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
}

async function initialize() {
    await waitForDocumentReady();
    getSettings();
    installSourceOption();
    installConnectionNote();
    installEndpointNormalizer();
    installSettingsPanel();
    eventSource.on(event_types.CHAT_COMPLETION_SETTINGS_READY, onGenerationSettingsReady);
    if (event_types.CHAT_CHANGED) {
        eventSource.on(event_types.CHAT_CHANGED, () => {
            lastSessionStatus = '等待发送请求';
            updateSessionUi();
        });
    }
    updateActiveUi();
}

export function init() {
    if (!initializationPromise) {
        initializationPromise = initialize().catch(error => {
            initializationPromise = undefined;
            throw error;
        });
    }
    return initializationPromise;
}

// SillyTavern 1.17+ uses the manifest hook; older supported versions only import.
void init().catch(error => console.error('[OpenCode] Failed to initialize extension.', error));
