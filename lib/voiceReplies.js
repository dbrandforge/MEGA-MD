import axios from 'axios';
import { spawn } from 'node:child_process';
import store from './lightweight_store.js';

const VOICE_GENDER_SETTING = 'forgeGuardVoiceGender';
const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_SPEECH_MODEL = 'canopylabs/orpheus-v1-english';
const MAX_SPEECH_INPUT = 200;
const GEMINI_TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_TTS_MODEL = String(process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim();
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

export function shouldReplyWithVoice(text = '', mediaType = '') {
    return mediaType === 'voice' || isVoiceReplyRequest(text);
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

export function buildOrpheusInput(text, { singing = false } = {}) {
    const direction = singing
        ? '[singsong] '
        : '[clear, natural standard English pronunciation; no Pidgin or code-switching] ';
    const source = String(text || '');
    const prepared = singing
        ? source
            .replace(/\[(?:verse|chorus|bridge|outro|pre-chorus)[^\]]*\]/gi, '')
            .replace(/\r\n?/g, '\n')
            .split('\n')
            .map(line => line.trim())
            .filter(Boolean)
            .join('. ')
        : source;
    return { direction, text: direction + prepared };
}


function extractGeminiAudio(payload) {
    if (typeof payload?.output_audio?.data === 'string') return Buffer.from(payload.output_audio.data, 'base64');
    const steps = Array.isArray(payload?.steps) ? payload.steps : [];
    for (let i = steps.length - 1; i >= 0; i--) {
        const contents = Array.isArray(steps[i]?.content) ? steps[i].content : [];
        const audio = contents.find(item => item?.type === 'audio' && typeof item?.data === 'string');
        if (audio) return Buffer.from(audio.data, 'base64');
    }
    throw new Error('Gemini TTS returned no audio data.');
}

async function generateGeminiSpeech(text, gender, { singing = false } = {}) {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');
    const chunks = splitSpeechText(text, 1200);
    if (!chunks.length) throw new Error('There is no text to speak.');
    if (chunks.length > 8) throw new Error('This reply is too long for a single voice note. Ask for a shorter spoken answer.');
    const voice = gender === 'male' ? 'Puck' : 'Kore';
    const audioBuffers = [];
    for (const chunk of chunks) {
        const { data } = await axios.post(GEMINI_TTS_ENDPOINT, {
            model: GEMINI_TTS_MODEL,
            input: [{
                type: 'user_input',
                content: [{
                    type: 'text',
                    text: chunk,
                    annotations: [{
                        type: 'speech_metadata',
                        style: singing
                            ? 'Deliver this as a playful, melodic sing-song vocal performance rather than ordinary speech. Use rhythmic phrasing, expressive pitch movement, sustained phrase endings and a light tuneful lilt. Keep every word intelligible and preserve the exact supplied words. Do not invent lyrics or add words. This is a short a cappella vocal performance with no instrumental accompaniment.'
                            : 'Speak clearly and naturally in a warm, conversational Nigerian English accent. Use a moderate pace, articulate every word, and preserve the exact transcript without adding or omitting words.'
                    }]
                }]
            }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice }] }
        }, {
            timeout: 30000,
            headers: {
                'x-goog-api-key': apiKey,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            }
        });
        audioBuffers.push(extractGeminiAudio(data));
    }
    return { wav: mergeWavBuffers(audioBuffers), voice, segments: chunks.length };
}

async function generateGroqVoiceReply(text, gender, singing) {
    const apiKey = String(process.env.GROQ_API_KEY || '').trim();
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured. Free.ai voice fallback is disabled.');
    const voice = gender === 'male' ? 'troy' : 'hannah';
    const { direction, text: preparedText } = buildOrpheusInput(text, { singing });
    const chunks = splitSpeechText(preparedText.slice(direction.length), MAX_SPEECH_INPUT - direction.length);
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
    return { audio, gender, voice, segments: chunks.length, provider: 'groq', singing, mimetype: 'audio/ogg; codecs=opus' };
}

export async function generateVoiceReply(text, { singing = false } = {}) {
    if (voiceGenerationActive) throw new Error('Another voice reply is already being generated.');
    voiceGenerationActive = true;
    try {
        const gender = await getVoiceGender();
        try {
            const generated = await generateGeminiSpeech(text, gender, { singing });
            const audio = await convertToWhatsAppVoice(generated.wav);
            return {
                audio, gender, voice: generated.voice, segments: generated.segments,
                provider: 'gemini', singing, mimetype: 'audio/ogg; codecs=opus'
            };
        } catch (geminiError) {
            console.warn(`[Chatbot Voice] Gemini ${singing ? 'sing-song' : 'TTS'} failed; trying Groq fallback:`, String(geminiError?.response?.status || geminiError?.code || geminiError?.message || 'unknown').slice(0, 120));
            return { ...(await generateGroqVoiceReply(text, gender, singing)), fallbackFrom: 'gemini' };
        }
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
    ].join('\n');
}
