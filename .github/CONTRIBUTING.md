# Contributing to Battery Power Monitor

Thanks for considering a contribution.

## Code of Conduct

This project follows the [Contributor Covenant](https://www.contributor-covenant.org/) code of conduct. Please report unacceptable behavior to [DarkPhilosophy](https://github.com/DarkPhilosophy).

## How to Contribute

### Bugs

- Use the issue templates
- Include GNOME version, extension version, and clear repro steps
- Provide logs from `journalctl -f` or Looking Glass

### Enhancements

- Use the feature request template
- Describe the problem and proposed solution
- Consider alternatives and trade-offs

## Development Setup

### Project Structure (v18+)

- **extension/**: Contains the extension source.
  - **extension.js**: Main entry point (enable/disable/unlock).
  - **prefs.js**: Preferences window logic.
  - **library/**: Core logic modules (`drawing`, `sync`, `system`, etc.).
  - **schemas/**: GSettings schemas.
- **.scripts/**: Build and maintenance tooling.
- **.github/**: Documentation and workflows.

### Prerequisites

- GNOME Shell 45+
- Node.js 24 and npm
- Git
- glib-compile-schemas (glib2)
- GJS and the UPower GObject introspection bindings for `npm run test:gjs`
- Python 3.13, `zip` and `unzip` for packaging

### Setup

```bash
git clone https://github.com/DarkPhilosophy/batt-watt-power-monitor.git
cd batt-watt-power-monitor
npm ci       # Installs the locked development dependencies
npm run package  # Builds and checks the EGO ZIP without installing it
```

### Workflow

1. Create a branch: `git checkout -b feature/your-feature`
2. **Linting**: We use **ESLint 9** with Flat Config (`eslint.config.mjs`). Run `npm run lint` frequently.
3. **Validation**: The project enforces strict file structure via `.build-schema.json`. New files must be added to this schema or the build will fail.
4. Update `/.github/CHANGELOG.md` for user-facing changes.
5. Run `npm run lint`, `npm test`, `npm run test:gjs` and `npm run package`. Use `./build.sh` only when you want to install into the active GNOME session.
6. Commit: `git commit -m "feat: add feature"`
7. Push: `git push origin feature/your-feature`
8. Open a Pull Request

## Coding Guidelines

- **ESNext**: Use modern JavaScript features supported by GJS.
- **Synchronous UI**: v18+ uses a synchronous core for `updateUI` to ensure determinism. Avoid `idle_add` for drawing logic.
- **Strict Typing**: All functions must have JSDoc with specific types (no `any` or generic `Function`).
- **Clean Resources**: Explicitly destroy signals and objects in `disable()`.
- **SVG Caching**: Use the `library/drawing.js` caching mechanism for all new assets.

## Testing

- Manual: build and verify in GNOME Shell
- GitHub Actions validates pull requests and builds a ZIP artifact without writing back to the branch.

## Packaging and Releases

`npm run package` reads the version from `package.json`, stages the generated files, and runs Shexli before writing the ZIP. `PACKAGE_OUT` can point to a different output file. The packaging script provisions the pinned scanner with Python 3.13, or accepts an existing `SHEXLI_BIN`.

GitHub publishes only a version tag that matches the major version in `package.json` and points to a commit on `main`. The release uses the ZIP from the same validation run and the corresponding versioned changelog section; push or pull request checks do not publish or edit releases.

## Documentation

- Docs live in `/.github/`
- `/.github/README.md` and `/.github/CHANGELOG.md` are updated by `./build.sh`.

## Recognition

Contributors are recognized in CONTRIBUTORS.md and in release notes when appropriate.
