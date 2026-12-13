import axios from 'axios';
import { spawn } from 'node:child_process';
import store from './lightweight_store.js';

const VOICE_GENDER_SETTING = 'forgeGuardVoiceGender';
const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_SPEECH_MODEL = 'canopylabs/orpheus-v1-english';
const MAX_SPEECH_INPUT = 200;
const FREE_AI_BASE = 'https://api.free.ai';
let voiceGenerationActive = false;

export function isSingingRequest(text = '') {
    const value = String(text || '').trim();
    if (!value) return false;
    if (/\b(?:don't|dont|do not|never|no need to)\b.{0,50}\b(?:sing|make|create|generate|compose|write)\b.{0,50}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:don't|dont|do not|never)\s+sing\b/i.test(value)) return false;

    // Match natural phrasing such as "sing a love song with the name X".
    // The previous pattern consumed "a love song" as an optional phrase,
    // then incorrectly required a second "song" token.
    return /\b(?:sing|singing)\b.{0,100}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:make|create|generate|compose|write)\b.{0,80}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:sing for me|sing me|sing this|sing it|sing these lyrics|sing the following|make it sing|turn this into a song|make me a song|create me a song|write me a song)\b/i.test(value);
}

export function isVoiceReplyRequest(text = '') {
    const value = String(text || '');
    if (/\b(?:don't|dont|do not|never|no|no need for|without|not)\b.{0,45}\b(?:voice|audio|voice note)\b/i.test(value)) return false;
    return isSingingRequest(value)
        || /\b(?:reply|respond|answer|say|read|send|give|explain|describe|tell me)\b.{0,90}\b(?:in|with|as|by)\b.{0,20}\b(?:a?\s*voice(?:\s*note)?|audio|spoken)\b/i.test(value)
        || /\b(?:voice note|voice message|audio reply|voice reply|spoken reply)\b/i.test(value)
        || /\b(?:voice note|audio|spoken)\b.{0,45}\b(?:reply|answer|response|explanation|explain|describe|tell me)\b/i.test(value)
        || /\b(?:send|give|play)\s+(?:me\s+)?audio\b/i.test(value)
        || /\b(?:spoken explanation|spoken response|spoken answer)\b/i.test(value);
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

async function convertToWhatsAppVoice(buffer) {
    return new Promise((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', [
            '-hide_banner', '-loglevel', 'error', '-i', 'pipe:0',
            '-vn', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'on',
            '-application', 'voip', '-f', 'ogg', 'pipe:1'
        ], { stdio: ['pipe', 'pipe', 'ignore'] });
        const chunks = [];
        let total = 0;
        const timer = setTimeout(() => {
            ffmpeg.kill('SIGKILL');
            reject(new Error('Voice-note audio conversion timed out.'));
        }, 20000);
        ffmpeg.stdout.on('data', chunk => {
            total += chunk.length;
            if (total > 12 * 1024 * 1024) {
                ffmpeg.kill('SIGKILL');
                clearTimeout(timer);
                reject(new Error('Converted voice note exceeded the size limit.'));
                return;
            }
            chunks.push(chunk);
        });
        ffmpeg.on('error', error => {
            clearTimeout(timer);
            reject(new Error('Voice-note conversion is unavailable: ' + String(error?.code || error?.message || 'ffmpeg error')));
        });
        ffmpeg.on('close', code => {
            clearTimeout(timer);
            const output = Buffer.concat(chunks);
            if (code !== 0 || output.length < 128 || output.toString('ascii', 0, 4) !== 'OggS') {
                reject(new Error('Could not convert generated speech to WhatsApp voice-note format.'));
                return;
            }
            resolve(output);
        });
        ffmpeg.stdin.on('error', () => {});
        ffmpeg.stdin.end(buffer);
    });
}

async function generateFreeAiSpeech(text, gender) {
    const apiKey = String(process.env.FREE_AI_API_KEY || '').trim();
    if (!apiKey) throw new Error('No speech provider is configured.');
    const { data } = await axios.post(FREE_AI_BASE + '/v1/tts/', {
        text: String(text || '').slice(0, 2500),
        model: 'kokoro',
        voice: gender === 'male' ? 'am_michael' : 'af_heart'
    }, {
        timeout: 30000,
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
    });
    const audioUrl = data?.audio_url || data?.url || data?.data?.audio_url;
    if (!audioUrl || (() => { try { return new URL(audioUrl).protocol !== 'https:'; } catch { return true; } })()) throw new Error('Free.ai TTS returned no valid audio URL.');
    const audio = await axios.get(audioUrl, {
        responseType: 'arraybuffer', timeout: 30000, maxContentLength: 12 * 1024 * 1024,
        headers: { Accept: 'audio/*' }
    });
    const buffer = Buffer.from(audio.data);
    if (buffer.length < 64 || buffer.length > 12 * 1024 * 1024) throw new Error('Free.ai returned an invalid or oversized audio file.');
    return buffer;
}

export async function generateVoiceReply(text) {
    if (voiceGenerationActive) throw new Error('Another voice reply is already being generated.');
    voiceGenerationActive = true;
    try {
        const gender = await getVoiceGender();
        const voice = gender === 'male' ? 'troy' : 'hannah';
        const apiKey = String(process.env.GROQ_API_KEY || '').trim();
        if (apiKey) {
            try {
                const direction = '[clear, natural standard English pronunciation; no Pidgin or code-switching] ';
                const chunks = splitSpeechText(text, MAX_SPEECH_INPUT - direction.length);
                if (!chunks.length) throw new Error('There is no text to speak.');
                if (chunks.length > 8) throw new Error('This reply is too long for a single voice note. Ask for a shorter spoken answer.');
                const audioBuffers = [];
                for (const chunk of chunks) {
                    const { data } = await axios.post(GROQ_SPEECH_ENDPOINT, {
                        model: GROQ_SPEECH_MODEL, input: direction + chunk, voice, response_format: 'wav'
                    }, {
                        responseType: 'arraybuffer', timeout: 20000,
                        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', Accept: 'audio/wav' }
                    });
                    audioBuffers.push(Buffer.from(data));
                }
                const wav = mergeWavBuffers(audioBuffers);
                const audio = await convertToWhatsAppVoice(wav);
                return { audio, gender, voice, segments: chunks.length, provider: 'groq', mimetype: 'audio/ogg; codecs=opus' };
            } catch (error) {
                console.warn('[Chatbot Voice] Groq TTS failed; trying Free.ai fallback:', String(error?.response?.status || error?.code || error?.message || 'unknown').slice(0, 100));
            }
        }
        const sourceAudio = await generateFreeAiSpeech(text, gender);
        const audio = await convertToWhatsAppVoice(sourceAudio);
        return { audio, gender, voice: gender === 'male' ? 'am_michael' : 'af_heart', segments: 1, provider: 'free-ai', mimetype: 'audio/ogg; codecs=opus' };
    } finally {
        voiceGenerationActive = false;
    }
}


export function buildSongLyricsPrompt(userRequest = '', userLyrics = '') {
    const suppliedLyrics = String(userLyrics || '').trim().slice(0, 900);
    if (suppliedLyrics) {
        return `Perform these user-provided lyrics as a short, original vocal performance. Preserve the supplied words and do not add copyrighted lyrics. Lyrics: ${suppliedLyrics}`;
    }
    const request = String(userRequest || '').trim().slice(0, 500);
    return [
        'Write original lyrics for a short, complete vocal song. Use clear [Verse 1] and [Chorus] sections, 8–12 lines total, with a memorable repeatable hook.',
        'Interpret the user request below for its exact theme, genre, mood and every requested name. Include each requested name exactly as written.',
        'Write entirely in clear, natural standard English. Do not use Nigerian Pidgin, slang or code-switching. Do not imitate an existing song or named artist. Keep the lyrics under 900 characters.',
        'USER SONG REQUEST: ' + request
    ].join('\\n');
}
