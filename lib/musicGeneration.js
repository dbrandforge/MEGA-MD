import axios from 'axios';

const DEFAULT_HF_SPACE_URL = 'https://ace-music-ace-step-v1-5.hf.space';
const MAX_AUDIO_BYTES = 18 * 1024 * 1024;
const HF_TIMEOUT_MS = 240000;
let activeMusicJobs = 0;

function getHeaders(token, json = false) {
    return {
        ...(token ? { 'X-HF-Authorization': 'Bearer ' + token } : {}),
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        Accept: 'application/json, text/event-stream, audio/*'
    };
}

function parseSseResult(raw) {
    const text = String(raw || '');
    const blocks = text.split(/\r?\n\r?\n/).reverse();
    for (const block of blocks) {
        const event = block.match(/^event:\s*(\S+)/m)?.[1] || '';
        const data = block.split(/\r?\n/).filter(line => line.startsWith('data:'))
            .map(line => line.slice(5).trim()).join('\n');
        if (!data) continue;
        if (event === 'error') throw new Error('Hugging Face music generation failed in the Space.');
        if (event && event !== 'complete') continue;
        try { return JSON.parse(data); } catch { return data; }
    }
    throw new Error('Hugging Face returned no completed generation result.');
}

export function collectAudioReferences(value, found = []) {
    if (!value || found.length > 12) return found;
    if (typeof value === 'string') {
        if ((/^https?:\/\//i.test(value) || value.startsWith('/gradio_api/file=') || value.startsWith('/file=')) && /(?:\.(?:wav|mp3|ogg|flac|m4a)(?:[?#]|$)|\/file=)/i.test(value)) found.push(value);
        return found;
    }
    if (Array.isArray(value)) {
        for (const item of value) collectAudioReferences(item, found);
        return found;
    }
    if (typeof value === 'object') {
        const url = typeof value.url === 'string' ? value.url : '';
        const filePath = typeof value.path === 'string' ? value.path : '';
        const path = url || filePath || (typeof value.name === 'string' ? value.name : '');
        const mime = String(value.mime_type || value.mimeType || value.type || value.meta?.mime_type || '').toLowerCase();
        const filename = String(value.orig_name || value.name || filePath || url || '');
        const isAudio = /audio|wav|mpeg|ogg|flac|mp3|m4a/.test(mime) || /\.(?:wav|mp3|ogg|flac|m4a)(?:[?#]|$)/i.test(filename);
        const isGradioFileUrl = typeof path === 'string' && (/^\/(?:gradio_api\/)?file=/i.test(path) || /^https?:\/\/[^/]+\/(?:gradio_api\/)?file=/i.test(path));
        if ((isAudio || isGradioFileUrl) && typeof path === 'string') {
            // Gradio FileData can expose a relative URL or only a server-side /tmp path.
            if (/^\/tmp\//i.test(path)) found.push('/gradio_api/file=' + path);
            else if (/^\/(?:gradio_api\/)?file=/i.test(path) || /^https?:\/\//i.test(path)) found.push(path);
        }
        for (const [key, child] of Object.entries(value)) {
            if (['url', 'path', 'name'].includes(key)) continue;
            collectAudioReferences(child, found);
        }
    }
    return found;
}

function getEndpointParameters(endpoint) {
    return Array.isArray(endpoint?.parameters) ? endpoint.parameters : [];
}

function chooseMusicEndpoint(info) {
    const endpoints = info?.named_endpoints && typeof info.named_endpoints === 'object'
        ? Object.entries(info.named_endpoints)
        : [];
    const candidates = endpoints.map(([name, endpoint]) => {
        const params = getEndpointParameters(endpoint);
        const names = params.map(item => String(item?.parameter_name || '').toLowerCase());
        const hasLyrics = names.some(name => name.includes('lyric'));
        const hasCaption = names.some(name => /caption|prompt|description|simple_query/.test(name));
        const returns = Array.isArray(endpoint?.returns) ? endpoint.returns : [];
        const audioOutput = returns.some(item => /audio|file/i.test(String(item?.component || item?.type || item?.label || '')));
        return { name, endpoint, params, score: (hasLyrics ? 10 : 0) + (hasCaption ? 6 : 0) + (audioOutput ? 3 : 0) };
    }).filter(item => item.score >= 16);
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0] || null;
}

function buildEndpointData(endpoint, { prompt, lyrics, instrumental }) {
    return endpoint.params.map(parameter => {
        const name = String(parameter?.parameter_name || '').toLowerCase();
        if (/^lyrics?$/.test(name) || name.includes('lyric')) return lyrics;
        if (/caption|prompt|description|simple_query/.test(name)) return prompt;
        if (name.includes('vocal_language') || name.includes('language')) return 'en';
        if (name.includes('audio_duration') || name === 'duration') return 120;
        if (name.includes('batch_size')) return 1;
        if (name.includes('instrumental')) return instrumental;
        if (name.includes('task_type')) return 'text2music';
        if (name.includes('generation_mode')) return 'Custom';
        if (name.includes('audio_format')) return 'mp3';
        if (name.includes('think_checkbox') || name.includes('autogen') || name.includes('auto_score') || name.includes('auto_lrc')) return false;
        if (name.includes('random_seed')) return true;
        if (name.includes('seed')) return -1;
        return parameter?.parameter_default ?? null;
    });
}

function normalizeAudioUrl(reference, baseUrl) {
    if (typeof reference !== 'string' || !reference.trim()) return '';
    try {
        const url = new URL(reference, baseUrl);
        return url.protocol === 'https:' ? url.toString() : '';
    } catch {
        return '';
    }
}

async function downloadAudio(url, headers, trustedOrigin) {
    let safeHeaders = {};
    try {
        if (new URL(url).origin === new URL(trustedOrigin).origin) safeHeaders = headers || {};
    } catch {}
    const response = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 45000,
        maxContentLength: MAX_AUDIO_BYTES,
        maxBodyLength: MAX_AUDIO_BYTES,
        headers: { ...safeHeaders, Accept: 'audio/*, application/octet-stream' }
    });
    const audio = Buffer.from(response.data);
    if (audio.length < 128 || audio.length > MAX_AUDIO_BYTES) throw new Error('Music provider returned an invalid or oversized audio file.');
    const signature = audio.toString('ascii', 0, 4);
    const isMp3 = audio.subarray(0, 3).toString('ascii') === 'ID3'
        || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0);
    if (!['RIFF', 'OggS', 'fLaC'].includes(signature) && !isMp3) {
        throw new Error('Music provider returned data that is not a recognized audio file.');
    }
    const mimetype = signature === 'OggS' ? 'audio/ogg'
        : signature === 'fLaC' ? 'audio/flac'
            : isMp3 ? 'audio/mpeg' : 'audio/wav';
    const extension = mimetype === 'audio/ogg' ? 'ogg'
        : mimetype === 'audio/flac' ? 'flac'
            : mimetype === 'audio/mpeg' ? 'mp3' : 'wav';
    return { audio, mimetype, extension };
}

async function generateWithHuggingFace({ prompt, lyrics, instrumental }) {
    const token = String(process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN || '').trim();
    if (!token) throw new Error('HUGGINGFACE_API_TOKEN is not configured.');
    const baseUrl = String(process.env.HF_MUSIC_SPACE_URL || DEFAULT_HF_SPACE_URL).replace(/\/$/, '');
    const headers = getHeaders(token);
    const infoResponse = await axios.get(baseUrl + '/gradio_api/info', { timeout: 20000, headers });
    const selected = chooseMusicEndpoint(infoResponse.data);
    if (!selected) throw new Error('The Hugging Face Space did not expose a compatible lyrics-to-audio endpoint.');
    const endpointName = selected.name.replace(/^\//, '');
    let submissionAccepted = false;
    try {
        const submission = await axios.post(
            baseUrl + '/gradio_api/call/' + encodeURIComponent(endpointName),
            { data: buildEndpointData(selected, { prompt, lyrics, instrumental }) },
            { timeout: 30000, headers: getHeaders(token, true) }
        );
        submissionAccepted = true;
        const eventId = String(submission.data?.event_id || '').trim();
        if (!eventId) throw new Error('Hugging Face did not return a generation job ID.');
        const resultResponse = await axios.get(
            baseUrl + '/gradio_api/call/' + encodeURIComponent(endpointName) + '/' + encodeURIComponent(eventId),
            { timeout: HF_TIMEOUT_MS, headers, responseType: 'text' }
        );
        const result = parseSseResult(resultResponse.data);
        const references = collectAudioReferences(result);
        const audioUrl = references.map(reference => normalizeAudioUrl(reference, baseUrl)).find(Boolean);
        if (!audioUrl) throw new Error('Hugging Face completed the job but returned no downloadable audio file.');
        const downloaded = await downloadAudio(audioUrl, headers, baseUrl);
        return { ...downloaded, provider: 'huggingface', instrumental };
    } catch (error) {
        if (submissionAccepted || ['ECONNABORTED', 'ETIMEDOUT'].includes(String(error?.code || '').toUpperCase())) error.providerRequestStarted = true;
        throw error;
    }
}

function findFreeAiAudioUrl(payload) {
    const candidates = [];
    const visit = (value, depth = 0) => {
        if (!value || depth > 6 || candidates.length > 30) return;
        if (typeof value === 'string') {
            if (/^(?:https?:\/\/|\/)/i.test(value)) candidates.push(value);
            return;
        }
        if (Array.isArray(value)) {
            for (const item of value) visit(item, depth + 1);
            return;
        }
        if (typeof value !== 'object') return;
        for (const [key, child] of Object.entries(value)) {
            if (/^(?:audio_url|output_url|download_url|url|first_audio_path|audio_path|path)$/i.test(key)) {
                if (typeof child === 'string') candidates.push(child);
                else visit(child, depth + 1);
            } else if (/^(?:audio_paths|audios|audio|output|outputs|result|data)$/i.test(key)) {
                visit(child, depth + 1);
            }
        }
    };
    visit(payload);
    return candidates.find(value => {
        try {
            const url = new URL(value, 'https://api.free.ai');
            return url.protocol === 'https:' && (url.origin === 'https://api.free.ai' || /^https?:\/\//i.test(value));
        } catch {
            return false;
        }
    }) || '';
}

function findFreeAiJobId(payload) {
    const values = [payload?.job_id, payload?.id, payload?.task_id, payload?.data?.job_id, payload?.data?.id, payload?.data?.task_id];
    return values.find(value => typeof value === 'string' || typeof value === 'number') || '';
}

export async function generateWithFreeAi({ prompt, lyrics, instrumental }) {
    const apiKey = String(process.env.FREE_AI_API_KEY || process.env.FREEAI_API_KEY || '').trim();
    if (!apiKey) throw new Error('FREE_AI_API_KEY is not configured.');
    const body = instrumental
        ? { model: 'audioldm2', prompt: prompt + ', instrumental only, no singing, no vocals', duration: 120 }
        : { prompt: prompt + ', original song with expressive lead vocals and full instrumental backing', lyrics, duration: 120, vocal_language: 'en', audio_format: 'mp3' };
    const endpoint = instrumental ? '/v1/music/generate/' : '/v1/music/generate/ace-step/';
    const headers = { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' };
    let submissionAccepted = false;
    try {
        const submitted = await axios.post('https://api.free.ai' + endpoint, body, { timeout: 120000, headers });
        submissionAccepted = true;
        let audioUrl = findFreeAiAudioUrl(submitted.data);
        const jobId = findFreeAiJobId(submitted.data);
        if (!audioUrl && jobId) {
            const deadline = Date.now() + 120000;
            let firstPoll = true;
            while (Date.now() < deadline) {
                if (!firstPoll) await new Promise(resolve => setTimeout(resolve, 5000));
                firstPoll = false;
                const statusResponse = await axios.get('https://api.free.ai/v1/status/' + encodeURIComponent(String(jobId)) + '/', {
                    timeout: 15000, headers: { Authorization: 'Bearer ' + apiKey }
                });
                const status = statusResponse.data;
                audioUrl = findFreeAiAudioUrl(status);
                const state = String(status?.status || status?.state || status?.data?.status || '').toLowerCase();
                if (audioUrl) break;
                if (['failed', 'error', 'cancelled'].includes(state)) throw new Error('FreeAI music generation failed at the provider.');
            }
        }
        if (!audioUrl) throw new Error('FreeAI did not return a completed audio file.');
        const downloaded = await downloadAudio(new URL(audioUrl, 'https://api.free.ai').toString(), {}, 'https://api.free.ai');
        return { ...downloaded, provider: 'free-ai', instrumental };
    } catch (error) {
        if (submissionAccepted || ['ECONNABORTED', 'ETIMEDOUT'].includes(String(error?.code || '').toUpperCase())) error.providerRequestStarted = true;
        throw error;
    }
}

export async function generateMusicTrack({ prompt, lyrics = '', instrumental = false } = {}) {
    const description = String(prompt || '').trim().slice(0, 900);
    const songLyrics = String(lyrics || '').trim().slice(0, 3500);
    if (!description) throw new Error('A music description is required.');
    if (!instrumental && !songLyrics) throw new Error('Vocal music requires lyrics.');
    if (activeMusicJobs >= 1) throw new Error('Music generation is busy. Please try again shortly.');
    activeMusicJobs++;
    let providerRequestStarted = false;
    const failures = [];
    try {
        const providers = [
            ['huggingface', generateWithHuggingFace],
            ['free-ai', generateWithFreeAi]
        ];
        for (const [provider, generate] of providers) {
            try {
                const result = await generate({ prompt: description, lyrics: songLyrics, instrumental });
                return { ...result, fileName: 'forge-guard-original-song.' + result.extension, provider };
            } catch (error) {
                if (error?.providerRequestStarted) providerRequestStarted = true;
                // The HF job is submitted after the metadata lookup; preserve the
                // daily allowance once a provider has accepted work, even if delivery fails.
                if (provider === 'huggingface' && error?.submissionAccepted) providerRequestStarted = true;
                failures.push(provider + ': ' + String(error?.message || error).slice(0, 140));
                console.warn('[Chatbot Music] ' + provider + ' failed:', String(error?.message || error).slice(0, 140));
            }
        }
        const error = new Error('All full-song providers failed. ' + failures.join(' | '));
        error.providerRequestStarted = providerRequestStarted;
        throw error;
    } finally {
        activeMusicJobs = Math.max(0, activeMusicJobs - 1);
    }
}
