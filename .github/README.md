# Battery Power Monitor for GNOME Shell

[![Extension CI](https://github.com/DarkPhilosophy/batt-watt-power-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/DarkPhilosophy/batt-watt-power-monitor/actions/workflows/ci.yml)
![CodeRabbit Pull Request Reviews](https://img.shields.io/coderabbit/prs/github/DarkPhilosophy/batt-watt-power-monitor?utm_source=oss&utm_medium=github&utm_campaign=DarkPhilosophy%2Fbatt-watt-power-monitor&labelColor=171717&color=FF570A&link=https%3A%2F%2Fcoderabbit.ai&label=CodeRabbit+Reviews)
[![GNOME Extensions](https://img.shields.io/badge/GNOME-Extensions-orange.svg)](https://extensions.gnome.org/extension/9023/battery-power-monitor/) <!-- GNOME-SHELL-VERSIONS-START -->
[![GNOME 45-51](https://img.shields.io/badge/GNOME-45--51-blue.svg)](https://www.gnome.org/)
<!-- GNOME-SHELL-VERSIONS-END -->
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)

**Battery Power Monitor** - A GNOME Shell extension showing battery percentage, time remaining, and real-time power consumption.

**Status**: **Live** on GNOME Extensions (ID: 9023).

<!-- EGO-VERSION-START -->
[![Status: Synced](https://img.shields.io/badge/Status-Synced-brightgreen)](https://extensions.gnome.org/extension/9023/batt-watt-power-monitor/) ![GitHub](https://img.shields.io/badge/GitHub-v24-blue) ![GNOME](https://img.shields.io/badge/GNOME-v24-green)
<!-- EGO-VERSION-END -->

## Features

-   **Battery Percentage**: Shows the current battery percentage.
-   **Time Remaining**: Displays the estimated time remaining until the battery is fully charged or discharged.
-   **Power Consumption**: Shows the current power consumption in Watts.
-   **Indicator**: Shows a simple percentage indicator in the panel (configurable).
-   **Positioning**: Choose to place the indicator on the Left or Right of the QuickSettings area.

## Validation Status

<!-- LINT-RESULT-START -->
### Linting Status
> **Status**: ✅ **Passing**  
> **Last Updated**: 2026-07-21 00:34:21 UTC  
> **Summary**: 0 errors, 0 warnings

<details>
<summary>Click to view full lint output</summary>

```text
> batt-watt-power-monitor@23.0.0 lint:fix
> eslint --fix extension .scripts .github/scripts test --format stylish
```

</details>
<!-- LINT-RESULT-END -->

<!-- LATEST-VERSION-START -->
<details open>
<summary><strong>Latest Update (v24)</strong></summary>

- **GNOME Shell 51**: Add support for the GNOME 51 series. When Quick Settings is not ready at login, the panel override is installed on the next regular refresh (#12). Automatic selection uses the only battery directly, or, for multiple batteries, UPower's composite battery if available and the first present battery otherwise. The stock icon follows the selected battery, including GNOME's plugged-in glyph.
- **Settings migration**: Upgrade saved preferences in one GSettings transaction without launching `dconf` from GNOME Shell. Existing values in the new keys take precedence.
- **Preferences**: Keep the six-page sidebar and its icons. Fix the GNOME 51 page-ownership error ("Extension did not provide any UI") and the error raised when closing the window.
- **Panel text**: Watts appear only while charging or discharging; the `?` shown for an unknown state is gone. While a hide option is active, the Quick Settings title is cleared instead of keeping stale text.
- **Packaging**: Stop the build on Shexli findings, including warnings.
- **Battery selection**: Use one UPower device for percentage, remaining time and watts, with a matching sysfs fallback and automatic selection when the chosen pack is unavailable.
- **Debug logging**: Batch file writes asynchronously, preserving redaction, order and the previous log backup.
- **Build and release**: Make ZIPs reproducible without modifying sources. Validate pull requests read-only and publish only from matching release tags.

</details>
<!-- LATEST-VERSION-END -->


![Batt-Watt Screenshot](../.screenshot/Screenshot.png)

## Configuration

### General

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Interval** | `10` | Refresh rate in seconds. |
| **Battery Bar Orientation** | `portrait` | Use `portrait` or `landscape` for the battery bar. |
| **Indicator Position** | `right` | Place the indicator on the left, right, or default slot. |
| **Show Icon** | `true` | Toggle the panel icon. |
| **Use Circular Indicator** | `false` | Replace battery icon with a circular meter. |
| **Use GNOME Stock Icon** | `false` | Use the stock GNOME battery icon instead of custom indicators. |
| **Color Gradient Icon** | `true` | Enable the red-to-green gradient for the icon. Disable for themed monochrome. |
| **Charging Icon Color** | `gradient` | Charging override for the icon: `gradient`, `theme`, or `custom`. |
| **Custom Charging Icon Color** | `#ffffff` | Custom icon color used only when charging icon mode is `custom`. |
| **Color Gradient Text** | `true` | Enable the red-to-green gradient for text. Disable for themed monochrome. |
| **Charging Text Color** | `gradient` | Charging override for text: `gradient`, `theme`, or `custom`. |
| **Custom Charging Text Color** | `#ffffff` | Custom text color used only when charging text mode is `custom`. |
| **Text Stroke** | `true` | Draw a dark outline around text and the charging bolt. |
| **Show Percentage** | `true` | Show battery percentage text. |
| **Percentage Outside** | `false` | Show percentage text adjacent to the icon. |
| **Time Remaining** | `true` | Show time to full/empty. |
| **Show Watts** | `true` | Show power consumption in Watts. |
| **Show Decimals** | `false` | Show wattage with 2 decimal places. |
| **Hide Charging** | `false` | Hide indicator while charging. |
| **Hide Full** | `false` | Hide indicator when fully charged. |
| **Hide Idle** | `false` | Hide indicator when not charging/discharging. |
| **Battery** | `0` (Auto) | Select battery device (0=Auto, 1=BAT0, etc). |

### Battery Bar / Circular

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Battery Width** | `34` | Width of the battery icon (Bar mode). |
| **Battery Height** | `40` | Height of the battery icon (Bar mode). |
| **Circular Size** | `36` | Diameter of the circular indicator (Circular mode). |

### Debug

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Enable Debug** | `false` | Enable build info and logs. |
| **Force Bolt** | `false` | Always show charging bolt. |
| **Fake Charging** | `false` | Force synthetic charging state. |
| **Fake Discharging** | `false` | Force synthetic discharging state. |
| **Fake Charge Min** | `50` | Lower bound for synthetic percentage. |
| **Fake Charge Max** | `100` | Upper bound for synthetic percentage. |
| **Log Level** | `1` | 0=Verbose, 1=Debug, 2=Info, 3=Warn, 4=Error. |
| **Log to File** | `true` | Write debug logs to file. |
| **Log File Path** | `''` | Custom path (empty = default cache). |

## Install

- GNOME Extensions: <https://extensions.gnome.org/extension/9023/batt-watt-power-monitor/>
- Local build:

  ```bash
  ./build.sh
  ```

## Project Docs

- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [License](../LICENSE)
