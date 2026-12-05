import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { migrateSettings } from '../extension/library/settings-migration.js';

const schemaId = 'org.gnome.shell.extensions.batt-watt-power-monitor';
const schemaDir = GLib.dir_make_tmp('batt-watt-settings-XXXXXX');

/**
 * Assert a setting's stored value, including the absence of a user value.
 *
 * @param {Gio.Settings} settings - Settings under test.
 * @param {string} key - Key to read.
 * @param {boolean|number|string|null} expected - Expected user value.
 */
function expectValue(settings, key, expected) {
    const actual = settings.get_user_value(key)?.unpack() ?? null;
    if (actual !== expected)
        throw new Error(`${key}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

try {
    const root = Gio.File.new_for_uri(import.meta.url)
        .get_parent()
        .get_parent()
        .get_path();
    const sourceDir = GLib.build_filenamev([root, 'extension', 'schemas']);
    Gio.Subprocess.new(['glib-compile-schemas', '--strict', '--targetdir', schemaDir, sourceDir], 0).wait_check(null);
    const source = Gio.SettingsSchemaSource.new_from_directory(schemaDir, null, false);
    const schema = source.lookup(schemaId, false);
    const backend = Gio.memory_settings_backend_new();
    const settings = Gio.Settings.new_full(schema, backend, null);
    const observer = Gio.Settings.new_full(schema, backend, null);

    settings.set_boolean('showicon', false);
    settings.set_int('batterysize', 37);
    settings.set_int('fakechargemin', 0);
    settings.set_string('logfilepath', "a path with 'quotes'");
    settings.set_int('loglevel', 2);
    settings.set_int('log-level', 3);

    migrateSettings(settings);
    expectValue(observer, 'show-icon', false);
    expectValue(observer, 'battery-size', 37);
    expectValue(observer, 'fake-charge-min', 0);
    expectValue(observer, 'log-file-path', "a path with 'quotes'");
    expectValue(observer, 'showicon', null);
    expectValue(observer, 'batterysize', null);
    expectValue(observer, 'fakechargemin', null);
    expectValue(observer, 'logfilepath', null);
    expectValue(observer, 'show-watts', null);
    expectValue(observer, 'log-level', 3);
    expectValue(observer, 'loglevel', 2);
    expectValue(observer, 'settings-version', 1);

    settings.set_boolean('showicon', true);
    settings.set_int('interval', 7);
    migrateSettings(settings);
    expectValue(observer, 'showicon', true);
    expectValue(observer, 'show-icon', false);
    expectValue(observer, 'interval', 7);

    const fresh = Gio.Settings.new_full(schema, Gio.memory_settings_backend_new(), null);
    migrateSettings(fresh);
    expectValue(fresh, 'settings-version', 1);
    expectValue(fresh, 'show-icon', null);
    print('settings migration: upgrade, existing preferences, repeat enable, and fresh install passed');
} finally {
    const output = Gio.File.new_for_path(GLib.build_filenamev([schemaDir, 'gschemas.compiled']));
    if (output.query_exists(null)) output.delete(null);
    Gio.File.new_for_path(schemaDir).delete(null);
}
