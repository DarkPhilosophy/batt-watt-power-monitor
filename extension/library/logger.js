/* eslint-disable no-console */
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import { sanitizeText } from './sanitize.js';
import { DEFAULT_LOG_BASENAME, resolveLogFilePath } from './logging-model.js';

for (const method of ['query_info_async', 'make_directory_async', 'move_async', 'append_to_async']) {
    Gio._promisify(Gio.File.prototype, method);
}
Gio._promisify(Gio.OutputStream.prototype, 'splice_async');

export const LogLevel = {
    VERBOSE: 0,
    DEBUG: 1,
    INFO: 2,
    WARN: 3,
    ERROR: 4,
};

const LOG_LEVEL_NAMES = ['[VERBOSE]', '[DEBUG]', '[INFO]', '[WARN]', '[ERROR]'];
const IO_PRIORITY = GLib.PRIORITY_LOW;
const MAX_PENDING_LINES = 256;
const MAX_BATCH_LINES = 32;
const encoder = new TextEncoder();
const pending = [];
let writing = null;
let dropped = 0;
let debugEnabled = false;
let level = LogLevel.WARN;
let logToFile = false;
let target = null;
let prefix = '[Extension]';

/**
 * Initialize the logger.
 *
 * @param {string} name - Prefix for diagnostics.
 */
export function init(name) {
    prefix = name;
}

/**
 * Update logger settings without redirecting already queued entries.
 *
 * @param {Gio.Settings} settings - Extension preferences.
 */
export function updateSettings(settings) {
    debugEnabled = settings.get_boolean('debug');
    level = settings.get_int('log-level');
    logToFile = settings.get_boolean('log-to-file');
    const path = settings.get_string('log-file-path').trim();
    if (target?.path !== path) target = { path, file: null };
}

/**
 * Stop accepting new lines and let the bounded queue finish without blocking Shell.
 *
 * @returns {Promise<void>|null} Completion of pending writes, if any.
 */
export function stop() {
    debugEnabled = false;
    logToFile = false;
    target = null;
    return writing;
}

/**
 * Create a log directory and any missing ancestors off the Shell thread.
 *
 * @param {Gio.File} directory - Directory to create.
 */
async function ensureDirectory(directory) {
    if (!directory) return;
    try {
        await directory.make_directory_async(IO_PRIORITY, null);
    } catch (error) {
        if (error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) return;
        if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) throw error;
        await ensureDirectory(directory.get_parent());
        await ensureDirectory(directory);
    }
}

/**
 * Resolve a destination and retain one backup before the first write.
 *
 * @param {string} path - Configured log destination.
 * @returns {Promise<Gio.File>} Resolved log file.
 */
async function prepareFile(path) {
    let file = Gio.File.new_for_path(
        resolveLogFilePath(path, { cacheDir: GLib.get_user_cache_dir(), homeDir: GLib.get_home_dir() }),
    );
    if (path) {
        try {
            const info = await file.query_info_async('standard::type', Gio.FileQueryInfoFlags.NONE, IO_PRIORITY, null);
            if (info.get_file_type() === Gio.FileType.DIRECTORY) file = file.get_child(DEFAULT_LOG_BASENAME);
        } catch (error) {
            if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) throw error;
        }
    }

    const parent = file.get_parent();
    await ensureDirectory(parent);
    const backup = parent.get_child(`${file.get_basename()}.old`);
    try {
        await file.move_async(backup, Gio.FileCopyFlags.OVERWRITE, IO_PRIORITY, null, null);
    } catch (error) {
        // A failed rotation must not stop logging; keep appending to the current file.
        if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            console.warn(`${prefix} Could not rotate debug log (${error.code ?? 'unknown error'}).`);
    }
    return file;
}

/** Drain queued lines in order, batching only entries for the same destination. */
async function drain() {
    while (pending.length) {
        const destination = pending[0].target;
        const batch = [];
        while (pending[0]?.target === destination && batch.length < MAX_BATCH_LINES) {
            batch.push(pending.shift().line);
        }
        try {
            destination.file ??= await prepareFile(destination.path);
            const stream = await destination.file.append_to_async(Gio.FileCreateFlags.NONE, IO_PRIORITY, null);
            // GBytes owns a copy: a temporary JS buffer passed to write_all_async can be collected mid-write.
            const source = Gio.MemoryInputStream.new_from_bytes(
                new GLib.Bytes(encoder.encode(`${batch.join('\n')}\n`)),
            );
            await stream.splice_async(
                source,
                Gio.OutputStreamSpliceFlags.CLOSE_SOURCE | Gio.OutputStreamSpliceFlags.CLOSE_TARGET,
                IO_PRIORITY,
                null,
            );
        } catch (error) {
            if (error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) destination.file = null;
            console.error(`${prefix} Could not write debug log (${error.code ?? 'unknown error'}).`);
        }
    }
    if (dropped) {
        console.warn(`${prefix} Dropped ${dropped} debug log lines while the file writer was busy.`);
        dropped = 0;
    }
}

/**
 * Start the writer, and restart it when lines arrived after its last check. The returned promise also
 * covers a restart, so `stop()` waits for every line accepted before it was called.
 *
 * @returns {Promise<void>} Completion of queued writes.
 */
function startWriter() {
    writing ??= drain().finally(() => {
        writing = null;
        return pending.length ? startWriter() : undefined;
    });
    return writing;
}

/**
 * Emit one sanitized message and queue it for disk if requested.
 *
 * @param {string} message - Diagnostic message.
 * @param {number} severity - Minimum logging severity for this message.
 */
function logMessage(message, severity) {
    if (!debugEnabled || severity < level) return;

    const line = `${new Date().toISOString()} ${LOG_LEVEL_NAMES[severity]} ${prefix} ${sanitizeText(message)}`;
    if (severity >= LogLevel.WARN) console.error(line);
    else console.log(line);

    if (!logToFile) return;
    if (pending.length === MAX_PENDING_LINES) {
        dropped += 1;
        return;
    }
    pending.push({ target, line });
    startWriter();
}

/** @param {string} msg - Debug diagnostic. */
export function debug(msg) {
    logMessage(msg, LogLevel.DEBUG);
}
/** @param {string} msg - Informational diagnostic. */
export function info(msg) {
    logMessage(msg, LogLevel.INFO);
}
/** @param {string} msg - Warning diagnostic. */
export function warn(msg) {
    logMessage(msg, LogLevel.WARN);
}
/** @param {string} msg - Error diagnostic. */
export function error(msg) {
    logMessage(msg, LogLevel.ERROR);
}
