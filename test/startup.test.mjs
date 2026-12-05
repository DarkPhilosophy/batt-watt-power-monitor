import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { URL } from 'node:url';

const noop = '() => {}';
const main = 'resource:///org/gnome/shell/ui/main.js';
const moduleSource = new Map([
    [main, 'export const panel = { statusArea: {} };'],
    [
        'resource:///org/gnome/shell/extensions/extension.js',
        'export class Extension {} export const gettext = text => text;',
    ],
    ['gi://UPowerGlib', 'export default { Client: { new_full: () => null }, DeviceKind: { BATTERY: 2 } };'],
    ['gi://Gio', 'export default {};'],
    [
        'gi://GLib',
        `export let tick;
         export default {
             timeout_add_seconds: (_priority, _seconds, callback) => { tick = callback; return 1; },
             source_remove: () => { tick = undefined; }
         };`,
    ],
    ['gi://St', 'export default { ThemeContext: { get_for_stage: () => ({ connect: () => 1, disconnect() {} }) } };'],
]);

const fakeExports = {
    'logger.js': ['init', 'updateSettings', 'info', 'debug', 'stop'],
    'settings-migration.js': ['migrateSettings'],
    'indicators/circle.js': ['ensureCircleIndicator', 'destroyCircleIndicator', 'updateCircleIndicatorStatus'],
    'indicators/portrait.js': ['ensurePortraitIndicator', 'destroyPortraitIndicator', 'updatePortraitIndicatorStatus'],
    'indicators/landscape.js': [
        'ensureLandscapeIndicator',
        'destroyLandscapeIndicator',
        'updateLandscapeIndicatorStatus',
    ],
    'system.js': [
        'cachePowerToggleStyles',
        'resetPowerToggleStyles',
        'hideStockBattery',
        'restoreStockBattery',
        'setStockBatteryStyle',
    ],
    'drawing.js': ['clearSvgCache', 'purgeSvgCache'],
    'upower.js': ['getPower'],
    'utils.js': ['formatTimeRemaining', 'formatWatts', 'getLabelStyleFromPercentage'],
    'settings.js': ['getSettingsSnapshot', 'getEffectiveBatteryValues'],
};

for (const [file, names] of Object.entries(fakeExports)) {
    const url = new URL(`../extension/library/${file}`, import.meta.url).href;
    moduleSource.set(url, names.map(name => `export const ${name} = ${noop};`).join('\n'));
}

const hooks = registerHooks({
    resolve(specifier, context, next) {
        return moduleSource.has(specifier) ? { url: specifier, shortCircuit: true } : next(specifier, context);
    },
    load(url, context, next) {
        const source = moduleSource.get(url);
        return source === undefined ? next(url, context) : { format: 'module', source, shortCircuit: true };
    },
});

const { default: BatteryPowerMonitor } = await import('../extension/extension.js');
const { panel } = await import(main);
const timer = await import('gi://GLib');
hooks.deregister();

for (const [name, initial] of [
    ['Quick Settings is missing at enable', undefined],
    ['the indicator exists but _sync is late', { _system: {} }],
]) {
    test(`installs the override when ${name}`, () => {
        panel.statusArea.quickSettings = initial;
        const extension = new BatteryPowerMonitor();
        extension.getSettings = () => ({ connect: () => 1, disconnect() {}, get_int: () => 0 });
        const original = () => {};
        const system = initial?._system ?? {};
        extension.enable();
        try {
            panel.statusArea.quickSettings = { _system: system };
            system._sync = original;
            timer.tick();
            const override = system._sync;
            assert.notEqual(override, original);
            timer.tick();
            assert.equal(system._sync, override, 'refresh must not wrap _sync twice');
        } finally {
            extension.disable();
        }
        assert.equal(system._sync, original, 'disable must restore native _sync');
        assert.equal(timer.tick, undefined, 'disable must remove the retry source');
    });
}
