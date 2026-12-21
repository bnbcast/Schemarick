/* Run the whole Domain 18 suite (testing/fuzzing/property/regression) in one command.
 * Uses --expose-gc so the soak tests can assert heap stability as well.
 *
 *   node --experimental-strip-types scripts/test-domain18.ts
 */
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

const files = readdirSync(join(REPO_ROOT, 'tests'))
  .filter((f) => /^domain18-.*\.test\.ts$/.test(f))
  .sort()
  .map((f) => join(REPO_ROOT, 'tests', f));
if (!files.length) {
  console.error('FAIL no tests/domain18-*.test.ts files found');
  process.exit(1);
}
console.log(`domain18: ${files.length} test files`);
const res = spawnSync(process.execPath, ['--expose-gc', '--experimental-strip-types', '--test', ...files], {
  cwd: REPO_ROOT,
  stdio: 'inherit'
});
process.exit(res.status ?? 1);
