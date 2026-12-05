import { computePower } from './power-model.js';
import { readFileSafely } from './system.js';

/**
 * Read a sysfs power supply field in base units, or -1 while unavailable.
 *
 * @param {string} path - Power supply attribute path.
 * @returns {number} Converted value or -1.
 */
function getValue(path) {
    const value = Number.parseFloat(readFileSafely(path, '-1'));
    return Number.isFinite(value) && value !== -1 ? value / 1000000 : -1;
}

/**
 * Get the selected battery's power, falling back only to its own UPower rate.
 *
 * @param {object} source - Selected device and matching kernel path.
 * @param {object} source.device - Selected UPower or GNOME battery device.
 * @param {string|null} source.sysfsPath - Matching kernel path, if known.
 * @returns {number} Power in Watts.
 */
export function getPower({ device, sysfsPath }) {
    const rate = device.energy_rate ?? device.EnergyRate;
    const fallback = Number.isFinite(rate) ? rate : 0;
    if (!sysfsPath) return fallback;

    return computePower(
        getValue(`${sysfsPath}power_now`),
        getValue(`${sysfsPath}current_now`),
        getValue(`${sysfsPath}voltage_now`),
        fallback,
    );
}
