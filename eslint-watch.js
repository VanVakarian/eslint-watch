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

const watchDir = process.cwd();
const filesToLint = [];
const isLinux = platform() === 'linux';
const watchers = new Set();
let watchedDirsCount = 0;

const DIRS_IGNORE = [
  'node_modules',
  '.git',
  '.angular',
  'dist',
];

async function checkIfEslintAvailable() {
  const eslintConfigPath = join(watchDir, 'eslint.config.js');

  if (!existsSync(eslintConfigPath)) {
    console.error('❌ Error: eslint.config.js not found');
    process.exit(1);
  }
}


function addToQueue(file) {
  if (filesToLint.includes(file)) {
    return;
  };

  filesToLint.push(file);

  if (filesToLint.length === 1) {
    processQueue();
  }
}

function processQueue() {
  if (filesToLint.length === 0) {
    return;
  };

  if (filesToLint.length > 1) {
    console.log(`[${filesToLint.length - 1} file(s) remaining in queue]`);
  }

  const file = filesToLint[0];
  console.log(`linting: ${basename(file)}`);
  const startTime = Date.now();
  const eslint = spawn('npx', ['eslint', '--quiet', file], {
    stdio: 'inherit',
    shell: true // for Windows compatibility
  });

  eslint.on('close', (code) => {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(code === 0
      ? `✅ OK (${duration}s)\n`
      : `❌ Issues found (${duration}s)\n`
    );

    filesToLint.shift();
    processQueue();
  });

  eslint.on('error', (err) => {
    console.error(`ESLint error:`, err.message);

    filesToLint.shift();
    processQueue();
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
  addToQueue(fullPath);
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
      };

      const fullPath = join(dir, filename);

      if (filename.endsWith('.ts') && !filename.endsWith('.spec.ts')) {
        if (eventType === 'change') {
          addToQueue(fullPath);
        }
      }

      if (eventType === 'rename') {
        stat(fullPath).then(stats => {
          if (stats.isDirectory() && !shouldIgnore(filename)) {
            watchDirectoryRecursive(fullPath);
          }
        }).catch();
      }
    });

    watchers.add(watcher);
    watchedDirsCount++;

    for (const entry of entries) {
      if (entry.isDirectory() && !shouldIgnore(entry.name)) {
        await watchDirectoryRecursive(join(dir, entry.name));
      }
    }
  } catch (e) {
  }
}

async function startLinuxWatcher() {
  await checkIfEslintAvailable();
  console.log(`👀 ESLint Watcher started (Linux mode)`);
  await watchDirectoryRecursive(watchDir);
  console.log(`🗂️ Watching ${watchedDirsCount} directories`);
}

function startWatcher() {
  checkIfEslintAvailable().then(() => {
    console.log(`👀 ESLint Watcher started`);

    try {
      const watcher = watch(watchDir, { recursive: true }, (eventType, filename) => {
        if (eventType === 'change' || eventType === 'rename') {
          handleFileChange(filename);
        }
      });

      watcher.on('error', (error) => {
        console.error('Watcher error:', error.message);
      });

    } catch (error) {
      console.error('Failed to start:', error.message);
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
