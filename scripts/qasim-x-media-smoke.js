import assert from 'node:assert/strict';
import { resolveCobaltMedia } from '../lib/cobaltMedia.js';

const MAX_BYTES = 18 * 1024 * 1024;
const fixtures = [
    {
        name: 'QasimDev X video through Forge Guard resolver',
        url: 'https://x.com/i/status/2018122906304118948',
        expectedType: 'video',
        signature: 'ftyp',
    },
    {
        name: 'QasimDev X image through Forge Guard resolver',
        url: 'https://x.com/i/status/2002054360428167305',
        expectedType: 'image',
        signature: 'jpeg',
    },
];

async function resolveWithTimeout(url, timeoutMs = 70000) {
    let timer;
    try {
        return await Promise.race([
            resolveCobaltMedia(url),
            new Promise((_, reject) => { timer = setTimeout(() => { console.error('[FAIL] protected resolver timed out after ' + timeoutMs + ' ms'); process.exit(1); }, timeoutMs); }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

for (const fixture of fixtures) {
    console.log('[INFO] Starting ' + fixture.name);
    const items = await resolveWithTimeout(fixture.url);
    assert.equal(items.length, 1, fixture.name + ': expected one media item');
    const media = items[0];
    assert.equal(media.type, fixture.expectedType, fixture.name + ': wrong media type');
    assert.ok(Buffer.isBuffer(media.buffer), fixture.name + ': media was not buffered safely');
    assert.ok(media.buffer.length > 0 && media.buffer.length <= MAX_BYTES, fixture.name + ': file exceeded the 18 MiB cap');

    if (fixture.signature === 'ftyp') {
        assert.equal(media.buffer.subarray(4, 8).toString('ascii'), 'ftyp', fixture.name + ': MP4 signature mismatch');
    } else if (fixture.signature === 'jpeg') {
        assert.equal(media.buffer[0], 0xff, fixture.name + ': JPEG SOI marker missing');
        assert.equal(media.buffer[1], 0xd8, fixture.name + ': JPEG SOI marker missing');
    }

    console.log('[PASS] ' + fixture.name + ' — ' + media.mime + ', ' + media.buffer.length + ' bytes');
}

// Explicitly exit after both fixtures pass; imported bot modules may retain handles.
process.exit(0);
