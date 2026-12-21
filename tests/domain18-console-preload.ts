/* Console-noise guard preload (hardening 0895).
 *
 * Install with:  node --import ./tests/domain18-console-preload.ts --test ...
 *
 * Records console.error / console.warn calls and unhandled promise rejections.
 * At exit (when the run itself succeeded) any unexpected noise flips the exit
 * code to 1. Noise that is genuinely expected for a test can be allowlisted by
 * substring via SCHEMARICK_CONSOLE_ALLOW (comma-separated) - never silently.
 */
const errors: string[] = [];
const warnings: string[] = [];
const allow = (process.env.SCHEMARICK_CONSOLE_ALLOW ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const allowed = (text: string): boolean => allow.some((needle) => text.includes(needle));

const originalError = console.error.bind(console);
const originalWarn = console.warn.bind(console);

console.error = (...args: unknown[]) => {
  const text = args.map(String).join(' ');
  if (!allowed(text)) errors.push(text);
  originalError(...args);
};
console.warn = (...args: unknown[]) => {
  const text = args.map(String).join(' ');
  if (!allowed(text)) warnings.push(text);
  originalWarn(...args);
};

process.on('unhandledRejection', (reason) => {
  errors.push('unhandledRejection: ' + (reason instanceof Error ? reason.stack ?? reason.message : String(reason)));
});

process.on('exit', (code) => {
  if (code !== 0) return; // a failing run already fails; don't mask its exit code
  if (!errors.length && !warnings.length) return;
  originalError(`CONSOLE-NOISE FAIL: ${errors.length} error(s), ${warnings.length} warning(s) were emitted during the run`);
  for (const e of errors.slice(0, 10)) originalError('  error: ' + e.split('\n')[0]);
  for (const w of warnings.slice(0, 10)) originalError('  warn:  ' + w.split('\n')[0]);
  if (errors.length + warnings.length > 20) originalError(`  ... ${errors.length + warnings.length - 20} more`);
  process.exitCode = 1;
});
