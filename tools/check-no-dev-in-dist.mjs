import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const failures = [];
function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) scan(path);
    else if (entry.isFile()) {
      const contents = readFileSync(path);
      for (const marker of ['DEVFIX', '__ttScenes']) {
        if (contents.includes(marker)) failures.push(`${path}: ${marker}`);
      }
    }
  }
}
scan('dist');
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log('dist: no development scene markers');
