import axios from 'axios';

const BASE = 'https://api.free.ai';
const MAX_AUDIO_BYTES = 18 * 1024 * 1024;
let activeMusicJobs = 0;

function findAudioUrl(payload) {
    const values = [
        payload?.audio_url, payload?.output_url, payload?.url, payload?.download_url, payload?.result?.audio_url, payload?.result?.output_url, payload?.result?.output_url,
        payload?.result?.url, payload?.data?.audio_url, payload?.data?.output_url, payload?.data?.url,
        payload?.output?.audio_url, payload?.output?.output_url, payload?.output?.url,
        payload?.audios?.[0]?.audio_url, payload?.audios?.[0]?.url,
        payload?.result?.audios?.[0]?.audio_url, payload?.result?.audios?.[0]?.url,
        payload?.data?.audios?.[0]?.audio_url, payload?.data?.audios?.[0]?.url
    ];
    return values.find(value => { if (typeof value !== 'string') return false; try { return new URL(value).protocol === 'https:'; } catch { return false; } }) || '';
}

function findJobId(payload) {
    const values = [payload?.job_id, payload?.id, payload?.task_id, payload?.data?.job_id, payload?.data?.id, payload?.data?.task_id];
    return values.find(value => typeof value === 'string' || typeof value === 'number') || '';
}

async function downloadAudio(url, apiKey) {
    const response = await axios.get(url, {
        responseType: 'arraybuffer', timeout: 45000, maxContentLength: MAX_AUDIO_BYTES,
        headers: { Accept: 'audio/*' }
    });
    const audio = Buffer.from(response.data);
    if (audio.length < 128 || audio.length > MAX_AUDIO_BYTES) throw new Error('Music provider returned an invalid or oversized audio file.');
    return audio;
}

export async function generateMusicTrack({ prompt, lyrics = '', instrumental = false } = {}) {
    const apiKey = String(process.env.FREE_AI_API_KEY || '').trim();
    if (!apiKey) throw new Error('FREE_AI_API_KEY is not configured.');
    if (activeMusicJobs >= 1) throw new Error('Music generation is busy. Please try again shortly.');
    const description = String(prompt || '').trim().slice(0, 900);
    const songLyrics = String(lyrics || '').trim().slice(0, 3500);
    if (!description) throw new Error('A music description is required.');
    if (!instrumental && !songLyrics) throw new Error('Vocal music requires lyrics.');
    activeMusicJobs++;
    let providerRequestStarted = false;
    try {
        const body = instrumental
            ? { model: 'audioldm2', prompt: description + ', instrumental only, no singing, no vocals', duration: 30 }
            : { prompt: description + ', original song with expressive lead vocals and full instrumental backing', lyrics: songLyrics, duration: 30, vocal_language: 'en', audio_format: 'wav' };
        const endpoint = instrumental ? '/v1/music/generate/' : '/v1/music/generate/ace-step/';
        providerRequestStarted = true;
        const { data } = await axios.post(BASE + endpoint, body, {
            timeout: 45000,
            headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
        });
        let audioUrl = findAudioUrl(data);
        const jobId = findJobId(data);
        if (!audioUrl && jobId) {
            const deadline = Date.now() + 120000;
            while (Date.now() < deadline) {
                await new Promise(resolve => setTimeout(resolve, 5000));
                const statusResponse = await axios.get(BASE + '/v1/status/' + encodeURIComponent(String(jobId)) + '/', {
                    timeout: 15000,
                    headers: { Authorization: 'Bearer ' + apiKey }
                });
                const status = statusResponse.data;
                audioUrl = findAudioUrl(status);
                const state = String(status?.status || status?.state || status?.data?.status || '').toLowerCase();
                if (audioUrl) break;
                if (['failed', 'error', 'cancelled'].includes(state)) {
                    throw new Error('Music generation failed at the provider.');
                }
            }
        }
        if (!audioUrl) throw new Error('Music provider did not return a completed audio file.');
        const audio = await downloadAudio(audioUrl, apiKey);
        return { audio, mimetype: 'audio/wav', fileName: instrumental ? 'forge-guard-instrumental.wav' : 'forge-guard-original-song.wav', provider: 'free-ai', instrumental };
    } catch (error) {
        if (error && typeof error === 'object') error.providerRequestStarted = providerRequestStarted;
        throw error;
    } finally {
        activeMusicJobs = Math.max(0, activeMusicJobs - 1);
    }
}
