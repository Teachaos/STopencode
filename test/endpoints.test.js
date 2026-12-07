import assert from 'node:assert/strict';
import test from 'node:test';

import {
    isOpenCodeSessionUrl,
    normalizeOpenCodeBaseUrl,
    OPENCODE_ENDPOINTS,
} from '../endpoints.js';

test('normalizes current Go and Console base URLs', () => {
    assert.equal(normalizeOpenCodeBaseUrl(OPENCODE_ENDPOINTS.GO), OPENCODE_ENDPOINTS.GO);
    assert.equal(normalizeOpenCodeBaseUrl(`${OPENCODE_ENDPOINTS.CONSOLE}/`), OPENCODE_ENDPOINTS.CONSOLE);
    assert.equal(normalizeOpenCodeBaseUrl('https://opencode.ai/inference'), OPENCODE_ENDPOINTS.CONSOLE);
    assert.equal(normalizeOpenCodeBaseUrl('https://opencode.ai/inference/go'), OPENCODE_ENDPOINTS.GO);
});

test('accepts complete request URLs and removes transport-only parts', () => {
    assert.equal(
        normalizeOpenCodeBaseUrl(`${OPENCODE_ENDPOINTS.GO}/chat/completions?ignored=true#fragment`),
        OPENCODE_ENDPOINTS.GO,
    );
    assert.equal(
        normalizeOpenCodeBaseUrl(`${OPENCODE_ENDPOINTS.CONSOLE}/responses`),
        OPENCODE_ENDPOINTS.CONSOLE,
    );
    assert.equal(
        normalizeOpenCodeBaseUrl('https://opencode.ai/inference/go/v1/models'),
        OPENCODE_ENDPOINTS.GO,
    );
    assert.equal(normalizeOpenCodeBaseUrl('https://opencode.ai/inference/v1'), OPENCODE_ENDPOINTS.CONSOLE);
});

test('supports legacy OpenCode Go and Zen endpoints', () => {
    assert.equal(normalizeOpenCodeBaseUrl('https://opencode.ai/zen/go'), OPENCODE_ENDPOINTS.LEGACY_GO);
    assert.equal(normalizeOpenCodeBaseUrl(`${OPENCODE_ENDPOINTS.LEGACY_GO}/chat/completions`), OPENCODE_ENDPOINTS.LEGACY_GO);
    assert.equal(normalizeOpenCodeBaseUrl(OPENCODE_ENDPOINTS.LEGACY_ZEN), OPENCODE_ENDPOINTS.LEGACY_ZEN);
});

test('does not trust lookalike hosts, insecure URLs, credentials, or other paths', () => {
    for (const value of [
        'http://opencode.ai/inference/go/openai/v1',
        'https://opencode.ai.evil.example/inference/go/openai/v1',
        'https://evil.example/?next=opencode.ai/inference/go/openai/v1',
        'https://user@opencode.ai/inference/go/openai/v1',
        'https://opencode.ai:444/inference/go/openai/v1',
        'https://opencode.ai/other/v1',
        'not a URL',
        '',
    ]) {
        assert.equal(isOpenCodeSessionUrl(value), false, value);
        assert.equal(normalizeOpenCodeBaseUrl(value), '', value);
    }
});
