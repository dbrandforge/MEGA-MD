// Durable, concurrency-safe persistence for the complete Baileys multi-file auth state.
import fs from 'fs';
import { createHash, randomUUID } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { printLog } from './print.js';
import { AUTH_WRITE_BATCH_SIZE, AUTH_WRITE_BATCH_COOLDOWN_MS, chunkAuthOperations, runPacedAuthBulkWrites, runPacedAuthOperation } from './authPersistence.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSION_DIR = path.join(__dirname, '..', 'session');
const MONGO_URL = process.env.MONGO_URL || '';
const MANIFEST_FILENAME = '__snapshot_manifest__.json';
let lastManifestFileSetKey = null;
let manifestSkipCycles = 0;
const LOCK_ID = 'baileys-session-snapshot';
const LOCK_TTL_MS = 5 * 60 * 1000;
// A replacement Render instance must outwait the full snapshot lease plus a
// safety margin; 90 seconds is shorter than LOCK_TTL_MS and can abort every
// deployment that terminates the previous process during a snapshot.
export const DEFAULT_LEADERSHIP_WAIT_MS = LOCK_TTL_MS + 60 * 1000;
const LEADER_ID = 'baileys-session-backup-leader';
const LEADER_TTL_MS = 90 * 1000;
const LEADER_RENEW_INTERVAL_MS = 20 * 1000;
const PROCESS_OWNER = randomUUID();
const PROCESS_STARTED_AT = new Date();
let isBackupLeader = false;
let leaderHeartbeat = null;

let connection = null;
let SessionFileModel = null;
let SessionKeyBackupModel = null;
let LockModel = null;
let LeaderModel = null;
let connecting = null;
let backupQueue = Promise.resolve();
let backupRetryTimer = null;
let backupRetryFiles = new Set();
let backupRetryFullScan = false;
let backupRetryAttempt = 0;
let lastSyncedHashes = new Map();
let lastManifestContent = null;

function getModel() {
    if (!MONGO_URL) return null;
    if (SessionFileModel) return SessionFileModel;
    connection = mongoose.createConnection(MONGO_URL);
    connection.on('error', err => printLog('warning', `[session-backup] MongoDB connection error: ${err.message}`));
    const schema = new mongoose.Schema({
        filename: { type: String, required: true, unique: true },
        content: { type: String, required: true },
        updatedAt: { type: Date, default: Date.now },
    });
    const namespace = process.env.AUTH_BACKUP_NAMESPACE || '';
    if (namespace && !/^[a-z0-9-]{1,32}$/.test(namespace)) {
        throw new Error('AUTH_BACKUP_NAMESPACE must contain 1-32 lowercase letters, digits, or hyphens');
    }
    const suffix = namespace ? `_${namespace}` : '';
    SessionFileModel = connection.model('BaileysSessionFile', schema, `baileys_session_files${suffix}`);
    SessionKeyBackupModel = connection.model('BaileysSessionKeyBackup', schema, `baileys_session_key_backups${suffix}`);
    const lockSchema = new mongoose.Schema({
        _id: String,
        owner: String,
        startedAt: Date,
        expiresAt: Date,
    }, { versionKey: false });
    LockModel = connection.model('BaileysSessionBackupLock', lockSchema, 'baileys_session_backup_locks');
    LeaderModel = connection.model('BaileysSessionBackupLeader', lockSchema, 'baileys_session_backup_leaders');
    return SessionFileModel;
}

/**
 * Reuse the existing session-backup MongoDB connection for durable inbound
 * message claims. Avoids opening a second pool on the small Render instance.
 */
export async function getInboundMessageLedgerCollection() {
    if (!MONGO_URL) throw new Error('MONGO_URL is unavailable');
    getModel();
    const connected = await waitForConnection();
    if (!connected || !connection) throw new Error('Shared MongoDB connection is unavailable');
    return connection.collection('processed_whatsapp_messages');
}

async function waitForConnection() {
    if (!connection || connection.readyState === 1) return connection?.readyState === 1;
    if (!connecting) {
        connecting = new Promise(resolve => {
            const finish = value => {
                clearTimeout(timer);
                connection.off('open', onOpen);
                connection.off('error', onError);
                connecting = null;
                resolve(value);
            };
            const onOpen = () => finish(true);
            const onError = () => finish(false);
            const timer = setTimeout(() => finish(false), 10000);
            connection.once('open', onOpen);
            connection.once('error', onError);
        });
    }
    return connecting;
}

function isValidCredentials(content) {
    try {
        const creds = JSON.parse(content);
        return creds?.registered === true && !!creds.noiseKey && !!creds.signedIdentityKey && !!creds.signedPreKey;
    } catch {
        return false;
    }
}

function safeFilename(filename) {
    return typeof filename === 'string' && filename.length > 0 &&
        filename === path.basename(filename) && filename.endsWith('.json') &&
        filename !== MANIFEST_FILENAME;
}

// Report only aggregate file counts. Never expose filenames, JIDs, or auth contents.
export function summarizeAuthStateInventory(filenames = []) {
    const summary = { total: 0, credentials: 0, sessions: 0, senderKeys: 0, preKeys: 0, appStateKeys: 0, other: 0 };
    for (const filename of filenames) {
        if (!safeFilename(filename)) continue;
        summary.total++;
        if (filename === 'creds.json') summary.credentials++;
        else if (filename.startsWith('session-')) summary.sessions++;
        else if (filename.startsWith('sender-key-')) summary.senderKeys++;
        else if (filename.startsWith('pre-key-')) summary.preKeys++;
        else if (filename.startsWith('app-state-sync-')) summary.appStateKeys++;
        else summary.other++;
    }
    return summary;
}

export function getAuthStateInventory() {
    return summarizeAuthStateInventory(fs.readdirSync(SESSION_DIR));
}

// Baileys stores both forward and reverse LID mappings as JSON strings.
// All other auth-state files must retain the existing object-root validation.
export function isValidAuthJson(content, filename = '') {
    if (typeof content !== 'string' || !content.trim()) return false;
    try {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === 'object') return true;
        return typeof parsed === 'string' &&
            typeof filename === 'string' &&
            filename.startsWith('lid-mapping-') &&
            filename.endsWith('.json');
    } catch {
        return false;
    }
}

// Log only a file class, never a raw filename (which may contain a WhatsApp JID).
function getSafeAuthFileLabel(filename) {
    if (filename === 'creds.json') return 'creds.json';
    if (/^session-.*\.json$/.test(filename)) return 'session-<redacted>.json';
    if (/^sender-key-.*\.json$/.test(filename)) return 'sender-key-<redacted>.json';
    if (/^pre-key-.*\.json$/.test(filename)) return 'pre-key-<redacted>.json';
    if (/^app-state-sync-.*\.json$/.test(filename)) return 'app-state-sync-<redacted>.json';
    // Preserve only the filename pattern for unknown JSON files. Strip all
    // numeric identifiers and JID-like suffixes before anything reaches logs.
    const redacted = String(filename)
        .replace(/@[^.]+/g, '@<redacted>')
        .replace(/\\d+/g, '#')
        .replace(/[^a-zA-Z0-9@._<>#-]/g, '_')
        .slice(0, 80);
    return `other-json:${redacted || 'unknown'}`;
}

function getAuthJsonFailureDetail(content, filename = '') {
    if (typeof content !== 'string' || !content.trim()) return 'empty_file';
    try {
        const parsed = JSON.parse(content);
        return isValidAuthJson(content, filename) ? null :
            (parsed && typeof parsed === 'object' ? null : 'invalid_json_root');
    } catch {
        return 'malformed_json';
    }
}

function hashContent(content) {
    return createHash('sha256').update(content).digest('hex');
}

export function chunkOperations(operations, size = AUTH_WRITE_BATCH_SIZE) {
    return chunkAuthOperations(operations, size);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Delete auth documents in bounded filename batches; never issue an unbounded
// deleteMany against the live or recovery auth collections.
async function deleteAuthDocumentsInBatches(Model, filter = {}) {
    const cursor = Model.find(filter).select('filename').lean().cursor({ batchSize: AUTH_WRITE_BATCH_SIZE });
    let deletedCount = 0;
    while (true) {
        const docs = await runPacedAuthOperation(async () => {
            const batch = [];
            for (let index = 0; index < AUTH_WRITE_BATCH_SIZE; index++) {
                const doc = await cursor.next();
                if (!doc) break;
                batch.push(doc);
            }
            return batch;
        });
        if (!docs.length) break;
        const operations = docs
            .filter(doc => typeof doc.filename === 'string' && doc.filename.length > 0)
            .map(doc => ({ deleteOne: { filter: { filename: doc.filename } } }));
        if (operations.length) {
            await runPacedAuthBulkWrites(Model, operations, { ordered: false });
            deletedCount += operations.length;
        }
    }
    return { deletedCount };
}

// Capture the auth directory as one coherent generation. Baileys writes several
// independent key files while messages are flowing; a single transient write
// must not cause every scheduled Mongo snapshot to be discarded.
async function captureStableAuthSnapshot(maxAttempts = 6) {
    let lastFailure = 'concurrent_auth_write';
    let lastFailureFile = 'unknown';
    let lastFailureDetail = 'none';
    let lastFailureBytes = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const namesBefore = (await fs.promises.readdir(SESSION_DIR)).filter(safeFilename).sort();
            const snapshot = [];
            const observedStats = new Map();
            let stable = true;

            for (const filename of namesBefore) {
                const filePath = path.join(SESSION_DIR, filename);
                const before = await fs.promises.stat(filePath);
                const content = await fs.promises.readFile(filePath, 'utf8');
                const after = await fs.promises.stat(filePath);

                const jsonValid = isValidAuthJson(content, filename);
                if (
                    before.size !== after.size ||
                    before.mtimeMs !== after.mtimeMs ||
                    before.ctimeMs !== after.ctimeMs ||
                    before.ino !== after.ino ||
                    !jsonValid
                ) {
                    lastFailure = !jsonValid ? 'invalid_auth_json' : 'file_changed_during_read';
                    if (!jsonValid) {
                        lastFailureFile = getSafeAuthFileLabel(filename);
                        lastFailureDetail = getAuthJsonFailureDetail(content, filename) || 'unknown';
                        lastFailureBytes = Buffer.byteLength(content, 'utf8');
                    }
                    stable = false;
                    break;
                }

                observedStats.set(filename, after);
                snapshot.push({ filename, content, hash: hashContent(content) });
            }

            if (stable) {
                const namesAfter = (await fs.promises.readdir(SESSION_DIR)).filter(safeFilename).sort();
                stable = namesBefore.length === namesAfter.length &&
                    namesBefore.every((filename, index) => filename === namesAfter[index]);
                if (!stable) lastFailure = 'directory_membership_changed';
            }

            // Recheck every file after the full directory read. This catches a
            // key that changed after its own read but before the snapshot ended.
            if (stable) {
                for (const [filename, observed] of observedStats) {
                    const current = await fs.promises.stat(path.join(SESSION_DIR, filename));
                    if (
                        observed.size !== current.size ||
                        observed.mtimeMs !== current.mtimeMs ||
                        observed.ctimeMs !== current.ctimeMs ||
                        observed.ino !== current.ino
                    ) {
                        lastFailure = 'file_changed_during_snapshot';
                        stable = false;
                        break;
                    }
                }
            }

            if (stable) return snapshot;
        } catch {
            lastFailure = 'file_read_race';
            // A file may be renamed or rewritten while Baileys persists keys.
            // Retry the complete snapshot rather than publishing mixed state.
        }

        // Baileys writes auth JSON directly to disk. A watcher can fire while
        // writeFile is between truncation and completion, so retry with a
        // bounded backoff long enough for the write to settle before deferring.
        if (attempt < maxAttempts) await wait(Math.min(1200, 100 * (2 ** (attempt - 1))));
    }

    let inventory = { total: 0, credentials: 0, sessions: 0, senderKeys: 0, preKeys: 0, appStateKeys: 0, other: 0 };
    try { inventory = getAuthStateInventory(); } catch {}
    printLog('warning', `[session-backup] Stable snapshot unavailable attempts=${maxAttempts} reason=${lastFailure} fileClass=${lastFailureFile} detail=${lastFailureDetail} bytes=${lastFailureBytes} total=${inventory.total} creds=${inventory.credentials} sessions=${inventory.sessions} senderKeys=${inventory.senderKeys} preKeys=${inventory.preKeys} appStateKeys=${inventory.appStateKeys} other=${inventory.other}`);
    return null;
}

// Read one changed auth file without rescanning the entire session directory.
// Stat checks on both sides of the read prevent a partially-written key from
// being committed; transient writes receive a short bounded retry.
async function captureStableAuthFile(filename, maxAttempts = 4) {
    if (!safeFilename(filename)) return null;
    const filePath = path.join(SESSION_DIR, filename);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const before = await fs.promises.stat(filePath);
            if (!before.isFile()) return null;
            const content = await fs.promises.readFile(filePath, 'utf8');
            const after = await fs.promises.stat(filePath);
            const stable = before.size === after.size &&
                before.mtimeMs === after.mtimeMs &&
                before.ctimeMs === after.ctimeMs &&
                before.ino === after.ino;
            if (stable && isValidAuthJson(content, filename)) {
                if (filename === 'creds.json' && !isValidCredentials(content)) {
                    printLog('warning', '[session-backup] Changed credentials were not registered/valid; previous durable credentials remain untouched');
                    return null;
                }
                return { filename, content, hash: hashContent(content) };
            }
            if (stable) {
                printLog('warning', `[session-backup] Changed auth file rejected as invalid JSON class=${getSafeAuthFileLabel(filename)} detail=${getAuthJsonFailureDetail(content, filename) || 'unknown'}`);
                return null;
            }
        } catch (err) {
            if (err?.code === 'ENOENT') return { filename, deleted: true };
        }
        if (attempt < maxAttempts) await wait(100 * (2 ** (attempt - 1)));
    }
    printLog('warning', `[session-backup] Changed auth file remained unstable after ${maxAttempts} reads class=${getSafeAuthFileLabel(filename)}`);
    return null;
}

async function loadRemoteSnapshotBaseline(Model) {
    if (lastManifestContent || lastSyncedHashes.size) return;
    try {
        const remoteManifest = await runPacedAuthOperation(() => Model.findOne({ filename: MANIFEST_FILENAME }).select('content').lean());
        if (typeof remoteManifest?.content !== 'string') return;
        const manifest = JSON.parse(remoteManifest.content);
        if (manifest?.version !== 1 || !Array.isArray(manifest.files)) return;
        const baseline = new Map();
        for (const entry of manifest.files) {
            if (safeFilename(entry?.filename) && typeof entry.hash === 'string' && /^[a-f0-9]{64}$/i.test(entry.hash)) {
                baseline.set(entry.filename, entry.hash);
            }
        }
        if (!baseline.has('creds.json')) return;
        lastSyncedHashes = baseline;
        lastManifestContent = remoteManifest.content;
    } catch (err) {
        printLog('warning', `[session-backup] Existing manifest baseline unavailable; a full verified snapshot will be created: ${err.message}`);
    }
}

async function acquireLock() {
    const owner = randomUUID();
    const now = new Date();
    try {
        const lock = await runPacedAuthOperation(() => LockModel.findOneAndUpdate(
            { _id: LOCK_ID, $or: [{ expiresAt: { $lte: now } }, { owner }] },
            { $set: { owner, expiresAt: new Date(now.getTime() + LOCK_TTL_MS) } },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        ).lean());
        return lock?.owner === owner ? owner : null;
    } catch (err) {
        // An unexpired lock causes an expected duplicate-key error on upsert.
        if (err?.code !== 11000) printLog('warning', `[session-backup] Lock acquisition failed: ${err.message}`);
        return null;
    }
}

async function releaseLock(owner) {
    if (!owner) return;
    try { await runPacedAuthOperation(() => LockModel.deleteOne({ _id: LOCK_ID, owner })); }
    catch (err) { printLog('warning', `[session-backup] Lock release failed: ${err.message}`); }
}

async function isCurrentBackupLeader() {
    if (!isBackupLeader || !LeaderModel) return false;
    try {
        const leader = await runPacedAuthOperation(() => LeaderModel.findOne({ _id: LEADER_ID, owner: PROCESS_OWNER, expiresAt: { $gt: new Date() } }).lean());
        return !!leader;
    } catch (err) {
        printLog('warning', `[session-backup] Leadership check failed: ${err.message}`);
        return false;
    }
}

async function renewBackupLeadership() {
    if (!isBackupLeader || !LeaderModel) return false;
    try {
        const result = await runPacedAuthOperation(() => LeaderModel.updateOne(
            { _id: LEADER_ID, owner: PROCESS_OWNER, startedAt: PROCESS_STARTED_AT },
            { $set: { expiresAt: new Date(Date.now() + LEADER_TTL_MS) } }
        ));
        if (result.matchedCount !== 1) {
            isBackupLeader = false;
            if (leaderHeartbeat) clearInterval(leaderHeartbeat);
            leaderHeartbeat = null;
            printLog('warning', '[session-backup] This Render instance lost backup leadership; all further session writes are disabled.');
            return false;
        }
        return true;
    } catch (err) {
        printLog('warning', `[session-backup] Leadership renewal failed: ${err.message}`);
        return false;
    }
}

// The newest process owns the session backup lease. Claims use the same
// short MongoDB lock as snapshot writes, so an old writer must finish before
// a newer Render deploy can take over. Once superseded, an old process cannot
// renew its lease or write another snapshot.
export async function claimSessionBackupLeadership(waitMs = DEFAULT_LEADERSHIP_WAIT_MS) {
    if (!MONGO_URL) return true;
    const Model = getModel();
    if (!Model || !(await waitForConnection())) {
        printLog('error', '[session-backup] Cannot establish MongoDB leadership; refusing to start another WhatsApp session.');
        return false;
    }
    const deadline = Date.now() + waitMs;
    let waitingForSnapshotLeaseLogged = false;
    while (Date.now() < deadline) {
        const lockOwner = await acquireLock();
        if (!lockOwner && !waitingForSnapshotLeaseLogged) {
            printLog('warning', '[session-backup] Waiting for the previous snapshot lease to expire; existing WhatsApp credentials and backups remain untouched.');
            waitingForSnapshotLeaseLogged = true;
        }
        if (lockOwner) {
            try {
                const now = new Date();
                const leader = await runPacedAuthOperation(() => LeaderModel.findOneAndUpdate(
                    {
                        _id: LEADER_ID,
                        $or: [
                            { expiresAt: { $lte: now } },
                            { startedAt: { $lt: PROCESS_STARTED_AT } },
                            { owner: PROCESS_OWNER },
                        ],
                    },
                    {
                        $set: {
                            owner: PROCESS_OWNER,
                            startedAt: PROCESS_STARTED_AT,
                            expiresAt: new Date(now.getTime() + LEADER_TTL_MS),
                        },
                    },
                    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
                ).lean());
                if (leader?.owner === PROCESS_OWNER) {
                    isBackupLeader = true;
                    if (leaderHeartbeat) clearInterval(leaderHeartbeat);
                    leaderHeartbeat = setInterval(() => { renewBackupLeadership(); }, LEADER_RENEW_INTERVAL_MS);
                    if (typeof leaderHeartbeat.unref === 'function') leaderHeartbeat.unref();
                    printLog('success', '[session-backup] This Render instance holds the active session-backup lease.');
                    return true;
                }
            } catch (err) {
                if (err?.code !== 11000) printLog('warning', `[session-backup] Leadership claim failed: ${err.message}`);
            } finally {
                await releaseLock(lockOwner);
            }
        }
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    printLog('error', '[session-backup] Could not acquire the session-backup lease; startup aborted to protect WhatsApp credentials.');
    return false;
}

// Used by the opt-in MongoDB key store (AUTH_STORE=mongo).
export async function getAuthKeyModel() {
    const Model = getModel();
    if (!Model || !(await waitForConnection())) return null;
    return Model;
}
// Separate recovery collection for Signal session keys. It intentionally has
// the same filename/content format but never shares primary-store documents.
export async function getAuthKeyBackupModel() {
    const Model = getModel();
    if (!Model || !(await waitForConnection())) return null;
    return SessionKeyBackupModel;
}
export async function canWriteAuthState() {
    return isCurrentBackupLeader();
}

export function isMongoBackupEnabled() {
    return !!MONGO_URL;
}

/**
 * Choose which MongoDB documents to restore. One stale or malformed file must not
 * discard thousands of valid Signal keys, so every individually valid auth file is
 * restored (newest content wins over an out-of-date manifest hash). A valid,
 * registered creds.json is still mandatory; otherwise nothing is restored.
 */
export function selectRestorableFiles(byName, manifestContent) {
    let listed = null;
    if (manifestContent) {
        try {
            const manifest = JSON.parse(manifestContent);
            if (manifest?.version === 1 && Array.isArray(manifest.files)) listed = manifest.files;
        } catch { listed = null; }
    }
    const files = [];
    let skippedInvalid = 0;
    for (const [filename, content] of byName.entries()) {
        if (filename === MANIFEST_FILENAME || !safeFilename(filename)) continue;
        if (!isValidAuthJson(content, filename)) { skippedInvalid++; continue; }
        files.push({ filename, content });
    }
    if (!files.some(file => file.filename === 'creds.json' && isValidCredentials(file.content))) return null;
    let manifestMismatch = 0;
    let manifestMissing = 0;
    if (listed) {
        const kept = new Map(files.map(file => [file.filename, file.content]));
        for (const entry of listed) {
            if (!safeFilename(entry?.filename)) continue;
            const content = kept.get(entry.filename);
            if (typeof content !== 'string') manifestMissing++;
            else if (hashContent(content) !== entry.hash) manifestMismatch++;
        }
    }
    return { files, skippedInvalid, manifestMismatch, manifestMissing };
}

export async function restoreSessionFromMongo({ credsOnly = false, requireSignalKeys = false } = {}) {
    const Model = getModel();
    if (!Model || !(await waitForConnection()) || !(await isCurrentBackupLeader())) return false;
    const lockOwner = await acquireLock();
    if (!lockOwner) {
        printLog('warning', '[session-backup] Restore deferred: another process is updating the session snapshot');
        return false;
    }
    try {
        if (!(await isCurrentBackupLeader())) return false;
        // One-shot recovery switch: drop stale Signal session/sender-key files so
        // WhatsApp renegotiates them. creds.json, pre-keys and identity files are
        // never touched. Turn CLEAR_SIGNAL_SESSIONS_ON_START off after one start.
        if (process.env.CLEAR_SIGNAL_SESSIONS_ON_START === '1') {
            try {
                const cleared = await deleteAuthDocumentsInBatches(Model, { filename: { $regex: /^(session|sender-key)-/ } });
                await runPacedAuthOperation(() => Model.deleteOne({ filename: MANIFEST_FILENAME }));
                printLog('warning', `[session-backup] CLEAR_SIGNAL_SESSIONS_ON_START: removed ${cleared?.deletedCount ?? 0} stale session/sender-key file(s); creds and pre-keys kept. Disable this variable now.`);
            } catch (err) {
                printLog('warning', `[session-backup] Signal session cleanup failed: ${err.message}`);
            }
        }
        // In MongoDB key-store mode only creds.json lives on disk, so avoid pulling
        // thousands of key documents into memory at start-up.
        const restoreQuery = Model.find(credsOnly ? { filename: { $in: ['creds.json', MANIFEST_FILENAME] } } : {})
            .lean().cursor({ batchSize: AUTH_WRITE_BATCH_SIZE });
        const byName = new Map();
        while (true) {
            // Pull each cursor page inside the shared auth IO lane; no other auth
            // read/write can overlap this Mongo fetch, and the lane enforces the cooldown.
            const docs = await runPacedAuthOperation(async () => {
                const batch = [];
                for (let index = 0; index < AUTH_WRITE_BATCH_SIZE; index++) {
                    const doc = await restoreQuery.next();
                    if (!doc) break;
                    batch.push(doc);
                }
                return batch;
            });
            if (!docs.length) break;
            for (const doc of docs) {
                if (safeFilename(doc.filename) && typeof doc.content === 'string') {
                    byName.set(doc.filename, doc.content);
                }
            }
        }
        if (!byName.size) return false;
        const credsContent = byName.get('creds.json');
        if (!credsContent || !isValidCredentials(credsContent)) {
            printLog('warning', '[session-backup] Refusing restore: MongoDB snapshot has no valid registered creds.json');
            return false;
        }

        const manifestContent = byName.get(MANIFEST_FILENAME);
        const selection = selectRestorableFiles(byName, manifestContent);
        if (!selection) {
            printLog('warning', '[session-backup] Refusing restore: no valid registered creds.json among restorable files');
            return false;
        }
        const files = credsOnly ? selection.files.filter(f => f.filename === 'creds.json') : selection.files;
        if (requireSignalKeys) {
            const sessionCount = files.filter(file => file.filename.startsWith('session-') && file.filename.endsWith('.json')).length;
            const senderKeyCount = files.filter(file => file.filename.startsWith('sender-key-') && file.filename.endsWith('.json')).length;
            if (sessionCount === 0 || senderKeyCount === 0) {
                printLog('warning', `[session-backup] Refusing file-store restore before touching local files: verified snapshot lacks Signal keys (sessions=${sessionCount}, senderKeys=${senderKeyCount})`);
                return false;
            }
        }
        if (selection.skippedInvalid || selection.manifestMismatch || selection.manifestMissing) {
            printLog('warning', `[session-backup] Tolerant restore: ${files.length} valid file(s) kept, ${selection.skippedInvalid} malformed skipped, ${selection.manifestMismatch} newer than manifest, ${selection.manifestMissing} listed in manifest but absent`);
        }

        fs.mkdirSync(SESSION_DIR, { recursive: true });
        // Restore may also be required when creds.json is valid but the local
        // Signal inventory is absent after a Mongo-key-store deployment. Remove
        // local JSON fragments only after the remote snapshot and required key
        // inventory have passed validation.
        for (const filename of fs.readdirSync(SESSION_DIR)) {
            if (filename.endsWith('.json')) {
                try { fs.rmSync(path.join(SESSION_DIR, filename), { force: true }); } catch {}
            }
        }
        let restored = 0;
        // Write creds.json last so a failed partial restore cannot leave a
        // seemingly valid credential file beside missing Signal-key files.
        files.sort((a, b) => (a.filename === 'creds.json' ? 1 : 0) - (b.filename === 'creds.json' ? 1 : 0));
        for (let index = 0; index < files.length; index++) {
            const file = files[index];
            const destination = path.join(SESSION_DIR, file.filename);
            const temporary = `${destination}.restore-tmp`;
            try {
                fs.writeFileSync(temporary, file.content, { mode: 0o600 });
                fs.renameSync(temporary, destination);
                restored++;
            } catch (err) {
                try { fs.rmSync(temporary, { force: true }); } catch {}
                printLog('warning', `[session-backup] Failed to restore ${file.filename}: ${err.message}`);
                return false;
            }
            if ((index + 1) % AUTH_WRITE_BATCH_SIZE === 0 && index < files.length - 1) {
                await new Promise(resolve => setImmediate(resolve));
                await wait(AUTH_WRITE_BATCH_COOLDOWN_MS);
            }
        }
        printLog('success', `[session-backup] Restored ${restored} verified auth-state file(s) from MongoDB`);
        return restored > 0;
    } catch (err) {
        printLog('warning', `[session-backup] Restore failed: ${err.message}`);
        return false;
    } finally {
        await releaseLock(lockOwner);
    }
}

// Deliberate relink escape hatch only.
export async function clearMongoSessionBackup() {
    const Model = getModel();
    if (!Model || !(await waitForConnection()) || !(await isCurrentBackupLeader())) return false;
    // AUTH_STORE=mongo keeps Signal keys in a separate recovery collection.
    // Resolve it before deleting either collection so a missing model cannot
    // leave a partially-cleared authentication state.
    if (!SessionKeyBackupModel) return false;
    const lockOwner = await acquireLock();
    if (!lockOwner) {
        printLog('warning', '[session-backup] Clear refused: another process owns the session snapshot lock');
        return false;
    }
    try {
        if (!(await isCurrentBackupLeader())) return false;
        const primaryResult = await deleteAuthDocumentsInBatches(Model);
        const backupResult = await deleteAuthDocumentsInBatches(SessionKeyBackupModel);
        printLog('success', `[session-backup] Cleared ${primaryResult.deletedCount || 0} primary and ${backupResult.deletedCount || 0} Signal-key backup auth-state file(s) from MongoDB`);
        return true;
    } catch (err) {
        printLog('warning', `[session-backup] Clear failed: ${err.message}`);
        return false;
    } finally {
        await releaseLock(lockOwner);
    }
}

function clearSessionBackupRetry() {
    if (backupRetryTimer) clearTimeout(backupRetryTimer);
    backupRetryTimer = null;
    backupRetryFiles.clear();
    backupRetryFullScan = false;
    backupRetryAttempt = 0;
}

function scheduleSessionBackupRetry(changedFilenames = null) {
    if (Array.isArray(changedFilenames)) changedFilenames.filter(safeFilename).forEach(name => backupRetryFiles.add(name));
    else backupRetryFullScan = true;
    if (backupRetryTimer) return;
    const delay = Math.min(5 * 60 * 1000, 10_000 * (2 ** Math.min(backupRetryAttempt, 4)));
    backupRetryAttempt = Math.min(5, backupRetryAttempt + 1);
    backupRetryTimer = setTimeout(() => {
        backupRetryTimer = null;
        const fullScan = backupRetryFullScan;
        const files = [...backupRetryFiles];
        backupRetryFullScan = false;
        backupRetryFiles.clear();
        backupSessionToMongo(fullScan ? null : files).catch(error =>
            printLog('warning', `[session-backup] Scheduled retry failed: ${error.message}`)
        );
    }, delay);
    backupRetryTimer.unref?.();
}

// Every snapshot writes all auth files and commits a manifest last. Restore only
// accepts files whose hashes match that manifest. A MongoDB lease serializes
// writers across overlapping Render instances; no process prunes another's files.
export async function backupSessionToMongo(changedFilenames = null) {
    const requestedFiles = Array.isArray(changedFilenames)
        ? [...new Set(changedFilenames.filter(safeFilename))]
        : null;
    backupQueue = backupQueue.then(async () => {
        const Model = getModel();
        if (!Model) return;
        if (!(await waitForConnection())) {
            scheduleSessionBackupRetry(requestedFiles);
            return;
        }
        if (!(await isCurrentBackupLeader())) return;
        const lockOwner = await acquireLock();
        if (!lockOwner) {
            printLog('warning', '[session-backup] Snapshot deferred: another process owns the session snapshot lock');
            scheduleSessionBackupRetry(requestedFiles);
            return;
        }
        try {
            if (!(await isCurrentBackupLeader())) return;
            await loadRemoteSnapshotBaseline(Model);

            // Once a verified baseline exists, watcher events touch only the
            // named auth files. This avoids repeatedly scanning thousands of
            // unchanged Signal/session files for every small key update.
            if (requestedFiles?.length && lastSyncedHashes.size) {
                const operations = [];
                const hashUpdates = new Map();
                const deletedFiles = [];
                const unstableFiles = [];
                let changedCount = 0;
                let changedBytes = 0;
                let batchCount = 0;
                let bulkWriteMs = 0;

                const flushOperations = async () => {
                    if (!operations.length) return;
                    const batch = operations.splice(0, AUTH_WRITE_BATCH_SIZE);
                    const writeStartedAt = Date.now();
                    await runPacedAuthOperation(() => Model.bulkWrite(batch, { ordered: false }));
                    bulkWriteMs += Date.now() - writeStartedAt;
                    batchCount++;
                    await new Promise(resolve => setImmediate(resolve));
                };

                // Large groups can rotate hundreds of Signal sessions together.
                // Read only a small async window at a time and flush at the same
                // 50-operation / 250ms policy used by every auth persistence path.
                const READ_CONCURRENCY = 32;
                for (let offset = 0; offset < requestedFiles.length; offset += READ_CONCURRENCY) {
                    const filenames = requestedFiles.slice(offset, offset + READ_CONCURRENCY);
                    const files = await Promise.all(filenames.map(filename => captureStableAuthFile(filename)));

                    for (let index = 0; index < files.length; index++) {
                        const filename = filenames[index];
                        const file = files[index];
                        if (!file) {
                            unstableFiles.push(filename);
                            continue;
                        }
                        if (file.deleted) {
                            if (filename === 'creds.json' || !lastSyncedHashes.has(filename)) continue;
                            operations.push({ deleteOne: { filter: { filename } } });
                            deletedFiles.push(filename);
                            changedCount++;
                        } else {
                            if (lastSyncedHashes.get(filename) === file.hash) continue;
                            operations.push({
                                updateOne: {
                                    filter: { filename },
                                    update: { $set: { filename, content: file.content, updatedAt: new Date() } },
                                    upsert: true,
                                },
                            });
                            hashUpdates.set(filename, file.hash);
                            changedBytes += Buffer.byteLength(file.content, 'utf8');
                            changedCount++;
                        }
                        if (operations.length >= AUTH_WRITE_BATCH_SIZE) await flushOperations();
                    }

                    // Give message handling and socket callbacks time between read windows.
                    await new Promise(resolve => setImmediate(resolve));
                }
                await flushOperations();

                // Advance the local manifest baseline only after every durable
                // batch succeeds. A partial bulk-write failure is safely retried.
                for (const filename of deletedFiles) lastSyncedHashes.delete(filename);
                for (const [filename, hash] of hashUpdates) lastSyncedHashes.set(filename, hash);

                const manifest = {
                    version: 1,
                    files: [...lastSyncedHashes.entries()]
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([filename, hash]) => ({ filename, hash })),
                };
                const manifestContent = JSON.stringify(manifest);
                // The manifest is ~540 KB. Restore is tolerant (newest valid file
                // wins), so hash-only drift does not need a rewrite every cycle;
                // rewrite when the file SET changes or every 10th cycle.
                const fileSetKey = manifest.files.map(f => f.filename).join('|');
                const fileSetChanged = fileSetKey !== lastManifestFileSetKey;
                manifestSkipCycles++;
                if (manifestContent !== lastManifestContent && (fileSetChanged || manifestSkipCycles >= 10)) {
                    lastManifestFileSetKey = fileSetKey;
                    manifestSkipCycles = 0;
                    await runPacedAuthOperation(() => Model.updateOne(
                        { filename: MANIFEST_FILENAME },
                        { $set: { filename: MANIFEST_FILENAME, content: manifestContent, updatedAt: new Date() } },
                        { upsert: true }
                    ));
                    lastManifestContent = manifestContent;
                }
                clearSessionBackupRetry();
                if (unstableFiles.length) scheduleSessionBackupRetry(unstableFiles);
                if (changedCount) {
                    const inventory = summarizeAuthStateInventory([...hashUpdates.keys(), ...deletedFiles]);
                    printLog('info', `[session-backup] Incremental snapshot committed: changed=${changedCount} contentBytes=${changedBytes} sessions=${inventory.sessions} senderKeys=${inventory.senderKeys} preKeys=${inventory.preKeys} appStateKeys=${inventory.appStateKeys} batches=${batchCount} maxBatch=${AUTH_WRITE_BATCH_SIZE} cooldownMs=${AUTH_WRITE_BATCH_COOLDOWN_MS} bulkWriteMs=${bulkWriteMs}; full inventory scan skipped`);
                }
                return;
            }

            // One full, integrity-checked inventory is performed on startup (or
            // when the watcher cannot identify a changed filename). Thereafter
            // normal writes are incremental and event-driven.
            const snapshot = await captureStableAuthSnapshot();
            if (!snapshot) {
                printLog('warning', '[session-backup] Snapshot deferred after bounded retries: auth-state files did not settle; MongoDB was left untouched');
                scheduleSessionBackupRetry(null);
                return;
            }
            const creds = snapshot.find(doc => doc.filename === 'creds.json');
            if (!creds || !isValidCredentials(creds.content)) {
                printLog('warning', '[session-backup] Snapshot deferred: local credentials are missing or invalid; MongoDB was left untouched');
                scheduleSessionBackupRetry(null);
                return;
            }
            const currentHashes = new Map(snapshot.map(doc => [doc.filename, doc.hash]));
            const changed = snapshot.filter(doc => lastSyncedHashes.get(doc.filename) !== doc.hash);
            const operations = changed.map(doc => ({
                updateOne: {
                    filter: { filename: doc.filename },
                    update: { $set: { filename: doc.filename, content: doc.content, updatedAt: new Date() } },
                    upsert: true,
                },
            }));
            const writeResult = await runPacedAuthBulkWrites(Model, operations, { ordered: true });
            const manifest = {
                version: 1,
                files: snapshot.map(({ filename, hash }) => ({ filename, hash })),
            };
            const manifestContent = JSON.stringify(manifest);
            const manifestChanged = manifestContent !== lastManifestContent;
            if (manifestChanged) {
                await runPacedAuthOperation(() => Model.updateOne(
                    { filename: MANIFEST_FILENAME },
                    { $set: { filename: MANIFEST_FILENAME, content: manifestContent, updatedAt: new Date() } },
                    { upsert: true }
                ));
            }
            // Update local delta state only after all durable writes have succeeded.
            lastSyncedHashes = currentHashes;
            lastManifestContent = manifestContent;
            lastManifestFileSetKey = manifest.files.map(file => file.filename).join('|');
            clearSessionBackupRetry();
            if (changed.length || manifestChanged) {
                printLog('info', `[session-backup] Verified startup snapshot committed: ${changed.length} changed of ${snapshot.length} auth-state files in ${writeResult.batchCount} paced batch(es)`);
            } else {
                printLog('info', `[session-backup] Startup snapshot verified unchanged (${snapshot.length} auth-state files)`);
            }
        } catch (err) {
            printLog('warning', `[session-backup] Backup failed; changed-file retry scheduled: ${err.message}`);
            scheduleSessionBackupRetry(requestedFiles);
        } finally {
            await releaseLock(lockOwner);
        }
    }).catch(err => {
        printLog('warning', `[session-backup] Backup queue failed; full retry scheduled: ${err.message}`);
        scheduleSessionBackupRetry(requestedFiles);
    });
    return backupQueue;
}
