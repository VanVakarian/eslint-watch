# eslint-watch

A simple file watcher that automatically runs ESLint on changed TypeScript files.

## Requirements

- Node.js
- ESLint installed in your project (`npm install eslint`)
- `eslint.config.js` in your project root
- `npm run lint` script configured in `package.json`

## Usage

Put the `eslint-watch.js` file in a project directory and run:

```bash
node eslint-watch.js
```

Or place `eslint-watch.js` in a parent directory (outside your project) to avoid dealing with .gitignore.

Run from your project directory:

```bash
node ../eslint-watch.js
```

The watcher will automatically lint any `.ts` file when you save it (excludes `.spec.ts` test files).

## Keyboard Controls

- **Enter** — Run full project lint (`npm run lint -- --quiet`)
- **Esc** — Cancel running full lint
- **Ctrl+C** — Stop watcher

## Example Output

```
👀 ESLint Watcher started
🔍 linting: app.ts
✅ app.ts OK (0.43s)

🔍 linting: user.service.ts
❌ user.service.ts Issues found (0.52s)
/path/to/user.service.ts
  15:3  error  Unexpected console statement  no-console
```

## How It Works

- Monitors your project directory for changes
- Runs ESLint on modified `.ts` files in parallel (up to 10 concurrent processes)
- Full project lint output is buffered to avoid mixing with individual file results
- Ignores `node_modules`, `.git`, `.angular`, `dist`, and test files
