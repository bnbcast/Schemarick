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

export function unwrap(node) {
  let current = node;
  while (current) {
    switch (current.type) {
      case 'TSAsExpression':
      case 'TSTypeAssertion':
      case 'TSNonNullExpression':
      case 'TSSatisfiesExpression':
      case 'ChainExpression':
      case 'ParenthesizedExpression':
        current = current.expression;
        break;
      default:
        return current;
    }
  }
  return current;
}

export function isAsyncFunction(node) {
  return Boolean(node) && (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') && node.async === true;
}

/** Names of async functions declared in this file (top-level or nested). */
export function collectAsyncNames(program) {
  const names = new Set();
  const stack = [program];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'FunctionDeclaration' && node.async && node.id && node.id.type === 'Identifier') {
      names.add(node.id.name);
    } else if (node.type === 'VariableDeclarator' && node.id && node.id.type === 'Identifier' && isAsyncFunction(node.init)) {
      names.add(node.id.name);
    }
    for (const key of Object.keys(node)) {
      if (key === 'parent' || key === 'loc' || key === 'range') continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const item of value) if (item && typeof item === 'object' && typeof item.type === 'string') stack.push(item);
      } else if (value && typeof value === 'object' && typeof value.type === 'string') {
        stack.push(value);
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

function rootName(node) {
  let current = unwrap(node);
  while (current && current.type === 'MemberExpression') current = unwrap(current.object);
  return current && current.type === 'Identifier' ? current.name : '';
}

/** True when the expression evaluates to a Promise by construction. */
export function isPromiseExpression(node, asyncNames) {
  const expr = unwrap(node);
  if (!expr) return false;
  if (expr.type === 'AwaitExpression') return false;
  if (expr.type === 'NewExpression' && unwrap(expr.callee)?.type === 'Identifier' && unwrap(expr.callee).name === 'Promise') {
    return true;
  }
  if (expr.type !== 'CallExpression' && expr.type !== 'OptionalCallExpression') return false;
  const callee = unwrap(expr.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier') {
    return callee.name === 'fetch' || asyncNames.has(callee.name);
  }
  if (callee.type === 'MemberExpression' && !callee.computed) {
    const property = unwrap(callee.property);
    const propName = property && property.type === 'Identifier' ? property.name : '';
    if (ASYNC_PROPERTIES.has(propName)) return true;
    const root = rootName(callee.object);
    if (root === 'Promise') return true;
    if (root === 'caches' && ['open', 'match', 'put', 'add', 'addAll', 'delete', 'keys'].includes(propName)) return true;
    if (root === 'navigator' && propName === 'requestPermission') return true;
  }
  return false;
}
