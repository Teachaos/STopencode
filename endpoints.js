export const OPENCODE_ENDPOINTS = Object.freeze({
    GO: 'https://opencode.ai/inference/go/openai/v1',
    CONSOLE: 'https://opencode.ai/inference/openai/v1',
    LEGACY_GO: 'https://opencode.ai/zen/go/v1',
    LEGACY_ZEN: 'https://opencode.ai/zen/v1',
});

const VALID_BASE_PATHS = new Set([
    '/inference/go/openai/v1',
    '/inference/openai/v1',
    '/zen/go/v1',
    '/zen/v1',
]);

const REQUEST_SUFFIXES = [
    '/chat/completions',
    '/responses',
    '/models',
];

/**
 * Returns a Chat Completions base URL for an official OpenCode endpoint.
 * Empty output means the URL is not an official endpoint supported by this extension.
 *
 * @param {unknown} value URL or base URL entered by the user
 * @returns {string} Normalized base URL without a trailing slash
 */
export function normalizeOpenCodeBaseUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';

    try {
        const url = new URL(value.trim());
        if (url.protocol !== 'https:'
            || url.hostname.toLowerCase() !== 'opencode.ai'
            || url.port
            || url.username
            || url.password) {
            return '';
        }

        let path = url.pathname.replace(/\/+$/, '').toLowerCase();
        for (const suffix of REQUEST_SUFFIXES) {
            if (path.endsWith(suffix)) {
                path = path.slice(0, -suffix.length);
                break;
            }
        }

        if (path === '/inference') path = '/inference/openai/v1';
        if (path === '/inference/v1') path = '/inference/openai/v1';
        if (path === '/inference/go') path = '/inference/go/openai/v1';
        if (path === '/inference/go/v1') path = '/inference/go/openai/v1';
        if (path === '/zen/go') path = '/zen/go/v1';
        if (!VALID_BASE_PATHS.has(path)) return '';

        url.pathname = path;
        url.search = '';
        url.hash = '';
        return url.toString();
    } catch {
        return '';
    }
}

export function isOpenCodeSessionUrl(value) {
    return Boolean(normalizeOpenCodeBaseUrl(value));
}
