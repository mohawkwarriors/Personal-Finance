#!/usr/bin/env node
/**
 * CLI helper to generate an `APP_MASTER_PASSWORD_HASH` value in canonical
 * `scrypt:<salt_hex>:<derived_key_hex>` format (matching `src/server/auth.ts`).
 *
 * Usage:
 *   npm run hash-password
 *   npm run hash-password -- "your-strong-password"
 */

import crypto from 'node:crypto';
import process from 'node:process';
import readline from 'node:readline';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const MIN_PASSWORD_LEN = 8;

function formatScryptHash(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 32, SCRYPT_PARAMS);
  return `scrypt:${salt.toString('hex')}:${derived.toString('hex')}`;
}

async function promptHiddenPassword(promptText) {
  if (!process.stdin.isTTY) {
    // Allow piping password via stdin (e.g. printf '%s' "$PW" | npm run hash-password)
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function writeMasked(str) {
      if (str.includes('\n') || str.includes('\r')) {
        origWrite.call(this, str);
      }
    };
    process.stdout.write(promptText);
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.on('error', reject);
  });
}

async function main() {
  let password = process.argv[2];

  if (password === '--help' || password === '-h') {
    console.log('Usage: npm run hash-password [-- <password>]');
    console.log('Generates APP_MASTER_PASSWORD_HASH in scrypt:<salt_hex>:<hash_hex> format.');
    process.exit(0);
  }

  if (password === undefined) {
    password = await promptHiddenPassword('Enter master password (min 8 chars): ');
    if (process.stdin.isTTY) {
      const confirm = await promptHiddenPassword('Confirm master password: ');
      if (password !== confirm) {
        console.error('Error: Passwords do not match.');
        process.exit(1);
      }
    }
  }

  const trimmed = String(password || '').trim();
  if (trimmed.length < MIN_PASSWORD_LEN) {
    console.error(`Error: Master password must be at least ${MIN_PASSWORD_LEN} characters.`);
    process.exit(1);
  }

  const hash = formatScryptHash(trimmed);
  console.log(`\nAPP_MASTER_PASSWORD_HASH=${hash}\n`);
}

main().catch((err) => {
  console.error('Failed to hash password:', err?.message || err);
  process.exit(1);
});
