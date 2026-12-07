import assert from 'node:assert/strict';
import test from 'node:test';
import yaml from 'yaml';

import { OPENCODE_ENDPOINTS } from '../endpoints.js';
import {
    mergeOpenCodeHeaders,
    OPENCODE_USER_AGENT,
    prepareOpenCodeRequest,
} from '../request.js';

function flattenHeaders(value) {
    const parsed = yaml.parse(value);
    const mappings = Array.isArray(parsed) ? parsed : [parsed];
    return Object.assign({}, ...mappings);
}

test('preserves native additional headers and adds session plus client identity', () => {
    const result = mergeOpenCodeHeaders('X-Test: hello', {
        sessionId: 'ses_chat-one',
        yaml,
    });
    const headers = flattenHeaders(result);

    assert.equal(headers['X-Test'], 'hello');
    assert.equal(headers['User-Agent'], OPENCODE_USER_AGENT);
    assert.equal(headers['x-opencode-session'], 'ses_chat-one');
});

test('replaces stale session headers case-insensitively and respects custom User-Agent', () => {
    const result = mergeOpenCodeHeaders([
        { 'X-OpenCode-Session': 'stale-one', 'User-Agent': 'MyClient/1.0' },
        { 'x-opencode-session': 'stale-two', 'X-Test': 'kept' },
    ], {
        sessionId: 'ses_current-chat',
        yaml,
    });
    const parsed = yaml.parse(result);
    const serialized = JSON.stringify(parsed).toLowerCase();

    assert.equal(serialized.includes('stale-one'), false);
    assert.equal(serialized.includes('stale-two'), false);
    assert.equal(serialized.includes('myclient/1.0'), true);
    assert.equal(serialized.includes(OPENCODE_USER_AGENT.toLowerCase()), false);
    assert.equal(flattenHeaders(result)['x-opencode-session'], 'ses_current-chat');
    assert.equal(flattenHeaders(result)['X-Test'], 'kept');
});

test('keeps a manual session only when automatic session injection is disabled', () => {
    const result = mergeOpenCodeHeaders('x-opencode-session: manual-session', {
        sessionId: '',
        yaml,
    });
    assert.equal(flattenHeaders(result)['x-opencode-session'], 'manual-session');
});

test('rejects malformed or unsafe additional headers', () => {
    assert.throws(
        () => mergeOpenCodeHeaders('broken: [yaml', { sessionId: 'ses_test', yaml }),
        /YAML\/JSON/,
    );
    assert.throws(
        () => mergeOpenCodeHeaders(JSON.parse('{"__proto__":"polluted"}'), { sessionId: 'ses_test', yaml }),
        /不安全的字段名/,
    );
});

test('prepares a native generation payload without losing existing options', () => {
    const generationData = {
        custom_url: `${OPENCODE_ENDPOINTS.GO}/chat/completions`,
        custom_include_headers: 'X-Test: hello',
        custom_include_body: 'reasoning_effort: high',
        stream: true,
    };
    const handled = prepareOpenCodeRequest(generationData, {
        sessionId: 'ses_chat-one',
        yaml,
    });

    assert.equal(handled, true);
    assert.equal(generationData.custom_url, OPENCODE_ENDPOINTS.GO);
    assert.equal(generationData.custom_include_body, 'reasoning_effort: high');
    assert.equal(generationData.stream, true);
    assert.equal(flattenHeaders(generationData.custom_include_headers)['x-opencode-session'], 'ses_chat-one');
});

test('does not modify requests or leak a session ID to another host', () => {
    const generationData = {
        custom_url: 'https://example.com/v1',
        custom_include_headers: 'X-Test: hello',
    };
    const snapshot = structuredClone(generationData);
    const handled = prepareOpenCodeRequest(generationData, {
        sessionId: 'ses_private-chat',
        yaml,
    });

    assert.equal(handled, false);
    assert.deepEqual(generationData, snapshot);
});
