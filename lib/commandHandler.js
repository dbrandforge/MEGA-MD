import { fileURLToPath, pathToFileURL } from 'url';
import path, { dirname } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import fs from 'fs';
import { consumeDailyCommandQuota } from './dailyCommandQuota.js';
class CommandHandler {
    constructor() {
        this.commands = new Map();
        this.aliases = new Map();
        this.categories = new Map();
        this.stats = new Map();
        this.cooldowns = new Map();
        // Cooldowns only need to live for their configured duration. Without
        // expiry cleanup, every distinct user/command pair remains in memory
        // for the lifetime of a busy public bot.
        this.maxCooldownEntries = 20000;
        this.cooldownCleanupTimer = setInterval(() => {
            const now = Date.now();
            for (const [key, expiresAt] of this.cooldowns) {
                if (expiresAt <= now) this.cooldowns.delete(key);
            }
        }, 30000);
        this.cooldownCleanupTimer.unref?.();
        this.disabledCommands = new Set();
        this.prefixlessCommands = new Map();
        this.pluginFiles = new Map();
        this.reloadCounter = 0;
        this.watchPlugins();
    }
    async watchPlugins() {
        const pluginsPath = path.join(process.cwd(), 'plugins');
        if (!fs.existsSync(pluginsPath)) return;
        fs.watch(pluginsPath, async (_eventType, filename) => {
            if (!filename || !filename.endsWith('.js')) return;
            const filePath = path.join(pluginsPath, filename);
            try {
                if (!fs.existsSync(filePath)) {
                    const previousCommand = this.pluginFiles.get(filename);
                    if (previousCommand) this.unregisterCommand(previousCommand);
                    this.pluginFiles.delete(filename);
                    return;
                }

                // A unique URL query bypasses Node's ESM module cache on hot reload.
                const moduleUrl = `${pathToFileURL(filePath).href}?hotReload=${++this.reloadCounter}`;
                const imported = await import(moduleUrl);
                const plugin = imported.default || imported;
                if (!plugin.command) return;

                const previousCommand = this.pluginFiles.get(filename);
                if (previousCommand && previousCommand !== plugin.command.toLowerCase()) {
                    this.unregisterCommand(previousCommand);
                }
                this.registerCommand(plugin);
                const cmdKey = plugin.command.toLowerCase();
                this.pluginFiles.set(filename, cmdKey);
                const registered = this.commands.get(cmdKey);
                if (registered?.isPrefixless === true) {
                    this.registerPrefixlessCommand(registered);
                }
                console.log(`[WATCHER] Hot-reloaded: ${filename}`);
            } catch (error) {
                console.error(`[WATCHER] Error reloading ${filename}:`, error.message);
            }
        });
    }

    async loadCommands({ cacheBust = false } = {}) {
        const pluginsPath = path.join(process.cwd(), 'plugins');
        const files = fs.readdirSync(pluginsPath).filter(f => f.endsWith('.js'));
        for (const file of files) {
            try {
                const filePath = path.join(pluginsPath, file);
                const baseUrl = pathToFileURL(filePath).href;
                const moduleUrl = cacheBust ? `${baseUrl}?reload=${++this.reloadCounter}` : baseUrl;
                const imported = await import(moduleUrl);
                const plugin = imported.default || imported;
                if (!plugin.command) continue;
                this.registerCommand(plugin);
                const cmdKey = plugin.command.toLowerCase();
                this.pluginFiles.set(file, cmdKey);
                const registered = this.commands.get(cmdKey);
                if (registered?.isPrefixless === true) {
                    this.registerPrefixlessCommand(registered);
                }
            } catch (error) {
                console.error(`Error loading ${file}:`, error.message);
            }
        }
    }
    registerPrefixlessCommand(plugin) {
        const cmdKey = String(plugin?.command || '').toLowerCase();
        if (!cmdKey || !this.commands.has(cmdKey) || !plugin.isPrefixless) return false;

        // Prefixless names must never shadow a real command or another plugin's
        // explicit command name. Keep the same precedence as prefixed routing.
        this.prefixlessCommands.set(cmdKey, cmdKey);
        for (const rawAlias of plugin.aliases || []) {
            const alias = String(rawAlias || '').toLowerCase().trim();
            if (!alias || this.commands.has(alias)) {
                if (alias) console.warn(`[PREFIXLESS] Skipping "${alias}" for "${cmdKey}": it conflicts with a command name.`);
                continue;
            }
            const existing = this.prefixlessCommands.get(alias);
            if (!existing || existing === cmdKey) this.prefixlessCommands.set(alias, cmdKey);
        }
        return true;
    }
    registerCommand(plugin) {
        const { command, aliases = [], category = 'misc', handler } = plugin;
        if (!command || typeof handler !== 'function') {
            console.error(`[SKIP] Plugin at ${command || 'unknown'} is missing a valid command name or handler function.`);
            return false;
        }
        const cmdKey = command.toLowerCase();
        if (this.commands.has(cmdKey)) {
            console.warn(`[REPLACED] Command "${cmdKey}" was already registered and has been overwritten.`);
            this.unregisterCommand(cmdKey);
        }

        // Command names take precedence over aliases; conflicting aliases are rejected
        // instead of silently redirecting an existing command.
        if (this.aliases.has(cmdKey)) {
            console.warn(`[ALIAS] Removing alias collision for command "${cmdKey}".`);
            this.aliases.delete(cmdKey);
        }
        // A newly registered command name invalidates any older prefixless
        // alias that would otherwise intercept the same unprefixed word.
        this.prefixlessCommands.delete(cmdKey);
        const acceptedAliases = [];
        for (const rawAlias of aliases) {
            if (typeof rawAlias !== 'string' || !rawAlias.trim()) continue;
            const alias = rawAlias.toLowerCase().trim();
            if (alias === cmdKey || this.commands.has(alias)) {
                console.warn(`[ALIAS] Skipping "${alias}" for "${cmdKey}": it conflicts with a command name.`);
                continue;
            }
            const existingTarget = this.aliases.get(alias);
            if (existingTarget && existingTarget !== cmdKey) {
                console.warn(`[ALIAS] Skipping "${alias}" for "${cmdKey}": already assigned to "${existingTarget}".`);
                continue;
            }
            if (!acceptedAliases.includes(alias)) acceptedAliases.push(alias);
        }

        this.stats.set(cmdKey, { calls: 0, errors: 0, totalTime: 0n, avgMs: 0 });
        const monitoredHandler = async (sock, message, ...args) => {
            const s = this.stats.get(cmdKey);
            if (this.disabledCommands.has(cmdKey)) {
                return await sock.sendMessage(message.key.remoteJid, {
                    text: `🚫 The command *${cmdKey}* is currently disabled.`
                }, { quoted: message });
            }
            const userId = message.key.participant || message.key.remoteJid;
            const now = Date.now();
            const cooldownKey = `${userId}_${cmdKey}`;
            const cooldownUntil = this.cooldowns.get(cooldownKey) || 0;
            if (now < cooldownUntil) return;
            this.cooldowns.delete(cooldownKey);
            this.cooldowns.set(cooldownKey, now + (plugin.cooldown || 3000));
            // Keep a hard ceiling even during unusually large message bursts.
            while (this.cooldowns.size > this.maxCooldownEntries) {
                this.cooldowns.delete(this.cooldowns.keys().next().value);
            }
            const handlerContext = args[1] || {};
            const quotaResult = await consumeDailyCommandQuota({
                command: plugin.command,
                aliases: plugin.aliases || [],
                senderId: handlerContext.senderId || userId,
                role: handlerContext.quotaRole || 'member'
            });
            if (!quotaResult.allowed) {
                const chatId = message.key.remoteJid;
                const label = quotaResult.quota === 'image' ? 'AI image generation' : 'echo';
                return await sock.sendMessage(chatId, {
                    text: '⏳ Your daily ' + label + ' allowance has been used (' + quotaResult.limit + ' per day). Try again after midnight Lagos time.'
                }, { quoted: message });
            }
            const start = process.hrtime.bigint();
            try {
                s.calls++;
                return await handler(sock, message, ...args);
            } catch (err) {
                s.errors++;
                throw err;
            } finally {
                const finish = process.hrtime.bigint();
                s.totalTime += (finish - start);
                s.avgMs = Number(s.totalTime / BigInt(s.calls || 1)) / 1000000;
            }
        };

        const registeredPlugin = { ...plugin, command, handler: monitoredHandler, category: category.toLowerCase(), aliases: acceptedAliases };
        this.commands.set(cmdKey, registeredPlugin);
        for (const alias of acceptedAliases) this.aliases.set(alias, cmdKey);
        if (!this.categories.has(category.toLowerCase())) this.categories.set(category.toLowerCase(), []);
        if (!this.categories.get(category.toLowerCase()).includes(command)) {
            this.categories.get(category.toLowerCase()).push(command);
        }
        return true;
    }
    unregisterCommand(name) {
        const cmdKey = String(name || '').toLowerCase();
        const plugin = this.commands.get(cmdKey);
        if (!plugin) return false;
        this.commands.delete(cmdKey);
        for (const [alias, target] of this.aliases) {
            if (target === cmdKey) this.aliases.delete(alias);
        }
        for (const [alias, target] of this.prefixlessCommands) {
            if (target === cmdKey || alias === cmdKey) this.prefixlessCommands.delete(alias);
        }
        const category = plugin.category || 'misc';
        const remaining = (this.categories.get(category) || []).filter(command => command.toLowerCase() !== cmdKey);
        if (remaining.length) this.categories.set(category, remaining);
        else this.categories.delete(category);
        this.stats.delete(cmdKey);
        this.disabledCommands.delete(cmdKey);
        return true;
    }
    toggleCommand(name) {
        const cmd = name.toLowerCase();
        if (this.disabledCommands.has(cmd)) {
            this.disabledCommands.delete(cmd);
            return 'enabled';
        }
        else {
            this.disabledCommands.add(cmd);
            return 'disabled';
        }
    }
    _levenshtein(a, b) {
        const tmp = [];
        for (let i = 0; i <= a.length; i++)
            tmp[i] = [i];
        for (let j = 0; j <= b.length; j++)
            tmp[0][j] = j;
        for (let i = 1; i <= a.length; i++) {
            for (let j = 1; j <= b.length; j++) {
                tmp[i][j] = Math.min(tmp[i - 1][j] + 1, tmp[i][j - 1] + 1, tmp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            }
        }
        return tmp[a.length][b.length];
    }
    findSuggestion(cmd) {
        const allNames = [...this.commands.keys(), ...this.aliases.keys()];
        let bestMatch = null;
        let minDistance = 3;
        for (const name of allNames) {
            const distance = this._levenshtein(cmd, name);
            if (distance < minDistance) {
                minDistance = distance;
                bestMatch = name;
            }
        }
        return bestMatch;
    }
    getDiagnostics() {
        return Array.from(this.stats.entries()).map(([name, data]) => ({
            command: name,
            usage: data.calls,
            errors: data.errors,
            average_speed: `${data.avgMs.toFixed(3)}ms`,
            status: this.disabledCommands.has(name) ? 'OFF' : 'ON'
        })).sort((a, b) => b.usage - a.usage);
    }
    resetStats() {
        this.stats.clear();
        this.cooldowns.clear();
        for (const cmd of this.commands.keys()) {
            this.stats.set(cmd, { calls: 0, errors: 0, totalTime: 0n, avgMs: 0 });
        }
    }
    async reloadCommands() {
        this.commands.clear();
        this.aliases.clear();
        this.categories.clear();
        this.stats.clear();
        this.cooldowns.clear();
        this.disabledCommands.clear();
        this.prefixlessCommands.clear();
        this.pluginFiles.clear();
        await this.loadCommands({ cacheBust: true });
        return this.commands.size;
    }
    getCommand(text, prefixes) {
        const usedPrefix = prefixes.find(p => text.startsWith(p));
        const firstWord = text.trim().split(' ')[0].toLowerCase();
        if (!usedPrefix) {
            // Prefixless commands are standalone triggers. Do not let an alias
            // such as "bot" swallow a natural-language question ("bot what is...").
            // The bare trigger still works; longer messages continue to normal routing.
            if (this.prefixlessCommands.has(firstWord) && text.trim().toLowerCase() === firstWord) {
                const targetCmd = this.prefixlessCommands.get(firstWord);
                return this.commands.get(targetCmd);
            }
            return null;
        }
        const fullCommand = text.slice(usedPrefix.length).trim().split(' ')[0].toLowerCase();
        if (this.commands.has(fullCommand)) {
            return this.commands.get(fullCommand);
        }
        if (this.aliases.has(fullCommand)) {
            const mainCommand = this.aliases.get(fullCommand);
            return this.commands.get(mainCommand);
        }
        const suggestion = this.findSuggestion(fullCommand);
        if (suggestion) {
            return {
                command: suggestion,
                handler: async (sock, message) => {
                    const chatId = message.key.remoteJid;
                    await sock.sendMessage(chatId, {
                        text: `❓ Did you mean *${usedPrefix}${suggestion}*?`
                    }, { quoted: message });
                }
            };
        }
        return null;
    }
    getCommandsByCategory(category) {
        return this.categories.get(category.toLowerCase()) || [];
    }
}
export default new CommandHandler();
