/**
 * File watcher and ESLint combined
 * Automatically runs linter on changed .ts files
 */

import { resolve, join, basename } from 'path';
import { readdir, stat } from 'fs/promises';
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { platform } from 'os';
import { watch } from 'fs';
import readline from 'readline';

const MAX_CONCURRENT_LINTS = 10;

const DIRS_IGNORE = [
  'node_modules',
  '.angular',
  '.git',
  'dist',
];

const watchDir = process.cwd();
const isLinux = platform() === 'linux';
const activeProcesses = new Map();
const watchers = new Set();
let watchedDirsCount = 0;
let isFullLintRunning = false;
let fullLintProcess = null;
let fullLintOutput = '';

function lintFullProject() {
  if (isFullLintRunning) {
    console.log('⏸️ Full lint is already running, skipping...\n');
    return;
  }

  isFullLintRunning = true;
  fullLintOutput = '';
  console.log('🚀 Running full project lint... (Press Esc to cancel)\n');

  const startTime = Date.now();
  fullLintProcess = spawn('npm', ['run', 'lint', '--', '--quiet'], {
    shell: true
  });

  fullLintProcess.stdout?.on('data', (data) => {
    fullLintOutput += data.toString();
  });

  fullLintProcess.stderr?.on('data', (data) => {
    fullLintOutput += data.toString();
  });

  fullLintProcess.on('close', (code) => {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    if (code === null) {
      console.log(`⛔ Full project lint cancelled\n`);
    } else {
      if (fullLintOutput.trim()) {
        console.log(fullLintOutput);
      }

      console.log(code === 0
        ? `✅ Full project lint completed (${duration}s)\n`
        : `❌ Full project lint found issues (${duration}s)\n`
      );
    }

    isFullLintRunning = false;
    fullLintProcess = null;
    fullLintOutput = '';
  });

  fullLintProcess.on('error', (err) => {
    console.error(`❌ Error running full lint: ${err.message}\n`);
    isFullLintRunning = false;
    fullLintProcess = null;
    fullLintOutput = '';
  });
}

function cancelFullLint() {
  if (isFullLintRunning && fullLintProcess) {
    fullLintProcess.kill('SIGTERM');
  }
}

function setupKeyboardListener() {
  readline.emitKeypressEvents(process.stdin);

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }

  process.stdin.on('keypress', (str, key) => {
    if (key.name === 'return') {
      lintFullProject();
    }

    if (key.name === 'escape') {
      cancelFullLint();
    }

    if (key.ctrl && key.name === 'c') {
      console.log('\n✋ Stopping watcher...');
      process.exit(0);
    }
  });
}

async function checkIfEslintAvailable() {
  const eslintConfigPath = join(watchDir, 'eslint.config.js');

  if (!existsSync(eslintConfigPath)) {
    console.error('❌ Error: eslint.config.js not found\n');
    process.exit(1);
  }
}

function lintFile(file) {
  const processInfo = activeProcesses.get(file);

  if (processInfo) {
    if (!processInfo.isToLintAgain) {
      processInfo.isToLintAgain = true;
    }
    return;
  }

  if (activeProcesses.size >= MAX_CONCURRENT_LINTS) {
    console.log(`⏸️ Skipping ${basename(file)} (too many active lints: ${activeProcesses.size})\n`);
    return;
  }

  const fileName = basename(file);
  console.log(`🔄 linting: ${fileName}\n`);

  const startTime = Date.now();
  const eslint = spawn('npx', ['eslint', '--quiet', file], {
    shell: true
  });

  let output = '';

  eslint.stdout?.on('data', (data) => {
    output += data.toString();
  });

  eslint.stderr?.on('data', (data) => {
    output += data.toString();
  });

  activeProcesses.set(file, { eslint, startTime, isToLintAgain: false });

  eslint.on('close', (code) => {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log(code === 0
      ? `✅ ${fileName} OK (${duration}s)\n`
      : `❌ ${fileName} Issues found (${duration}s)`
    );

    if (output.trim()) {
      console.log(`${output.trim()}\n`);
    }

    const shouldLintAgain = activeProcesses.get(file)?.isToLintAgain;
    activeProcesses.delete(file);

    if (shouldLintAgain) {
      lintFile(file);
    }
  });

  eslint.on('error', (err) => {
    console.error(`❌ ESLint error for ${fileName}: ${err.message}\n`);

    const shouldLintAgain = activeProcesses.get(file)?.isToLintAgain;
    activeProcesses.delete(file);

    if (shouldLintAgain) {
      lintFile(file);
    }
  });
}

function handleFileChange(filename) {
  if (
    !filename
    || !filename.endsWith('.ts')
    || filename.endsWith('.spec.ts')
  ) {
    return;
  }

  const fullPath = resolve(watchDir, filename);
  lintFile(fullPath);
}

async function watchDirectoryRecursive(dir) {
  const shouldIgnore = (name) => {
    return DIRS_IGNORE.includes(name) || name.startsWith('.');
  };

  try {
    const entries = await readdir(dir, { withFileTypes: true });

    const watcher = watch(dir, (eventType, filename) => {
      if (!filename) {
        return;
      }

      const fullPath = join(dir, filename);

      if (filename.endsWith('.ts') && !filename.endsWith('.spec.ts')) {
        if (eventType === 'change') {
          lintFile(fullPath);
        }
      }

      if (eventType === 'rename') {
        stat(fullPath)
          .then(stats => {
            if (stats.isDirectory() && !shouldIgnore(filename)) {
              watchDirectoryRecursive(fullPath);
            }
          })
          .catch();
      }
    });

    watchers.add(watcher);
    watchedDirsCount++;

    for (const entry of entries) {
      if (entry.isDirectory() && !shouldIgnore(entry.name)) {
        await watchDirectoryRecursive(join(dir, entry.name));
      }
    }
  } catch {
  }
}

async function startLinuxWatcher() {
  await checkIfEslintAvailable();
  console.log(`👀 ESLint Watcher started (Linux mode)\n`);
  await watchDirectoryRecursive(watchDir);
  console.log(`🗂️ Watching ${watchedDirsCount} directories\n`);
  console.log(`↩️  Press Enter to run full project lint, Esc to cancel\n`);
  setupKeyboardListener();
}

function startWatcher() {
  checkIfEslintAvailable().then(() => {
    console.log(`👀 ESLint Watcher started\n`);
    console.log(`↩️  Press Enter to run full project lint, Esc to cancel\n`);
    setupKeyboardListener();

    try {
      const watcher = watch(watchDir, { recursive: true }, (eventType, filename) => {
        if (eventType === 'change' || eventType === 'rename') {
          handleFileChange(filename);
        }
      });

      watcher.on('error', (error) => {
        console.error(`Watcher error: ${error.message}\n`);
      });

    } catch (error) {
      console.error(`Failed to start: ${error.message}\n`);
      process.exit(1);
    }
  });
}

if (isLinux) {
  startLinuxWatcher();
} else {
  startWatcher();
}

process.on('SIGINT', () => {
  console.log('\n✋ Stopping watcher...');
  process.exit(0);
});
