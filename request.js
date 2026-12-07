import { normalizeOpenCodeBaseUrl } from './endpoints.js';
import { isValidSessionId, SESSION_HEADER_NAME } from './session.js';

export const OPENCODE_USER_AGENT = 'SillyTavern-OpenCode/0.1.1';

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parseHeaderMappings(value, yaml) {
    if (!value) return [];

    let parsed;
    try {
        parsed = typeof value === 'string' ? yaml.parse(value) : value;
    } catch (error) {
        throw new Error(`OpenCode 附加请求头不是有效的 YAML/JSON：${error.message}`);
    }

    if (parsed === null || parsed === undefined) return [];
    const mappings = Array.isArray(parsed) ? parsed : [parsed];
    if (mappings.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
        throw new Error('OpenCode 附加请求头必须是对象，或由对象组成的列表。');
    }
    return mappings;
}

/**
 * Merges native SillyTavern additional headers with OpenCode transport headers.
 * The YAML library is injected from SillyTavern's public lib.js in the browser.
 */
export function mergeOpenCodeHeaders(includeHeaders, {
    sessionId = '',
    userAgent = OPENCODE_USER_AGENT,
    yaml,
} = {}) {
    if (!yaml?.parse || !yaml?.stringify) {
        throw new Error('SillyTavern YAML support is unavailable.');
    }
    if (sessionId && !isValidSessionId(sessionId)) {
        throw new Error('OpenCode session ID 无效。');
    }

    let hasUserAgent = false;
    const mappings = parseHeaderMappings(includeHeaders, yaml).map(mapping => {
        const entries = [];
        for (const [name, value] of Object.entries(mapping)) {
            if (UNSAFE_KEYS.has(name)) {
                throw new Error(`OpenCode 附加请求头包含不安全的字段名：${name}`);
            }

            const lowerName = name.toLowerCase();
            if (sessionId && lowerName === SESSION_HEADER_NAME) continue;
            if (lowerName === 'user-agent') hasUserAgent = true;
            entries.push([name, value]);
        }
        return Object.fromEntries(entries);
    });

    const automatic = {};
    if (!hasUserAgent && userAgent) automatic['User-Agent'] = userAgent;
    if (sessionId) automatic[SESSION_HEADER_NAME] = sessionId;
    if (Object.keys(automatic).length) mappings.push(automatic);

    if (!mappings.length) return '';
    return yaml.stringify(mappings.length === 1 ? mappings[0] : mappings);
}

/**
 * Updates a native Custom OpenAI generation payload in place.
 * Returns false without modifying it when the destination is not official OpenCode.
 */
export function prepareOpenCodeRequest(generationData, options) {
    const endpoint = normalizeOpenCodeBaseUrl(generationData?.custom_url);
    if (!endpoint) return false;

    generationData.custom_url = endpoint;
    generationData.custom_include_headers = mergeOpenCodeHeaders(
        generationData.custom_include_headers,
        options,
    );
    return true;
}
