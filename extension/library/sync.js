import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Gio from 'gi://Gio';
import UPower from 'gi://UPowerGlib';

import * as Logger from './logger.js';
import { getPower } from './upower.js';
import { updateCircleIndicatorStatus } from './indicators/circle.js';
import { cachePowerToggleStyles } from './system.js';
import { formatTimeRemaining, formatWatts, getLabelStyleFromPercentage } from './utils.js';
import { getSettingsSnapshot, getEffectiveBatteryValues } from './settings.js';

let restoreSync = null;

/**
 * Enable the sync override for the selected battery.
 *
 * @param {Gio.Settings} settings - Extension preferences.
 * @param {() => object|null} getBattery - The same source used by the panel icons.
 */
export function enableSyncOverride(settings, getBattery) {
    const system = Main.panel?.statusArea?.quickSettings?._system;
    if (typeof system?._sync !== 'function' || restoreSync) return;

    const originalSync = system._sync;
    const hadOwnSync = Object.hasOwn(system, '_sync');
    const originalLabelStyle = system._percentageLabel?.get_style();
    let stockIconName = null;
    let stockIcon = null;
    let syncing = false;
    const override = function () {
        if (syncing) return;
        syncing = true;
        try {
            originalSync.call(this);
            if (!restoreSync) return;
            const source = getBattery();
            const powerToggle = this._systemItem?.powerToggle;
            if (!source || !powerToggle) return;

            const { device } = source;
            const { percentage, state } = getEffectiveBatteryValues(device, settings);
            const snapshot = getSettingsSnapshot(settings);
            const charging = state === UPower.DeviceState.CHARGING;
            const discharging = state === UPower.DeviceState.DISCHARGING;
            const full = state === UPower.DeviceState.FULLY_CHARGED || percentage === 100;
            const hidden =
                (snapshot.hideCharging && charging) ||
                (snapshot.hideFull && full) ||
                (snapshot.hideIdle && !charging && !discharging);

            const parts = [];
            if (!hidden) {
                if (snapshot.showPercentageOutside) parts.push(`${percentage}%`);
                if (snapshot.showTimeRemaining) {
                    const seconds = charging
                        ? (device.time_to_full ?? device.TimeToFull)
                        : discharging
                          ? (device.time_to_empty ?? device.TimeToEmpty)
                          : 0;
                    const time = formatTimeRemaining(seconds);
                    if (time) parts.push(time);
                }
                if (snapshot.showWatts) {
                    const watts = Math.abs(getPower(source));
                    if (watts > 0.01 && (charging || discharging)) {
                        parts.push(`${charging ? '+' : '-'}${formatWatts(watts, settings)}W`);
                    }
                }
                updateCircleIndicatorStatus(device, settings);
            }

            const text = parts.join(' ');
            const style = getLabelStyleFromPercentage(
                percentage,
                snapshot.showColoredText,
                charging,
                snapshot.textColorSource,
                snapshot.textCustomColor,
            );
            cachePowerToggleStyles(system);
            if (snapshot.useStockIcon && this._indicator) {
                // Same glyph rules as GNOME's power toggle, applied to the selected battery.
                const fillLevel = 10 * Math.floor(percentage / 10);
                const suffix = charging
                    ? '-charging'
                    : state === UPower.DeviceState.PENDING_CHARGE &&
                        (device.charge_threshold_enabled ?? device.ChargeThresholdEnabled)
                      ? '-plugged-in'
                      : '';
                const name =
                    state === UPower.DeviceState.FULLY_CHARGED || (charging && fillLevel === 100)
                        ? 'battery-level-100-charged-symbolic'
                        : `battery-level-${fillLevel}${suffix}-symbolic`;
                if (name !== stockIconName) {
                    stockIcon = new Gio.ThemedIcon({ name, use_default_fallbacks: false });
                    stockIconName = name;
                }
                this._indicator.gicon = stockIcon;
            }
            powerToggle.title = snapshot.showCircle && text ? ` ${text}` : text;
            powerToggle.set_style?.(style);
            powerToggle._title?.set_style?.(style);
            powerToggle._titleLabel?.set_style?.(style);
            if (this._percentageLabel) {
                this._percentageLabel.visible = Boolean(text);
                this._percentageLabel.set_style(style);
            }
        } finally {
            syncing = false;
        }
    };
    system._sync = override;
    restoreSync = () => {
        if (system._sync === override) {
            if (hadOwnSync) system._sync = originalSync;
            else delete system._sync;
        }
        system._systemItem?.powerToggle?._sync?.();
        originalSync.call(system);
        system._percentageLabel?.set_style(originalLabelStyle ?? null);
    };
    Logger.info('Enabled Sync Override (from sync.js)');
}

/** Restore the native power label and stop applying the custom sync logic. */
export function disableSyncOverride() {
    const restore = restoreSync;
    restoreSync = null;
    restore?.();
}

/** Refresh the panel and Quick Settings power label immediately. */
export function forceSync() {
    Main.panel?.statusArea?.quickSettings?._system?._sync?.();
}
