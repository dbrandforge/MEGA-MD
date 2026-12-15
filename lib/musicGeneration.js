import axios from 'axios';
import { randomUUID } from 'node:crypto';
import { withMediaJobLock } from './mediaJobGate.js';

const DEFAULT_HF_SPACE_URL = 'https://ace-music-ace-step-v1-5.hf.space';
const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
const HF_TIMEOUT_MS = 240000;
let activeMusicJobs = 0;

export function isMusicGenerationInProgress() {
    return activeMusicJobs > 0;
}

function getHeaders(token, json = false) {
    return {
        ...(token ? { 'X-HF-Authorization': 'Bearer ' + token } : {}),
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        Accept: 'application/json, text/event-stream, audio/*'
    };
}

function describePayloadShape(value, depth = 0) {
    if (depth > 4) return Array.isArray(value) ? '[array]' : typeof value;
    if (typeof value === 'string') {
        const kind = /^data:audio\//i.test(value) ? 'inline-audio'
            : /^https?:\/\//i.test(value) ? 'url'
                : /^\/tmp\//i.test(value) ? 'temp-path' : 'text';
        return { type: 'string', length: value.length, kind };
    }
    if (Array.isArray(value)) return { type: 'array', length: value.length, sample: value.slice(0, 3).map(item => describePayloadShape(item, depth + 1)) };
    if (!value || typeof value !== 'object') return typeof value;
    return Object.fromEntries(Object.entries(value).slice(0, 24).map(([key, child]) => [
        key,
        child && typeof child === 'object' ? describePayloadShape(child, depth + 1)
            : typeof child === 'string' ? (child.startsWith('data:audio/') ? '[inline-audio-data]' : '[string]')
                : typeof child
    ]));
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

export function extractInlineAudio(value) {
    let extracted = null;
    const visit = (item, depth = 0) => {
        if (extracted || item == null || depth > 8) return;
        if (typeof item === 'string') {
            const match = item.trim().match(/^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([a-z0-9+/=\r\n]+)$/i);
            if (!match) return;
            const encoded = match[2].replace(/\s+/g, '');
            if (encoded.length > Math.ceil(MAX_AUDIO_BYTES * 4 / 3) + 16) {
                throw new Error('Hugging Face returned inline audio larger than the configured audio limit.');
            }
            const audio = Buffer.from(encoded, 'base64');
            if (audio.length < 128 || audio.length > MAX_AUDIO_BYTES) {
                throw new Error('Hugging Face returned invalid or oversized inline audio.');
            }
            const signature = audio.toString('ascii', 0, 4);
            const isMp3 = audio.subarray(0, 3).toString('ascii') === 'ID3'
                || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0);
            if (!['RIFF', 'OggS', 'fLaC'].includes(signature) && !isMp3) {
                throw new Error('Hugging Face inline payload was not a recognized audio file.');
            }
            const mimetype = signature === 'OggS' ? 'audio/ogg'
                : signature === 'fLaC' ? 'audio/flac'
                    : isMp3 ? 'audio/mpeg' : 'audio/wav';
            const extension = mimetype === 'audio/ogg' ? 'ogg'
                : mimetype === 'audio/flac' ? 'flac'
                    : mimetype === 'audio/mpeg' ? 'mp3' : 'wav';
            extracted = { audio, mimetype, extension };
            return;
        }
        if (Array.isArray(item)) {
            for (const child of item) visit(child, depth + 1);
            return;
        }
        if (typeof item === 'object') {
            for (const child of Object.values(item)) visit(child, depth + 1);
        }
    };
    visit(value);
    return extracted;
}

export function collectAudioReferences(value, found = []) {
    if (!value || found.length > 12) return found;
    if (typeof value === 'string') {
        const candidate = value.trim();
        if (/^\/tmp\//i.test(candidate)) {
            if (/^\/tmp\/gradio\//i.test(candidate)) found.push('/gradio_api/file=' + candidate);
            else found.push('/v1/audio?path=' + encodeURIComponent(candidate));
        } else if ((/^https?:\/\//i.test(candidate) || candidate.startsWith('/gradio_api/file=') || candidate.startsWith('/file=') || candidate.startsWith('/v1/audio?path=')) &&
            (/(?:\.(?:wav|mp3|ogg|flac|m4a)(?:[?#]|$)|\/file=|\/v1\/audio\?path=)/i.test(candidate))) {
            found.push(candidate);
        }
        return found;
    }
    if (Array.isArray(value)) {
        for (const item of value) collectAudioReferences(item, found);
        return found;
    }
    if (typeof value === 'object') {
        const url = typeof value.url === 'string' ? value.url : '';
        const filePath = typeof value.path === 'string' ? value.path : '';
        const path = url || filePath || (typeof value.first_audio_path === 'string' ? value.first_audio_path : '');
        const mime = String(value.mime_type || value.mimeType || value.type || value.meta?.mime_type || '').toLowerCase();
        const filename = String(value.orig_name || value.name || filePath || url || '');
        const gradioFileData = value.meta?._type === 'gradio.FileData' || value._type === 'gradio.FileData';
        const isAudio = /audio|wav|mpeg|ogg|flac|mp3|m4a/.test(mime) || /\.(?:wav|mp3|ogg|flac|m4a)(?:[?#]|$)/i.test(filename);
        const isGradioFileUrl = typeof path === 'string' && (/^\/(?:gradio_api\/)?file=/i.test(path) || /^https?:\/\/[^/]+\/(?:gradio_api\/)?file=/i.test(path));
        if ((isAudio || isGradioFileUrl || (gradioFileData && typeof path === 'string' && path)) && typeof path === 'string') {
            if (/^\/tmp\/gradio\//i.test(path)) found.push('/gradio_api/file=' + path);
            else if (/^\/tmp\//i.test(path)) found.push('/v1/audio?path=' + encodeURIComponent(path));
            else if (/^\/(?:gradio_api\/)?file=/i.test(path) || /^https?:\/\//i.test(path) || /^\/v1\/audio\?path=/i.test(path)) found.push(path);
        }
        for (const [key, child] of Object.entries(value)) {
            if (['url', 'path'].includes(key)) continue;
            collectAudioReferences(child, found);
        }
    }
    return [...new Set(found)];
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
        timeout: 90000,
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

function findHuggingFaceJobId(payload) {
    const values = [payload?.job_id, payload?.task_id, payload?.id, payload?.data?.job_id, payload?.data?.task_id, payload?.data?.id];
    return values.find(value => typeof value === 'string' || typeof value === 'number') || '';
}

async function generateWithHuggingFaceGradio({ baseUrl, token, prompt, lyrics, instrumental }) {
    let submissionAccepted = false;
    const headers = getHeaders(token, true);
    try {
        const infoResponse = await axios.get(baseUrl + '/gradio_api/info', {
            timeout: 20000, headers: getHeaders(token)
        });
        const info = infoResponse.data?.data || infoResponse.data;
        const endpoint = chooseMusicEndpoint(info);
        if (!endpoint) throw new Error('Hugging Face Space exposes no lyrics-capable music endpoint.');
        const configResponse = await axios.get(baseUrl + '/config', {
            timeout: 20000, headers: getHeaders(token)
        });
        const config = configResponse.data?.data || configResponse.data;
        const dependencies = Array.isArray(config?.dependencies) ? config.dependencies : [];
        const endpointName = String(endpoint.name || '');
        const normalizedEndpointName = endpointName.startsWith('/') ? endpointName.slice(1) : endpointName;
        const dependency = dependencies.find(item => item?.api_name === endpoint.name)
            || dependencies.find(item => {
                const name = String(item?.api_name || '');
                return (name.startsWith('/') ? name.slice(1) : name) === normalizedEndpointName;
            });
        if (!dependency || !Number.isInteger(Number(dependency.id))) {
            throw new Error('Hugging Face Gradio config did not expose the selected music endpoint index.');
        }
        const endpointData = buildEndpointData(endpoint, { prompt, lyrics, instrumental });
        const apiName = endpointName.replace(/^\/+/, '');
        let payload;
        let modernRouteUnavailable = false;
        try {
            const joined = await axios.post(baseUrl + '/gradio_api/call/' + encodeURIComponent(apiName), {
                data: endpointData
            }, { timeout: 30000, headers });
            submissionAccepted = true;
            const eventId = joined.data?.event_id || joined.data?.eventId || '';
            if (!eventId) throw new Error('Hugging Face Gradio call did not return an event ID.');
            const completed = await axios.get(
                baseUrl + '/gradio_api/call/' + encodeURIComponent(apiName) + '/' + encodeURIComponent(String(eventId)),
                {
                    timeout: HF_TIMEOUT_MS,
                    responseType: 'text',
                    headers: { ...getHeaders(token), Accept: 'text/event-stream' }
                }
            );
            payload = parseSseResult(completed.data);
        } catch (error) {
            if (submissionAccepted || ![404, 405].includes(Number(error?.response?.status))) throw error;
            modernRouteUnavailable = true;
        }
        if (modernRouteUnavailable) {
            // Older Gradio Spaces may expose only the legacy queue/join endpoint.
            const sessionHash = randomUUID();
            const joined = await axios.post(baseUrl + '/gradio_api/queue/join', {
                data: endpointData,
                fn_index: Number(dependency.id),
                session_hash: sessionHash,
            }, { timeout: 30000, headers });
            submissionAccepted = true;
            const eventId = joined.data?.event_id || joined.data?.eventId || '';
            const queueUrl = baseUrl + '/gradio_api/queue/data?session_hash=' + encodeURIComponent(sessionHash)
                + (eventId ? '&event_id=' + encodeURIComponent(String(eventId)) : '');
            const completed = await axios.get(queueUrl, {
                timeout: HF_TIMEOUT_MS,
                responseType: 'text',
                headers: { ...getHeaders(token), Accept: 'text/event-stream' }
            });
            payload = parseSseResult(completed.data);
        }
        const inlineAudio = extractInlineAudio(payload);
        if (inlineAudio) return { ...inlineAudio, provider: 'huggingface', instrumental };
        const references = collectAudioReferences(payload);
        const audioUrl = references.map(reference => normalizeAudioUrl(reference, baseUrl)).find(Boolean);
        console.info('[Chatbot Music] Hugging Face Gradio completion shape='
            + JSON.stringify(describePayloadShape(payload)).slice(0, 900)
            + ' audio_refs=' + references.length);
        if (!audioUrl) throw new Error('Hugging Face Gradio completed without a downloadable audio file; inspect the sanitized completion shape above.');
        const downloaded = await downloadAudio(audioUrl, getHeaders(token), baseUrl);
        return { ...downloaded, provider: 'huggingface', instrumental };
    } catch (error) {
        if (submissionAccepted || ['ECONNABORTED', 'ETIMEDOUT'].includes(String(error?.code || '').toUpperCase())) {
            error.providerRequestStarted = true;
        }
        throw error;
    }
}

async function generateWithHuggingFace({ prompt, lyrics, instrumental, baseUrlOverride }) {
    const token = String(process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN || '').trim();
    if (!token) throw new Error('HUGGINGFACE_API_TOKEN is not configured.');
    const baseUrl = String(baseUrlOverride || process.env.HF_MUSIC_SPACE_URL || DEFAULT_HF_SPACE_URL).replace(/\/$/, '');
    const headers = getHeaders(token, true);
    let submissionAccepted = false;
    try {
        // Use ACE-Step's documented native async API. The older Gradio event
        // adapter completed jobs but did not understand ACE-Step's /tmp audio paths.
        let submitted;
        try {
            submitted = await axios.post(baseUrl + '/v1/music/generate', {
                caption: prompt,
                lyrics: instrumental ? '' : lyrics,
                thinking: false,
                vocal_language: 'en',
                audio_format: 'mp3',
                audio_duration: 120,
                inference_steps: 8,
                guidance_scale: 7,
                batch_size: 1,
                task_type: 'text2music'
            }, { timeout: 30000, headers });
        } catch (error) {
            // Some public Space revisions expose only Gradio's queue API.
            if (Number(error?.response?.status) === 405) {
                return await generateWithHuggingFaceGradio({ baseUrl, token, prompt, lyrics, instrumental });
            }
            throw error;
        }
        submissionAccepted = true;
        const jobId = findHuggingFaceJobId(submitted.data);
        let completedPayload = submitted.data;
        if (jobId) {
            const deadline = Date.now() + HF_TIMEOUT_MS;
            let finished = false;
            while (Date.now() < deadline) {
                const statusResponse = await axios.get(
                    baseUrl + '/v1/jobs/' + encodeURIComponent(String(jobId)),
                    { timeout: 20000, headers: getHeaders(token) }
                );
                const status = statusResponse.data?.data || statusResponse.data;
                const state = String(status?.status || status?.state || '').toLowerCase();
                if (['succeeded', 'success', 'completed', 'complete'].includes(state)) {
                    completedPayload = status?.result ? { ...status, ...status.result } : status;
                    finished = true;
                    break;
                }
                if (['failed', 'error', 'cancelled'].includes(state)) {
                    throw new Error('Hugging Face ACE-Step job failed: ' + String(status?.error || status?.status_message || state).slice(0, 140));
                }
                await new Promise(resolve => setTimeout(resolve, 4000));
            }
            if (!finished) throw new Error('Hugging Face ACE-Step generation exceeded the 4-minute job window.');
        }
        const inlineAudio = extractInlineAudio(completedPayload);
        if (inlineAudio) return { ...inlineAudio, provider: 'huggingface', instrumental };
        const references = collectAudioReferences(completedPayload);
        const audioUrl = references.map(reference => normalizeAudioUrl(reference, baseUrl)).find(Boolean);
        if (!audioUrl) {
            const keys = Object.keys(completedPayload || {}).slice(0, 12).join(',');
            throw new Error('Hugging Face completed the job but returned no recognized audio path. Result keys: ' + keys);
        }
        const downloaded = await downloadAudio(audioUrl, getHeaders(token), baseUrl);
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

function getFreeAiPollUrls(payload, jobId) {
    const supplied = payload?.poll_url || payload?.status_url || payload?.data?.poll_url || payload?.data?.status_url;
    const candidates = [];
    if (supplied) candidates.push(supplied);
    // Free.ai documents this canonical status route. Try it if a provider-supplied
    // polling URL is stale or returns 404 after a successful job submission.
    candidates.push('/v1/status/' + encodeURIComponent(String(jobId)) + '/');
    const urls = [];
    for (const candidate of candidates) {
        const url = new URL(candidate, 'https://api.free.ai');
        if (url.protocol !== 'https:' || url.origin !== 'https://api.free.ai') {
            throw new Error('FreeAI returned an untrusted job polling URL.');
        }
        if (!urls.includes(url.toString())) urls.push(url.toString());
    }
    return urls;
}

function getFreeAiJobState(payload) {
    const values = [
        payload?.status, payload?.state, payload?.job_status,
        payload?.data?.status, payload?.data?.state, payload?.data?.job_status
    ];
    const value = values.find(item => typeof item === 'string' && item.trim());
    return String(value || '').trim().toLowerCase();
}

export async function generateWithFreeAi({ prompt, lyrics, instrumental }) {
    const apiKey = String(process.env.FREE_AI_API_KEY || process.env.FREEAI_API_KEY || '').trim();
    if (!apiKey) throw new Error('FREE_AI_API_KEY is not configured.');
    const endpoint = '/v1/music/generate/';
    const body = { prompt, duration: 120 };
    if (!instrumental && lyrics) body.lyrics = lyrics;
    const headers = { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' };
    let submissionAccepted = false;
    try {
        // Free.ai's published API documents general music generation, but does not
        // document lyric-conditioned vocal synthesis. Production routing keeps this
        // provider for instrumentals only; vocal songs require ACE-Step.
        const submitted = await axios.post('https://api.free.ai' + endpoint, body, { timeout: 150000, headers });
        submissionAccepted = true;
        let audioUrl = findFreeAiAudioUrl(submitted.data);
        let inlineAudio = extractInlineAudio(submitted.data);
        const jobId = findFreeAiJobId(submitted.data);
        const pollUrls = jobId ? getFreeAiPollUrls(submitted.data, jobId) : [];
        console.info('[Chatbot Music] FreeAI submission shape='
            + JSON.stringify(describePayloadShape(submitted.data)).slice(0, 700)
            + ' audio_url=' + Boolean(audioUrl) + ' job_id=' + Boolean(jobId)
            + ' poll_url=' + Boolean(pollUrls.length));
        if (!audioUrl && !inlineAudio && jobId) {
            const estimatedWait = Number(submitted.data?.estimated_wait_seconds || submitted.data?.data?.estimated_wait_seconds || 0);
            const deadline = Date.now() + Math.min(8 * 60 * 1000, Math.max(4 * 60 * 1000, (estimatedWait + 180) * 1000));
            let firstPoll = true;
            while (Date.now() < deadline) {
                if (!firstPoll) await new Promise(resolve => setTimeout(resolve, 5000));
                firstPoll = false;
                let status = null;
                let lastPollError = null;
                for (const pollUrl of pollUrls) {
                    try {
                        status = (await axios.get(pollUrl, {
                            timeout: 15000, headers: { Authorization: 'Bearer ' + apiKey }
                        })).data;
                        break;
                    } catch (pollError) {
                        lastPollError = pollError;
                        if (Number(pollError?.response?.status) !== 404) throw pollError;
                    }
                }
                if (!status) throw lastPollError || new Error('FreeAI job status could not be retrieved.');
                audioUrl = findFreeAiAudioUrl(status);
                inlineAudio = extractInlineAudio(status);
                const state = getFreeAiJobState(status);
                console.info('[Chatbot Music] FreeAI poll state=' + (state || 'unknown')
                    + ' shape=' + JSON.stringify(describePayloadShape(status)).slice(0, 500)
                    + ' audio_url=' + Boolean(audioUrl));
                if (audioUrl || inlineAudio) break;
                if (['failed', 'error', 'cancelled', 'canceled', 'failure'].includes(state)) {
                    throw new Error('FreeAI music generation failed at the provider (state=' + state + ').');
                }
            }
        }
        if (inlineAudio) return { ...inlineAudio, provider: 'free-ai', instrumental };
        if (!audioUrl) throw new Error('FreeAI did not return a completed audio file.');
        const downloadReference = /^\/tmp\//i.test(audioUrl) ? '/v1/audio?path=' + encodeURIComponent(audioUrl) : audioUrl;
        const downloaded = await downloadAudio(new URL(downloadReference, 'https://api.free.ai').toString(), { Authorization: 'Bearer ' + apiKey }, 'https://api.free.ai');
        return { ...downloaded, provider: 'free-ai', instrumental };
    } catch (error) {
        if (submissionAccepted || ['ECONNABORTED', 'ETIMEDOUT'].includes(String(error?.code || '').toUpperCase())) error.providerRequestStarted = true;
        throw error;
    }
}

async function generateMusicTrackUnlocked({ prompt, lyrics = '', instrumental = false } = {}) {
    const description = String(prompt || '').trim().slice(0, 900);
    const songLyrics = String(lyrics || '').trim().slice(0, 3500);
    if (!description) throw new Error('A music description is required.');
    if (!instrumental && !songLyrics) throw new Error('Vocal music requires lyrics.');
    if (activeMusicJobs >= 1) throw new Error('Music generation is busy. Please try again shortly.');
    activeMusicJobs++;
    let providerRequestStarted = false;
    const failures = [];
    try {
        // HF_MUSIC_SPACE_URL may hold several comma-separated ACE-Step Spaces;
        // each is tried in order so one sleeping/rate-limited Space is not fatal.
        const spaceUrls = String(process.env.HF_MUSIC_SPACE_URL || '').split(',').map(v => v.trim()).filter(Boolean);
        const hfProviders = (spaceUrls.length > 1 ? spaceUrls : [undefined]).map((url, index) => [
            index === 0 ? 'huggingface' : 'huggingface-' + (index + 1),
            args => generateWithHuggingFace({ ...args, baseUrlOverride: url })
        ]);
        const providers = instrumental ? [...hfProviders, ['free-ai', generateWithFreeAi]] : hfProviders;
        for (const [provider, generate] of providers) {
            try {
                const result = await generate({ prompt: description, lyrics: songLyrics, instrumental });
                return { ...result, fileName: 'forge-guard-original-song.' + result.extension, provider };
            } catch (error) {
                if (error?.providerRequestStarted) providerRequestStarted = true;
                // The HF job is submitted after the metadata lookup; preserve the
                // daily allowance once a provider has accepted work, even if delivery fails.
                if (provider.startsWith('huggingface') && error?.submissionAccepted) providerRequestStarted = true;
                const providerDetail = error?.response?.data?.detail || error?.response?.data?.message
                    || error?.response?.data?.error || error?.message || 'unknown provider error';
                const failure = (error?.response?.status ? 'HTTP ' + error.response.status + ': ' : '')
                    + String(providerDetail).slice(0, 180);
                failures.push(provider + ': ' + failure);
                console.warn('[Chatbot Music] ' + provider + ' failed:', failure);
            }
        }
        const error = new Error('All full-song providers failed. ' + failures.join(' | '));
        error.providerRequestStarted = providerRequestStarted;
        throw error;
    } finally {
        activeMusicJobs = Math.max(0, activeMusicJobs - 1);
    }
}


/**
 * Use the same process-wide media gate as .play downloads. This prevents a
 * large track transfer and a full-song generation from competing for the
 * Free-tier Render memory/CPU budget at the same time.
 */
export async function generateMusicTrack(options = {}) {
    const senderId = String(options?.senderId || '').trim();
    const run = () => generateMusicTrackUnlocked(options);
    return senderId ? withMediaJobLock(senderId, run) : run();
}
