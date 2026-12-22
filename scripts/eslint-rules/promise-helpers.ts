// SPDX-License-Identifier: MIT
/* Shared helpers for the local promise ESLint rules (hardening 0063).
 *
 * The project builds with TypeScript 7 (native compiler), which cannot back
 * @typescript-eslint's parser, so the promise-safety rules are implemented
 * locally over the Babel AST. They are deliberately conservative: they only
 * flag calls that are provably promise-producing without type information
 * (same-file async functions, well-known async Web APIs, promise chains),
 * so existing synchronous code stays clean.
 */

export interface AstNode {
  type: string;
  [key: string]: unknown;
}

export function unwrap(node: unknown): AstNode | null {
  let current = node as AstNode | null | undefined;
  while (current) {
    switch (current.type) {
      case 'TSAsExpression':
      case 'TSTypeAssertion':
      case 'TSNonNullExpression':
      case 'TSSatisfiesExpression':
      case 'ChainExpression':
      case 'ParenthesizedExpression':
        current = current.expression as AstNode | null | undefined;
        break;
      default:
        return current;
    }
  }
  return null;
}

export function isAsyncFunction(node: unknown): boolean {
  const n = node as AstNode | null | undefined;
  return Boolean(n) && (n?.type === 'FunctionExpression' || n?.type === 'ArrowFunctionExpression') && n.async === true;
}

/** Names of async functions declared in this file (top-level or nested). */
export function collectAsyncNames(program: AstNode): Set<string> {
  const names = new Set<string>();
  const stack: AstNode[] = [program];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const id = node.id as AstNode | null | undefined;
    if (node.type === 'FunctionDeclaration' && node.async && id && id.type === 'Identifier' && typeof id.name === 'string') {
      names.add(id.name);
    } else if (node.type === 'VariableDeclarator' && id && id.type === 'Identifier' && typeof id.name === 'string' && isAsyncFunction(node.init)) {
      names.add(id.name);
    }
    for (const key of Object.keys(node)) {
      if (key === 'parent' || key === 'loc' || key === 'range') continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item && typeof item === 'object' && typeof (item as AstNode).type === 'string') stack.push(item as AstNode);
        }
      } else if (value && typeof value === 'object' && typeof (value as AstNode).type === 'string') {
        stack.push(value as AstNode);
      }
    }
  }
  return names;
}

const ASYNC_PROPERTIES = new Set([
  'then',
  'catch',
  'finally',
  'writeText',
  'readText',
  'showOpenFilePicker',
  'showSaveFilePicker',
  'showDirectoryPicker',
  'decodeAudioData',
  'requestPermission'
]);

function rootName(node: unknown): string {
  let current = unwrap(node);
  while (current && current.type === 'MemberExpression') current = unwrap(current.object);
  return current && current.type === 'Identifier' && typeof current.name === 'string' ? current.name : '';
}

/** True when the expression evaluates to a Promise by construction. */
export function isPromiseExpression(node: unknown, asyncNames: ReadonlySet<string>): boolean {
  const expr = unwrap(node);
  if (!expr) return false;
  if (expr.type === 'AwaitExpression') return false;
  if (expr.type === 'NewExpression') {
    const c = unwrap(expr.callee);
    if (c?.type === 'Identifier' && c.name === 'Promise') return true;
  }
  if (expr.type !== 'CallExpression' && expr.type !== 'OptionalCallExpression') return false;
  const callee = unwrap(expr.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier' && typeof callee.name === 'string') {
    return callee.name === 'fetch' || asyncNames.has(callee.name);
  }
  if (callee.type === 'MemberExpression' && !callee.computed) {
    const property = unwrap(callee.property);
    const propName = property && property.type === 'Identifier' && typeof property.name === 'string' ? property.name : '';
    if (ASYNC_PROPERTIES.has(propName)) return true;
    const root = rootName(callee.object);
    if (root === 'Promise') return true;
    if (root === 'caches' && ['open', 'match', 'put', 'add', 'addAll', 'delete', 'keys'].includes(propName)) return true;
    if (root === 'navigator' && propName === 'requestPermission') return true;
  }
  return false;
}
