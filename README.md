# eslint-watch

A simple file watcher that automatically runs ESLint on changed TypeScript files.

## Requirements

- Node.js
- ESLint installed in your project (`npm install eslint`)
- `eslint.config.js` in your project root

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

## Example Output

```
👀 ESLint Watcher started
linting: app.ts
✅ OK (0.43s)

linting: user.service.ts
❌ Issues found (0.52s)
```

## How It Works

- Monitors your project directory for changes
- When a `.ts` file is modified, it automatically runs ESLint on that file
- Queues multiple changes to avoid overwhelming the system
- Ignores `node_modules`, `.git`, `dist`, and test files (Configurable)

## Stop Watching

Press `Ctrl+C` to stop the watcher.
