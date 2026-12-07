import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const indexUrl = new URL('../index.js', import.meta.url);
const source = readFileSync(indexUrl, 'utf8');

test('core imports resolve from the standard third-party extension directory', () => {
    const installDirectory = path.join(
        'public', 'scripts', 'extensions', 'third-party', 'STopencode',
    );
    const coreImports = new Map([
        ['../../../../script.js', path.join('public', 'script.js')],
        ['../../../extensions.js', path.join('public', 'scripts', 'extensions.js')],
        ['../../../openai.js', path.join('public', 'scripts', 'openai.js')],
        ['../../../../lib.js', path.join('public', 'lib.js')],
    ]);

    for (const [specifier, expectedFile] of coreImports) {
        assert.ok(source.includes(`from '${specifier}'`), `Missing import: ${specifier}`);
        assert.equal(
            path.resolve(installDirectory, specifier),
            path.resolve(expectedFile),
            specifier,
        );
    }
});

test('all local JavaScript imports exist', () => {
    const localImports = [...source.matchAll(/from '(\.\/[^']+)'/g)].map(match => match[1]);
    assert.ok(localImports.length > 0);

    for (const specifier of localImports) {
        const target = new URL(specifier, indexUrl);
        assert.equal(readFileSync(target, 'utf8').length > 0, true, specifier);
    }
});
