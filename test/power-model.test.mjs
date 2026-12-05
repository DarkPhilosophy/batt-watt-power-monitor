import test from 'node:test';
import assert from 'node:assert/strict';

import { computePower, selectBatterySource } from '../extension/library/power-model.js';

test('prefers power_now when it is readable', () => {
    assert.equal(computePower(12.566, -1, -1), 12.566);
    // power_now wins even if current/voltage are also present
    assert.equal(computePower(11.988, 5, 16.3), 11.988);
});

test('falls back to current_now * voltage_now when power_now is unreadable', () => {
    assert.equal(computePower(-1, 2, 12), 24);
});

test('issue #10: power_now and current_now unreadable -> 0, never a bogus negative', () => {
    // The exact "-7.7 W" bug: current_now missing (-1), voltage_now valid (7.7).
    // Old logic did (-1 * 7.7) = -7.7; correct behavior is 0.
    assert.equal(computePower(-1, -1, 7.7), 0);
});

test('returns 0 when voltage_now is missing in the fallback path', () => {
    assert.equal(computePower(-1, 2, -1), 0);
});

test('cold boot with nothing cached yet reads as 0', () => {
    assert.equal(computePower(-1, -1, -1), 0);
});

test('the selected device rate is only used when the matching kernel values are unavailable', () => {
    assert.equal(computePower(-1, -1, 7.7, 5), 5);
    assert.equal(computePower(0, -1, -1, 5), 0);
});

test('self-corrects once power_now resolves on a later cycle', () => {
    assert.equal(computePower(-1, -1, 16.3), 0); // race cycle: power_now not cached, no bogus negative
    assert.equal(computePower(11.988, -1, 16.3), 11.988); // next cycle: power_now cached -> used
});

const composite = { is_present: true, energy_rate: 13, percentage: 54 };
const bat0 = { native_path: 'BAT0', is_present: true, energy_rate: 8, percentage: 75 };
const bat1 = { native_path: '/sys/class/power_supply/BAT1', is_present: true, energy_rate: 5, percentage: 33 };

test('a specific battery keeps its own telemetry and kernel fallback regardless of UPower order', () => {
    assert.deepEqual(selectBatterySource(2, composite, [bat1, bat0]), {
        device: bat1,
        sysfsPath: '/sys/class/power_supply/BAT1/',
    });
});

test('automatic selection uses the composite for several packs, and the only pack otherwise', () => {
    assert.deepEqual(selectBatterySource(0, composite, [bat0, bat1]), { device: composite, sysfsPath: null });
    // The single pack keeps its sysfs status link, so UPower UNKNOWN can still fall back to kernel Charging.
    assert.deepEqual(selectBatterySource(0, composite, [bat0]), {
        device: bat0,
        sysfsPath: '/sys/class/power_supply/BAT0/',
    });
});

test('unavailable choices fall back to automatic, skipping absent devices', () => {
    assert.deepEqual(selectBatterySource(2, composite, [bat0, { ...bat1, is_present: false }]), {
        device: bat0,
        sysfsPath: '/sys/class/power_supply/BAT0/',
    });
    assert.equal(selectBatterySource(0, null, []), null);
});
