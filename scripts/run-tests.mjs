import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const files = readdirSync('test')
  .filter((f) => f.endsWith('.test.mjs'))
  .sort()
  .map((f) => join('test', f));

if (files.length === 0) process.exit(1);
const res = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(res.status ?? 1);
