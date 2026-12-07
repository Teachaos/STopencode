import assert from 'node:assert/strict';
import test from 'node:test';

import {
    createSessionId,
    ensureSessionId,
    isValidSessionId,
    SESSION_METADATA_KEY,
} from '../session.js';

const uuid = () => '11111111-2222-4333-8444-555555555555';

test('creates a valid OpenCode session ID', () => {
    const id = createSessionId(uuid);
    assert.equal(id, 'ses_11111111-2222-4333-8444-555555555555');
    assert.equal(isValidSessionId(id), true);
});

test('reuses the same ID for retries and later turns in one chat', () => {
    const metadata = {};
    const first = ensureSessionId(metadata, uuid);
    const second = ensureSessionId(metadata, () => 'different');

    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(second.id, first.id);
    assert.equal(metadata[SESSION_METADATA_KEY], first.id);
});

test('uses independent IDs for independent chats and replaces invalid values', () => {
    const firstChat = {};
    const secondChat = {};
    ensureSessionId(firstChat, () => 'first');
    ensureSessionId(secondChat, () => 'second');

    assert.equal(firstChat[SESSION_METADATA_KEY], 'ses_first');
    assert.equal(secondChat[SESSION_METADATA_KEY], 'ses_second');

    firstChat[SESSION_METADATA_KEY] = 'invalid value with spaces';
    const repaired = ensureSessionId(firstChat, uuid);
    assert.equal(repaired.created, true);
    assert.equal(repaired.id, 'ses_11111111-2222-4333-8444-555555555555');
});
