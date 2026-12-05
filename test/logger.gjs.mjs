import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Logger from '../extension/library/logger.js';

const root = GLib.dir_make_tmp('batt-watt-logger-XXXXXX');
const first = `${root}/nested/logs/first.log`;
const second = `${root}/new/logs/second.log`;
const decoder = new TextDecoder();
const read = path => decoder.decode(Gio.File.new_for_path(path).load_contents(null)[1]);
const configure = path =>
    Logger.updateSettings({
        get_boolean: () => true,
        get_int: () => Logger.LogLevel.DEBUG,
        get_string: () => path,
    });

try {
    GLib.mkdir_with_parents(`${root}/nested/logs`, 0o700);
    GLib.file_set_contents(first, 'previous run\n');
    Logger.init('logger test');
    configure(first);
    Logger.info('first entry');
    if (read(first) !== 'previous run\n') throw new Error('Logger wrote to disk inline');
    Logger.info('second entry');
    configure(second);
    Logger.info('third entry');
    Logger.info(['Authorization:', 'Bearer', 'fake-bearer-for-regression'].join(' '));
    await Logger.stop();
    Logger.info('ignored after disable');

    const firstLog = read(first);
    if (!/first entry\n.*second entry\n/.test(firstLog) || firstLog.includes('third entry')) {
        throw new Error('Pending lines were reordered or written to the new path');
    }
    if (read(`${first}.old`) !== 'previous run\n') throw new Error('Previous log was not rotated once');
    const secondLog = read(second);
    if (
        !secondLog.includes('third entry') ||
        secondLog.includes('first entry') ||
        secondLog.includes('fake-bearer-for-regression') ||
        secondLog.includes('ignored after disable')
    ) {
        throw new Error('New log violated path isolation, redaction, or shutdown');
    }
    configure(second);
    Logger.info('re-enabled');
    await Logger.stop();
    if (read(`${second}.old`) !== secondLog || !read(second).includes('re-enabled')) {
        throw new Error('Re-enable did not open a fresh log with one backup');
    }
    print('logger: queued writes, one backup, path changes, redaction and shutdown passed');
} finally {
    for (const path of [first, `${first}.old`, second, `${second}.old`]) GLib.unlink(path);
    for (const path of [`${root}/nested/logs`, `${root}/nested`, `${root}/new/logs`, `${root}/new`, root])
        GLib.rmdir(path);
}
