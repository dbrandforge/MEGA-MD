import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

const MONGO_URL = String(process.env.MONGO_URL || '').trim();
const COLLECTION = 'forge_generated_songs';
const BUCKET_NAME = 'forgeGeneratedSongs';
const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
let model = null;
let connecting = null;
let bucket = null;

async function getLibraryStore() {
    if (!MONGO_URL) throw new Error('Song library requires the existing MongoDB connection.');
    const connection = mongoose.connection;
    if (connection.readyState !== 1) {
        if (!connecting) {
            connecting = (async () => {
                if (connection.readyState === 0 || connection.readyState === 3) {
                    await mongoose.connect(MONGO_URL);
                } else if (connection.readyState === 2) {
                    await connection.asPromise();
                }
                if (connection.readyState !== 1) throw new Error('MongoDB is not ready for the song library.');
            })();
        }
        try { await connecting; } finally { connecting = null; }
    }
    if (!model) {
        const schema = new mongoose.Schema({
            shortId: { type: String, required: true, unique: true, index: true },
            ownerId: { type: String, required: true, index: true },
            chatId: { type: String, default: '' },
            title: { type: String, required: true },
            prompt: { type: String, default: '' },
            lyrics: { type: String, default: '' },
            provider: { type: String, default: 'unknown' },
            mimetype: { type: String, default: 'audio/mpeg' },
            fileName: { type: String, default: 'forge-guard-song.mp3' },
            fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
            size: { type: Number, required: true },
            createdAt: { type: Date, default: Date.now, index: true },
        }, { versionKey: false, collection: COLLECTION });
        schema.index({ ownerId: 1, createdAt: -1 });
        model = connection.models.ForgeGeneratedSong
            || connection.model('ForgeGeneratedSong', schema, COLLECTION);
    }
    if (!bucket) bucket = new mongoose.mongo.GridFSBucket(connection.db, { bucketName: BUCKET_NAME });
    return { model, bucket };
}

function cleanText(value, max = 180) {
    return String(value || '').replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

async function compactArchiveAudio(original, originalMime, originalName) {
    // GridFS avoids MongoDB's 16 MB document limit. Compacting tracks to
    // stereo Opus keeps the private library practical on the bot's small database.
    return new Promise(resolve => {
        let child;
        try {
            child = spawn('ffmpeg', [
                '-hide_banner', '-loglevel', 'error', '-i', 'pipe:0',
                '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on',
                '-application', 'audio', '-ac', '2', '-f', 'ogg', 'pipe:1'
            ], { stdio: ['pipe', 'pipe', 'ignore'] });
        } catch {
            return resolve({ audio: original, mimetype: originalMime, fileName: originalName });
        }
        const chunks = [];
        let settled = false;
        const finish = value => {
            if (settled) return;
            settled = true;
            resolve(value);
        };
        child.stdout?.on('data', chunk => chunks.push(Buffer.from(chunk)));
        child.once('error', () => finish({ audio: original, mimetype: originalMime, fileName: originalName }));
        child.once('close', code => {
            const compacted = Buffer.concat(chunks);
            if (code === 0 && compacted.length >= 128 && compacted.toString('ascii', 0, 4) === 'OggS') {
                finish({
                    audio: compacted,
                    mimetype: 'audio/ogg; codecs=opus',
                    fileName: String(originalName || 'forge-guard-song').replace(/\.[^.]+$/, '') + '.ogg'
                });
            } else {
                finish({ audio: original, mimetype: originalMime, fileName: originalName });
            }
        });
        child.stdin?.on('error', () => {});
        child.stdin?.end(original);
    });
}

export async function saveGeneratedSong({ ownerId, chatId = '', title = '', prompt = '', lyrics = '', provider = 'unknown', audio, mimetype = 'audio/mpeg', fileName = '' } = {}) {
    const owner = cleanText(ownerId, 160);
    if (!owner) throw new Error('A song owner is required.');
    if (!Buffer.isBuffer(audio) || audio.length < 128 || audio.length > MAX_AUDIO_BYTES) {
        throw new Error('The generated song is missing or exceeds the archive size limit.');
    }
    const { model: Song, bucket: grid } = await getLibraryStore();
    const shortId = randomBytes(4).toString('hex').toUpperCase();
    const safeName = cleanText(fileName, 100).replace(/[<>:"/\\|?*]/g, '_') || 'forge-guard-song.mp3';
    const archived = await compactArchiveAudio(audio, mimetype, safeName);
    let fileId = null;
    try {
        fileId = await new Promise((resolve, reject) => {
            const upload = grid.openUploadStream(archived.fileName, {
                contentType: cleanText(archived.mimetype, 80) || 'audio/mpeg',
                metadata: { ownerId: owner, shortId, provider: cleanText(provider, 40) },
            });
            upload.once('error', reject);
            upload.once('finish', () => resolve(upload.id));
            upload.end(archived.audio);
        });
        const song = await Song.create({
            shortId,
            ownerId: owner,
            chatId: cleanText(chatId, 180),
            title: cleanText(title, 140) || 'Untitled Forge Guard song',
            prompt: cleanText(prompt, 900),
            lyrics: String(lyrics || '').slice(0, 5000),
            provider: cleanText(provider, 40) || 'unknown',
            mimetype: cleanText(archived.mimetype, 80) || 'audio/mpeg',
            fileName: cleanText(archived.fileName, 100) || safeName,
            fileId,
            size: archived.audio.length,
            createdAt: new Date(),
        });
        return song.toObject ? song.toObject() : song;
    } catch (error) {
        if (fileId) await grid.delete(fileId).catch(() => {});
        throw error;
    }
}

export async function listGeneratedSongs(ownerId, limit = 10) {
    const owner = cleanText(ownerId, 160);
    if (!owner) return [];
    const { model: Song } = await getLibraryStore();
    return Song.find({ ownerId: owner })
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(20, Number(limit) || 10)))
        .select('shortId title provider mimetype fileName size createdAt')
        .lean();
}

export async function getGeneratedSong(ownerId, shortId) {
    const owner = cleanText(ownerId, 160);
    const id = cleanText(shortId, 12).toUpperCase();
    if (!owner || !/^[A-F0-9]{8}$/.test(id)) return null;
    const { model: Song } = await getLibraryStore();
    return Song.findOne({ ownerId: owner, shortId: id }).lean();
}

export async function getGeneratedSongAudio(song) {
    if (!song?.fileId) throw new Error('The saved song file reference is missing.');
    const { bucket: grid } = await getLibraryStore();
    const fileId = new mongoose.Types.ObjectId(String(song.fileId));
    return new Promise((resolve, reject) => {
        const chunks = [];
        const download = grid.openDownloadStream(fileId);
        download.on('data', chunk => chunks.push(Buffer.from(chunk)));
        download.once('error', reject);
        download.once('end', () => {
            const audio = Buffer.concat(chunks);
            if (!audio.length || audio.length > MAX_AUDIO_BYTES) return reject(new Error('The saved song file is empty or exceeds the playback limit.'));
            resolve(audio);
        });
    });
}
