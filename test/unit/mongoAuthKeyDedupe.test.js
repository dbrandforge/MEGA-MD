import { describe, expect, it } from 'vitest';
import { filterChangedAuthEntries } from '../../lib/mongoAuthKeys.js';

describe('Mongo auth-key batch content verification', () => {
    it('drops same-filename records when their content is unchanged', () => {
        const entries = [['session-a.json', '{"counter":1}']];
        const existing = [{ filename: 'session-a.json', content: '{"counter":1}' }];
        expect(filterChangedAuthEntries(entries, existing)).toEqual([]);
    });

    it('retains changed content even when the filename matches', () => {
        const entries = [['session-a.json', '{"counter":2}']];
        const existing = [{ filename: 'session-a.json', content: '{"counter":1}' }];
        expect(filterChangedAuthEntries(entries, existing)).toEqual(entries);
    });

    it('retains new files and only deletes files that actually exist', () => {
        const entries = [
            ['pre-key-new.json', '{"key":1}'],
            ['sender-key-present.json', null],
            ['sender-key-absent.json', null],
        ];
        const existing = [{ filename: 'sender-key-present.json', content: '{"key":2}' }];
        expect(filterChangedAuthEntries(entries, existing)).toEqual([
            ['pre-key-new.json', '{"key":1}'],
            ['sender-key-present.json', null],
        ]);
    });
});
