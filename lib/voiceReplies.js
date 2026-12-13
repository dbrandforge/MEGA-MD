import axios from 'axios';
import store from './lightweight_store.js';

const VOICE_GENDER_SETTING = 'forgeGuardVoiceGender';
const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_SPEECH_MODEL = 'canopylabs/orpheus-v1-english';
const MAX_SPEECH_INPUT = 200;
let voiceGenerationActive = false;

export function isSingingRequest(text = '') {
    const value = String(text || '');
    if (/\b(?:don't|dont|do not|never|no need to)\b.{0,24}\bsing\b/i.test(value)) return false;
    return /\b(?:sing for me|sing this|sing it|sing these lyrics|sing the following|make it sing|turn this into a song)\b/i.test(value);
}

export function isVoiceReplyRequest(text = '') {
    const value = String(text || '');
    if (/\b(?:don't|dont|do not|never|no need for|without)\b.{0,35}\b(?:voice|audio)\b/i.test(value)) return false;
    return isSingingRequest(value)
        || /\b(?:reply|respond|answer|say|read|send|give)\b.{0,45}\b(?:in|with|as)\b.{0,18}\b(?:voice(?: note)?|audio)\b/i.test(value)
        || /\b(?:reply|answer|send|give)\b.{0,20}\b(?:voice note|audio)\b/i.test(value)
        || /\bvoice note\b.{0,35}\b(?:reply|answer|send|respond)\b/i.test(value)
        || /\b(?:voice reply|spoken reply|say it as voice)\b/i.test(value);
}

export function extractUserLyrics(text = '') {
    const value = String(text || '');
    const match = value.match(/\b(?:sing for me|sing this|sing these lyrics|sing the following)\b\s*[:,-]?\s*([\s\S]*)$/i);
    const lyrics = String(match?.[1] || '').trim();
    return lyrics.length >= 8 ? lyrics.slice(0, 900) : '';
}

export function splitSpeechText(text = '', maxChars = 150) {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return [];
    const chunks = [];
    let remaining = normalized;
    while (remaining.length) {
        if (remaining.length <= maxChars) {
            chunks.push(remaining);
            break;
        }
        let splitAt = remaining.lastIndexOf(' ', maxChars);
        if (splitAt < Math.floor(maxChars * 0.55)) splitAt = maxChars;
        chunks.push(remaining.slice(0, splitAt).trim());
        remaining = remaining.slice(splitAt).trim();
    }
    return chunks.filter(Boolean);
}

async function getVoiceGender() {
    const saved = await store.getSetting('global', VOICE_GENDER_SETTING);
    return saved === 'male' ? 'male' : 'female';
}

export async function setVoiceGender(gender) {
    const normalized = String(gender || '').toLowerCase();
    if (!['male', 'female'].includes(normalized)) return false;
    return store.saveSettingVerified('global', VOICE_GENDER_SETTING, normalized);
}

function extractWav(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('Speech provider returned an invalid WAV file.');
    }
    let offset = 12;
    let formatChunk = null;
    let audioData = null;
    while (offset + 8 <= buffer.length) {
        const id = buffer.toString('ascii', offset, offset + 4);
        const size = buffer.readUInt32LE(offset + 4);
        const start = offset + 8;
        const end = start + size;
        if (end > buffer.length) throw new Error('Speech provider returned a truncated WAV file.');
        if (id === 'fmt ') formatChunk = buffer.subarray(offset, end + (size % 2));
        if (id === 'data') audioData = buffer.subarray(start, end);
        offset = end + (size % 2);
    }
    if (!formatChunk || !audioData) throw new Error('Speech provider returned an unsupported WAV layout.');
    return { formatChunk, audioData };
}

function mergeWavBuffers(buffers) {
    const parsed = buffers.map(extractWav);
    const data = Buffer.concat(parsed.map(item => item.audioData));
    const dataHeader = Buffer.alloc(8);
    dataHeader.write('data', 0, 'ascii');
    dataHeader.writeUInt32LE(data.length, 4);
    const riffHeader = Buffer.alloc(12);
    riffHeader.write('RIFF', 0, 'ascii');
    riffHeader.writeUInt32LE(4 + parsed[0].formatChunk.length + dataHeader.length + data.length, 4);
    riffHeader.write('WAVE', 8, 'ascii');
    return Buffer.concat([riffHeader, parsed[0].formatChunk, dataHeader, data]);
}

export async function generateVoiceReply(text, { singing = false } = {}) {
    const apiKey = String(process.env.GROQ_API_KEY || '').trim();
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');
    if (voiceGenerationActive) throw new Error('Another voice reply is already being generated.');
    voiceGenerationActive = true;
    try {
        const gender = await getVoiceGender();
        const voice = gender === 'male' ? 'troy' : 'hannah';
        const direction = singing
            ? '[singsong] [casual Nigerian English cadence] '
            : '[casual Nigerian English cadence] ';
        const chunks = splitSpeechText(text, MAX_SPEECH_INPUT - direction.length);
        if (!chunks.length) throw new Error('There is no text to speak.');
        if (chunks.length > 8) throw new Error('This reply is too long for a single voice note. Ask for a shorter spoken answer.');
        const audioBuffers = [];
        for (const chunk of chunks) {
            const { data } = await axios.post(GROQ_SPEECH_ENDPOINT, {
                model: GROQ_SPEECH_MODEL,
                input: direction + chunk,
                voice,
                response_format: 'wav'
            }, {
                responseType: 'arraybuffer',
                timeout: 20000,
                headers: {
                    Authorization: 'Bearer ' + apiKey,
                    'Content-Type': 'application/json',
                    Accept: 'audio/wav'
                }
            });
            audioBuffers.push(Buffer.from(data));
        }
        return { audio: mergeWavBuffers(audioBuffers), gender, voice, segments: chunks.length, singing };
    } finally {
        voiceGenerationActive = false;
    }
}
