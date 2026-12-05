import UPower from 'gi://UPowerGlib';
import GLib from 'gi://GLib';

import St from 'gi://St';
import { Extension, gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Logger from './library/logger.js';
import { selectBatterySource } from './library/power-model.js';
import { migrateSettings } from './library/settings-migration.js';
import {
    ensureCircleIndicator,
    destroyCircleIndicator,
    updateCircleIndicatorStatus,
} from './library/indicators/circle.js';
import {
    ensurePortraitIndicator,
    destroyPortraitIndicator,
    updatePortraitIndicatorStatus,
} from './library/indicators/portrait.js';
import {
    ensureLandscapeIndicator,
    destroyLandscapeIndicator,
    updateLandscapeIndicatorStatus,
} from './library/indicators/landscape.js';
import {
    cachePowerToggleStyles,
    resetPowerToggleStyles,
    hideStockBattery,
    restoreStockBattery,
    setStockBatteryStyle,
} from './library/system.js';
import { enableSyncOverride, disableSyncOverride, forceSync } from './library/sync.js';
import { clearSvgCache, purgeSvgCache } from './library/drawing.js';

export default class BatteryPowerMonitor extends Extension {
    enable() {
        this._settings = this.getSettings();

        migrateSettings(this._settings);

        // Initialize Logger
        Logger.init('Batt-Watt Power Monitor');
        Logger.updateSettings(this._settings);

        Logger.info('Enabling Batt-Watt Power Monitor...');

        const updateUI = () => this._updateBatteryVisibility();

        this._settingsSignalId = this._settings.connect('changed', (_settings, key) => {
            Logger.debug('Settings changed');
            if (key === 'debug' || key === 'log-level' || key === 'log-to-file' || key === 'log-file-path') {
                Logger.updateSettings(this._settings);
            }
            if (key === 'interval') {
                const refreshInterval = this._settings.get_int('interval') || 3;
                this._updateInterval(refreshInterval);
            }
            updateUI();
        });

        // Refresh interval
        const refreshInterval = this._settings.get_int('interval') || 3;
        this._updateInterval(refreshInterval);

        // System theme changes (e.g. for color updates)
        const themeContext = St.ThemeContext.get_for_stage(global.stage);
        this._themeSignalId = themeContext.connect('changed', () => {
            Logger.debug('Theme changed, clearing SVG cache');
            clearSvgCache();
            updateUI();
        });

        this._upClient = UPower.Client.new_full(null);
        this._displayDevice = this._upClient?.get_display_device() ?? null;
        if (this._upClient) {
            const refreshDevices = () => {
                this._batteryDevices = this._listBatteries();
                updateUI();
            };
            this._batteryDevices = this._listBatteries();
            this._upSignalId = this._upClient.connect('device-added', refreshDevices);
            this._upSignalId2 = this._upClient.connect('device-removed', refreshDevices);
        }

        updateUI();

        Logger.info('Batt-Watt enabled.');
    }

    disable() {
        Logger.info('Disabling Batt-Watt...');

        disableSyncOverride();

        if (this._settingsSignalId) {
            this._settings.disconnect(this._settingsSignalId);
            this._settingsSignalId = null;
        }

        this._settings = null;

        if (this._timeoutId) {
            GLib.source_remove(this._timeoutId);
            this._timeoutId = null;
        }

        if (this._themeSignalId) {
            const themeContext = St.ThemeContext.get_for_stage(global.stage);
            themeContext.disconnect(this._themeSignalId);
            this._themeSignalId = null;
        }

        if (this._upClient) {
            this._upClient.disconnect(this._upSignalId);
            this._upClient.disconnect(this._upSignalId2);
            this._upClient = null;
        }
        this._displayDevice = null;
        this._batteryDevices = null;
        this._batterySource = null;

        destroyCircleIndicator();
        destroyPortraitIndicator();
        destroyLandscapeIndicator();
        resetPowerToggleStyles(Main.panel.statusArea.quickSettings?._system, true);
        setStockBatteryStyle(null);
        restoreStockBattery();
        clearSvgCache();

        Logger.info('Batt-Watt disabled.');
        Logger.stop();
    }

    _updateInterval(seconds) {
        if (this._timeoutId) {
            GLib.source_remove(this._timeoutId);
            this._timeoutId = null;
        }

        if (seconds > 0) {
            this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
                this._updateBatteryVisibility();
                return GLib.SOURCE_CONTINUE;
            });
        }
    }

    /** @returns {object[]|null} Physical batteries, or null when UPower could not list devices. */
    _listBatteries() {
        return this._upClient?.get_devices()?.filter(device => device.kind === UPower.DeviceKind.BATTERY) ?? null;
    }

    _getBattery() {
        const quickSettings = Main.panel?.statusArea?.quickSettings;
        const powerToggleProxy = quickSettings?._system?._systemItem?.powerToggle?._proxy;

        return selectBatterySource(
            this._settings.get_int('battery'),
            this._displayDevice?.kind === UPower.DeviceKind.BATTERY ? this._displayDevice : null,
            (this._batteryDevices ??= this._listBatteries()) ?? [],
            powerToggleProxy,
        );
    }

    _updateBatteryVisibility() {
        if (!this._settings) return;

        // Prevent memory leaks by purging old SVG cache entries periodically
        purgeSvgCache();

        this._batterySource = this._getBattery();
        // Reuse the regular refresh when the Shell indicator is not ready at login.
        enableSyncOverride(this._settings, () => this._batterySource);
        const proxy = this._batterySource?.device;

        if (!proxy) {
            setStockBatteryStyle(null);
            restoreStockBattery();
            destroyCircleIndicator();
            destroyPortraitIndicator();
            destroyLandscapeIndicator();
            Logger.debug('No battery device found. Restoring stock indicator.');
            forceSync();
            return;
        }

        // Cache toggle styles on first run or update
        cachePowerToggleStyles(Main.panel.statusArea.quickSettings?._system);

        if (this._settings.get_boolean('use-stock-icon')) {
            destroyCircleIndicator();
            destroyPortraitIndicator();
            destroyLandscapeIndicator();

            setStockBatteryStyle(null);

            if (this._settings.get_boolean('show-icon')) {
                restoreStockBattery();
            } else {
                hideStockBattery();
            }

            forceSync();
            return;
        }

        hideStockBattery();

        const extPath = this.path;

        ensureCircleIndicator(this._settings, extPath);

        // If "Show Battery Icon" is disabled, destroy it if it exists and return.
        if (!this._settings.get_boolean('show-icon')) {
            destroyPortraitIndicator();
            destroyLandscapeIndicator();
        } else {
            // Logic continues: if showicon is TRUE, ensure it exists.
            const barOrientation = this._settings.get_string('bar-orientation') || 'portrait';
            if (barOrientation === 'landscape') {
                destroyPortraitIndicator();
                ensureLandscapeIndicator(this._settings, extPath);
            } else {
                destroyLandscapeIndicator();
                ensurePortraitIndicator(this._settings, extPath);
            }
        }

        updateCircleIndicatorStatus(proxy, this._settings);
        updatePortraitIndicatorStatus(proxy, this._settings);
        updateLandscapeIndicatorStatus(proxy, this._settings);

        // Force the system indicator to sync immediately to reflect setting changes
        forceSync();
    }
}
