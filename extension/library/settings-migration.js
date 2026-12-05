import Gio from 'gi://Gio';
import * as Logger from './logger.js';

// Only the keys renamed in v23. Their old names are the same without hyphens.
const RENAMED_KEYS = [
    'show-icon',
    'battery-size',
    'battery-height',
    'show-percentage-outside',
    'time-remaining',
    'hide-charging',
    'hide-full',
    'hide-idle',
    'show-watts',
    'show-decimals',
    'show-colored',
    'show-colored-text',
    'text-stroke',
    'use-circle-indicator',
    'circle-size',
    'force-bolt',
    'fake-charging',
    'fake-discharging',
    'fake-charge-min',
    'fake-charge-max',
    'log-level',
    'log-to-file',
    'log-file-path',
];

/**
 * Migrate explicitly saved v22 preferences, without overwriting newer values.
 *
 * @param {Gio.Settings} settings - Live extension settings; never put into delay mode.
 */
export function migrateSettings(settings) {
    if (settings.get_int('settings-version') >= 1) return;

    const migration = Gio.Settings.new_full(settings.settings_schema, settings.backend, settings.path);
    migration.delay();
    let complete = true;

    for (const key of RENAMED_KEYS) {
        const legacyKey = key.replaceAll('-', '');
        const value = migration.get_user_value(legacyKey);
        if (value === null || migration.get_user_value(key) !== null) continue;

        if (!migration.set_value(key, value)) {
            Logger.warn(`Settings migration could not write ${key}; legacy preferences kept.`);
            complete = false;
            continue;
        }
        if (migration.is_writable(legacyKey)) migration.reset(legacyKey);
    }

    if (complete) migration.set_int('settings-version', 1);

    // Values, legacy resets and the version marker are applied together.
    migration.apply();
}
