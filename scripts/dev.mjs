// Starts the whole Supergeil demo with one command: "npm run dev" or "bun run dev" in the repo root.
//
// The demo has two parts: the local server in server/ and the website in web/. This script starts both and prints
// what they print, with the name of the part in front, for example "[web] ready in 300 ms". Ctrl+C stops both.
//
// The whole demo needs both parts. So when one part stops by itself (for example because its port is already in
// use), this script stops the other part too, and the command fails. After the command has ended, nothing that it
// started still runs. The one exception: if this script itself is killed with "kill -9", the parts keep running.
//
// This script holds no start command of its own. It runs the "start" or "dev" script from the part's own
// package.json. To change how a part starts, change that script. To run only one part, run that script in the
// part's folder. If a part needs another program, the part starts it itself. So every program has exactly one
// place that starts it.
//
// It works on macOS and Linux. It uses process groups, which Windows does not have.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

// Colour numbers of the terminal (ANSI).
const RED = 31;
const MAGENTA = 35;
const CYAN = 36;

/** The parts of the demo: the folder, the npm script that starts the part, and the colour of its name in the output. */
const PARTS = [
  { name: 'server', folder: 'server', npmScript: 'start', colour: CYAN },
  { name: 'web', folder: 'web', npmScript: 'dev', colour: MAGENTA },
];

/** A part that is asked to stop has this long to stop by itself. Then it is killed. */
const STOP_TIMEOUT_MS = 5000;

/** The parts that run now, each with the process that this script started for it. */
const running = new Map();
/** True from the moment the parts are asked to stop: after Ctrl+C, or because one part stopped by itself. */
let stopping = false;

// Colours only when the output goes to a terminal, not into a file.
const useColour = process.stdout.isTTY === true;
const paint = (colour, text) => (useColour ? `\x1b[${colour}m${text}\x1b[0m` : text);

/** Prints one line with the name of its part in front. */
function printLine(part, line) {
  console.log(`${paint(part.colour, `[${part.name}]`)} ${line}`);
}

/**
 * Sends a signal to a part: to the process that this script started for it, and to every program that this
 * process started. The minus sign in front of the process id means "the whole process group". Each part has its
 * own group: see "detached" in startPart.
 */
function signalPart(part, signal) {
  const partProcess = running.get(part);
  // Not in the list: everything of the part has ended. No process id: the part could not be started.
  // Keep this check: a signal must only ever go to a process that this script started.
  if (!partProcess?.pid) return;
  try {
    process.kill(-partProcess.pid, signal);
  } catch {
    // No process of the part is left.
  }
}

/** Asks a part to stop. What still runs of it after STOP_TIMEOUT_MS is killed. */
function stopPart(part) {
  signalPart(part, 'SIGTERM');
  // unref: this timer alone does not keep the script alive when everything has stopped in time.
  setTimeout(() => signalPart(part, 'SIGKILL'), STOP_TIMEOUT_MS).unref();
}

function stopAllParts() {
  stopping = true;
  for (const part of running.keys()) stopPart(part);
}

function startPart(part) {
  const partProcess = spawn('npm', ['run', part.npmScript], {
    cwd: join(REPO_ROOT, part.folder),
    // The part gets no keyboard input. Its output comes to this script, which prints it line by line.
    stdio: ['ignore', 'pipe', 'pipe'],
    // The part gets its own process group, so signalPart reaches all of it: npm, the program that npm starts,
    // and what that program starts.
    detached: true,
    // A part that does not print to a terminal switches its colours off. FORCE_COLOR keeps them on.
    env: useColour ? { ...process.env, FORCE_COLOR: '1' } : process.env,
  });
  running.set(part, partProcess);

  for (const output of [partProcess.stdout, partProcess.stderr]) {
    createInterface({ input: output }).on('line', line => {
      // Empty lines only make the shared output longer.
      if (line.trim()) printLine(part, line);
    });
  }

  // "error": npm itself could not be started. "close" comes after it.
  partProcess.on('error', error => {
    printLine(part, paint(RED, `could not start: ${error.message}`));
  });

  // "exit": the process that this script started has ended. A program that the part started itself may still run.
  // It must stop too: it would keep its port, and "close" waits for it.
  partProcess.on('exit', () => stopPart(part));

  // "close": everything of the part has ended, and its last lines are printed.
  partProcess.on('close', (exitCode, signal) => {
    running.delete(part);
    if (!stopping) {
      // Nobody asked this part to stop. The demo does not work without it, so the command fails ("1" tells npm
      // that) and the other parts stop too.
      const how = signal ? `signal ${signal}` : `exit code ${exitCode}`;
      printLine(part, paint(RED, `stopped by itself (${how}). Its last lines above say why.`));
      if (running.size) console.log('The demo needs every part, so the rest stops too.');
      process.exitCode = 1;
      stopAllParts();
    }
    // Nothing is left to wait for, so the script ends by itself after this line.
    if (!running.size) console.log('Stopped.');
  });
}

// Every part needs its packages. Without them npm fails with an error that does not say what to do.
const notInstalled = PARTS.filter(part => !existsSync(join(REPO_ROOT, part.folder, 'node_modules')));
if (notInstalled.length) {
  for (const part of notInstalled) {
    const installCommand = `npm install --prefix ${part.folder}`;
    console.error(`The packages of ${part.folder}/ are not installed. Run this first: ${installCommand}`);
  }
  process.exit(1);
}

// SIGINT is Ctrl+C. SIGTERM is a "kill" from another program. SIGHUP is a closed terminal window.
for (const stopSignal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(stopSignal, () => {
    // A second Ctrl+C changes nothing: the parts are already stopping.
    if (stopping) return;
    console.log('\nStopping the demo...');
    stopAllParts();
  });
}

const partNames = PARTS.map(part => part.name).join(', ');
console.log(`Starting the Supergeil demo (${partNames}). The website prints its address. Ctrl+C stops everything.`);
for (const part of PARTS) startPart(part);
