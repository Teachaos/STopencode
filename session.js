export const SESSION_HEADER_NAME = 'x-opencode-session';
export const SESSION_METADATA_KEY = 'stopencode_session_id';

const VALID_SESSION_ID = /^[A-Za-z0-9._:-]{1,256}$/;

export function isValidSessionId(value) {
    return typeof value === 'string' && VALID_SESSION_ID.test(value);
}

export function createSessionId(uuidFactory) {
    const raw = String(uuidFactory()).trim().replace(/[^A-Za-z0-9._:-]/g, '');
    if (!raw) throw new Error('Could not create an OpenCode session ID.');
    return `ses_${raw}`.slice(0, 256);
}

export function ensureSessionId(metadata, uuidFactory) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
        throw new Error('Chat metadata is unavailable.');
    }

    const existing = metadata[SESSION_METADATA_KEY];
    if (isValidSessionId(existing)) {
        return { id: existing, created: false };
    }

    const id = createSessionId(uuidFactory);
    metadata[SESSION_METADATA_KEY] = id;
    return { id, created: true };
}
