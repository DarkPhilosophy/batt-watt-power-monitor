import { BATTERIES } from './constants.js';

const batteryNames = Object.keys(BATTERIES);

/**
 * Select one telemetry source and, when unambiguous, its matching sysfs path.
 *
 * @param {number} choice - 0 for automatic, then the documented BAT0/BAT1/BAT2 choices.
 * @param {object|null} composite - UPower display device.
 * @param {object[]} devices - Physical UPower battery devices.
 * @param {object|null} [fallback] - GNOME battery/UPS proxy if UPower has no battery.
 * @returns {object|null} Selected device and matching kernel path.
 */
export function selectBatterySource(choice, composite, devices, fallback = null) {
    const preferred = batteryNames[choice - 1];
    let first = null;
    let count = 0;
    for (const device of devices) {
        if (device.is_present === false) continue;
        const name = device.native_path?.split('/').at(-1);
        const sysfsPath = Object.hasOwn(BATTERIES, name) ? BATTERIES[name] : null;
        if (preferred && name === preferred) return { device, sysfsPath };
        first ??= { device, sysfsPath };
        count += 1;
    }

    // With one battery the composite reports the same values, so use the battery and keep its sysfs link.
    if (count === 1) return first;
    if (composite?.is_present) return { device: composite, sysfsPath: null };
    return first ?? (fallback?.IsPresent ? { device: fallback, sysfsPath: null } : null);
}

/**
 * Choose battery wattage (Watts) from raw, already-converted sysfs values.
 *
 * A value of -1 means "unreadable" — either the sysfs file is missing or its
 * async read (see system.js file cache) has not resolved yet on this cycle.
 *
 * Preference order:
 *   1. power_now, when readable (the accurate kernel value);
 *   2. current_now * voltage_now, only when BOTH are readable;
 *   3. otherwise the same battery's UPower rate (or zero) — never a bogus negative produced by multiplying a -1
 *      sentinel by a valid voltage (issue #10: the stuck "-7.7 W").
 *
 * This is re-evaluated on every getPower() call, so a boot-time race where
 * power_now is not cached yet self-corrects on the next cycle instead of being
 * permanently locked in.
 *
 * @param {number} powerNow - power_now in W, or -1 if unreadable
 * @param {number} currentNow - current_now in A, or -1 if unreadable
 * @param {number} voltageNow - voltage_now in V, or -1 if unreadable
 * @param {number} [fallback] - Power in Watts reported by the selected UPower device.
 * @returns {number} Power in Watts (>= 0 unless power_now itself is negative, e.g. charging convention)
 */
export function computePower(powerNow, currentNow, voltageNow, fallback = 0) {
    if (powerNow !== -1) return powerNow;
    if (currentNow !== -1 && voltageNow !== -1) return currentNow * voltageNow;
    return fallback;
}
