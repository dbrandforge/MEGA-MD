import { spawn } from 'node:child_process';
import axios from 'axios';
import store from './lightweight_store.js';
import { withMediaJobLock } from './mediaJobGate.js';

const VOICE_GENDER_SETTING = 'forgeGuardVoiceGender';
const VOICE_NAME_SETTING = 'forgeGuardVoiceName';
// Gemini TTS prebuilt voices, grouped by how they present. Names are Google's.
export const GEMINI_VOICES = {
    female: ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Callirrhoe', 'Despina', 'Sulafat', 'Vindemiatrix'],
    male: ['Puck', 'Charon', 'Fenrir', 'Orus', 'Enceladus', 'Algenib', 'Alnilam', 'Schedar']
};
const DEFAULT_GEMINI_VOICE = { female: 'Kore', male: 'Puck' };
const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_SPEECH_MODEL = 'canopylabs/orpheus-v1-english';
const MAX_SPEECH_INPUT = 200;
let voiceGenerationActive = false;

export function isSingingRequest(text = '') {
    const value = String(text || '').trim();
    if (!value) return false;
    if (/\b(?:don't|dont|do not|never|no need to)\b.{0,50}\b(?:sing|make|create|generate|compose|write)\b.{0,50}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:don't|dont|do not|never)\s+sing\b/i.test(value)) return false;
    return /\b(?:sing|singing)\b.{0,100}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:make|create|generate|compose|write)\b.{0,80}\b(?:song|music|track|tune)\b/i.test(value)
        || /\b(?:sing for me|sing me|sing this|sing it|sing these lyrics|sing the following|make it sing|turn this into a song|make me a song|create me a song|write me a song)\b/i.test(value);
}

export function isVoiceReplyRequest(text = '') {
    const value = String(text || '');
    if (/\b(?:don't|dont|do not|never|no need for|without)\b.{0,35}\b(?:voice|audio)\b/i.test(value)) return false;
    return isSingingRequest(value)
        || /\b(?:reply|respond|answer|say|read|send|give)\b.{0,45}\b(?:in|with|as|using)\b.{0,18}\b(?:voice(?: note)?|audio)\b/i.test(value)
        || /\b(?:reply|answer|send|give)\b.{0,20}\b(?:voice note|audio)\b/i.test(value)
        || /\bvoice note\b.{0,35}\b(?:reply|answer|send|respond)\b/i.test(value)
        || /\b(?:can|could|would|will)\s+you\b.{0,90}\b(?:using|with|in)\s+(?:a\s+)?voice(?:\s+note)?\b/i.test(value)
        || /\b(?:voice reply|spoken reply|say it as voice)\b/i.test(value)
        || /\b(?:explain|describe|teach|walk me through|tell me about|talk about|discuss|break down|give me|share)\b.{0,120}\b(?:in|with|as|using|via)\b.{0,18}\b(?:voice(?: note)?|audio)\b/i.test(value)
        || /\b(?:tell me about|talk about|discuss|break down|teach me about)\b.{0,100}\b(?:voice note|voice reply|audio)\b/i.test(value);
}

export function canSendVoiceReply({ mediaType = '', aiVoiceReplies = false, identityRole = '' } = {}) {
    return mediaType === 'voice' || aiVoiceReplies === true || identityRole === 'creator';
}

export function shouldReplyWithVoice(text = '', mediaType = '') {
    return mediaType === 'voice' || isVoiceReplyRequest(text);
}

export function extractUserLyrics(text = '') {
    const value = String(text || '');
    const match = value.match(/\b(?:sing for me|sing this|sing these lyrics|sing the following)\b\s*[:,-]?\s*([\s\S]*)$/i);
    const lyrics = String(match?.[1] || '').trim();
    return lyrics.length >= 8 ? lyrics.slice(0, 3000) : '';
}

export function buildSongLyricsPrompt(userRequest = '', userLyrics = '') {
    const suppliedLyrics = String(userLyrics || '').trim().slice(0, 3000);
    if (suppliedLyrics) {
        return `Create a complete original song using these user-provided lyrics. Preserve the supplied words and do not add copyrighted lyrics. Lyrics: ${suppliedLyrics}`;
    }
    const request = String(userRequest || '').trim().slice(0, 500);
    return [
        'Write a complete original vocal song intended to run about 2–3 minutes, not a short jingle or a four-line snippet.',
        'Use a clear song structure with [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Chorus], [Bridge], [Final Chorus], and [Outro] sections.',
        'Write approximately 24–32 singable lines, with a memorable chorus hook that returns naturally. Keep the lyrics under 2,800 characters.',
        'Interpret the request for its exact theme, genre and mood. Include every requested personal name exactly as written.',
        'Write in clear, natural English. Do not imitate an existing song, named artist, or copyrighted lyrics.',
        'USER SONG REQUEST: ' + request
    ].join('\n');
}

export function buildSingsongFallbackText(text = '') {
    const normalized = String(text || '').replace(/\r/g, '').trim();
    if (!normalized) return '';
    const verse = normalized.match(/\[Verse 1\]([\s\S]*?)(?=\n\s*\[|$)/i)?.[1]?.trim() || '';
    const chorus = normalized.match(/\[Chorus\]([\s\S]*?)(?=\n\s*\[|$)/i)?.[1]?.trim() || '';
    const selected = [verse, chorus].filter(Boolean).join(' ');
    return (selected || normalized).replace(/\s+/g, ' ').slice(0, 1200);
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
    const saved = await store.saveSettingVerified('global', VOICE_GENDER_SETTING, normalized);
    // A voice name belongs to one gender, so switching gender resets to its default.
    if (saved) await store.saveSettingVerified('global', VOICE_NAME_SETTING, '');
    return saved;
}

export async function getGeminiVoiceName(gender) {
    const saved = String(await store.getSetting('global', VOICE_NAME_SETTING) || '');
    return GEMINI_VOICES[gender]?.find(name => name.toLowerCase() === saved.toLowerCase()) || DEFAULT_GEMINI_VOICE[gender];
}

export async function setGeminiVoiceName(gender, name) {
    const match = GEMINI_VOICES[gender]?.find(item => item.toLowerCase() === String(name || '').toLowerCase());
    if (!match) return false;
    const genderSaved = await store.saveSettingVerified('global', VOICE_GENDER_SETTING, gender);
    return genderSaved && await store.saveSettingVerified('global', VOICE_NAME_SETTING, match);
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

async function convertWavToOpus(wavBuffer) {
    return new Promise((resolve, reject) => {
        const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-application', 'voip', '-f', 'ogg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
        const chunks = [];
        let stderr = '';
        child.stdout?.on('data', chunk => chunks.push(Buffer.from(chunk)));
        child.stderr?.on('data', chunk => { stderr += Buffer.from(chunk).toString('utf8').slice(0, 1000); });
        child.once('error', reject);
        child.once('close', code => {
            const audio = Buffer.concat(chunks);
            if (code === 0 && audio.length >= 4 && audio.toString('ascii', 0, 4) === 'OggS') return resolve(audio);
            reject(new Error('ffmpeg could not convert voice audio to WhatsApp Opus: ' + (stderr || 'conversion failed').slice(0, 180)));
        });
        child.stdin?.end(wavBuffer);
    });
}
const GEMINI_TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_TTS_MODEL = String(process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim();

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

async function generateGeminiSpeech(text, gender) {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');
    const chunks = splitSpeechText(text, 1200);
    if (!chunks.length) throw new Error('There is no text to speak.');
    if (chunks.length > 8) throw new Error('This reply is too long for a single voice note. Ask for a shorter spoken answer.');
    const voice = await getGeminiVoiceName(gender === 'male' ? 'male' : 'female');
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
                        style: 'Speak in clear, natural standard English with a warm, smooth and expressive Nigerian English cadence. Avoid stiff corporate or boardroom delivery. For affectionate or playful wording, use a soft, gently teasing warmth; for factual explanations, stay clear and confident. Use a relaxed moderate pace, articulate every word, and preserve the exact transcript without adding or omitting words.'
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
    return { audio: await convertWavToOpus(mergeWavBuffers(audioBuffers)), voice, segments: chunks.length, provider: 'gemini', mimetype: 'audio/ogg; codecs=opus' };
}

async function generateGroqSpeech(text, { singing = false, gender = 'female' } = {}) {
    if (process.env.GROQ_TTS_ENABLED !== 'true') {
        const error = new Error('Groq TTS is disabled unless its paid usage is explicitly enabled.');
        error.code = 'GROQ_TTS_DISABLED';
        throw error;
    }
    const apiKey = String(process.env.GROQ_API_KEY || '').trim();
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');
    const voice = gender === 'male' ? 'troy' : 'hannah';
    const direction = singing
        ? '[singsong] '
        : '[casual] ';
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
    return { audio: await convertWavToOpus(mergeWavBuffers(audioBuffers)), gender, voice, segments: chunks.length, provider: 'groq', singing, mimetype: 'audio/ogg; codecs=opus' };
}

export async function generateVoiceReply(text, { singing = false, senderId = '' } = {}) {
    const run = async () => {
        if (voiceGenerationActive) throw new Error('Another voice reply is already being generated.');
        voiceGenerationActive = true;
        try {
            const gender = await getVoiceGender();
            // Full songs use the separate music providers. This path is only the
            // short Orpheus sing-song voice-note fallback after music is unavailable.
            if (singing) {
                const singsong = await generateGroqSpeech(text, { singing: true, gender });
                return { ...singsong, gender, singing: true, mimetype: 'audio/ogg; codecs=opus' };
            }
            try {
                const spoken = await generateGeminiSpeech(text, gender);
                return { ...spoken, gender, singing: false, mimetype: 'audio/ogg; codecs=opus' };
            } catch (geminiError) {
                console.warn('[Chatbot Voice] Gemini TTS failed; trying Groq fallback:', String(geminiError?.response?.status || geminiError?.code || geminiError?.message || 'unknown').slice(0, 120));
                const fallback = await generateGroqSpeech(text, { singing: false, gender });
                return { ...fallback, fallbackFrom: 'gemini', mimetype: 'audio/ogg; codecs=opus' };
            }
        } finally {
            voiceGenerationActive = false;
        }
    };
    const normalizedSenderId = String(senderId || '').trim();
    return normalizedSenderId ? withMediaJobLock(normalizedSenderId, run) : run();
}
