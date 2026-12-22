// SPDX-License-Identifier: MIT
/* Local ESLint rule (hardening 0077): forbid hidden mutation of function
 * arguments in simulation kernels and geometry helpers.
 *
 * Flagged:
 *   function f(p) { p.x = 1; }            // member assignment
 *   function f(p) { p = other; }          // parameter reassignment
 *   function f(a) { a.sort(); }           // in-place array/collection methods
 *   function f(o) { Object.assign(o, x); }
 *   function f(o) { delete o.k; }
 *
 * Allowed (not hidden mutation):
 *   e.preventDefault(), ctx.save(), map.set(k, v) where map is local
 *   ...i.e. method calls are only flagged when the method mutates in place.
 *
 * The rule is deliberately conservative: it reports only the patterns above so
 * existing UI code (event handlers calling preventDefault etc.) stays clean.
 */
import type { AstNode } from './promise-helpers.ts';

interface RuleContext {
  report(descriptor: { node: AstNode; messageId: string; data?: Record<string, string> }): void;
}

const MUTATING_METHODS = new Set([
  'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill',
  'copyWithin', 'set', 'add', 'delete', 'clear'
]);

function paramNames(pattern: unknown, out: Set<string>): Set<string> {
  const p = pattern as AstNode | null | undefined;
  if (!p) return out;
  switch (p.type) {
    case 'Identifier':
      if (typeof p.name === 'string') out.add(p.name);
      break;
    case 'AssignmentPattern':
      paramNames(p.left, out);
      break;
    case 'RestElement':
      paramNames(p.argument, out);
      break;
    case 'ObjectPattern':
      for (const prop of (Array.isArray(p.properties) ? p.properties : []) as AstNode[]) {
        paramNames(prop.type === 'RestElement' ? prop.argument : prop.value, out);
      }
      break;
    case 'ArrayPattern':
      for (const element of (Array.isArray(p.elements) ? p.elements : [])) paramNames(element, out);
      break;
    default:
      break;
  }
  return out;
}

/** Root identifier of a member chain like a.b[c].d -> a (TS wrappers unwrapped). */
function rootIdentifier(node: unknown): (AstNode & { name: string }) | null {
  let current = node as AstNode | null | undefined;
  while (current) {
    switch (current.type) {
      case 'Identifier':
        return typeof current.name === 'string' ? (current as AstNode & { name: string }) : null;
      case 'MemberExpression':
        current = current.object as AstNode | null | undefined;
        break;
      case 'TSAsExpression':
      case 'TSTypeAssertion':
      case 'TSNonNullExpression':
      case 'TSSatisfiesExpression':
      case 'ChainExpression':
        current = current.expression as AstNode | null | undefined;
        break;
      default:
        return null;
    }
  }
  return null;
}

export const noParamMutation = {
  meta: {
    type: 'problem' as const,
    docs: { description: 'Disallow hidden mutation of function arguments' },
    schema: [],
    messages: {
      mutated: "'{{name}}' is a function argument and must not be mutated (return a new value instead)."
    }
  },
  create(context: RuleContext) {
    const frames: Array<Set<string>> = [];

    function enterFunction(node: AstNode) {
      const names = new Set<string>();
      for (const param of (Array.isArray(node.params) ? node.params : [])) paramNames(param, names);
      frames.push(names);
    }

    function leaveFunction() {
      frames.pop();
    }

    function isParam(name: string): boolean {
      if (!name) return false;
      for (let i = frames.length - 1; i >= 0; i--) {
        if (frames[i]?.has(name)) return true;
      }
      return false;
    }

    function report(identifier: AstNode & { name: string }) {
      context.report({ node: identifier, messageId: 'mutated', data: { name: identifier.name } });
    }

    return {
      FunctionDeclaration: enterFunction,
      'FunctionDeclaration:exit': leaveFunction,
      FunctionExpression: enterFunction,
      'FunctionExpression:exit': leaveFunction,
      ArrowFunctionExpression: enterFunction,
      'ArrowFunctionExpression:exit': leaveFunction,
      AssignmentExpression(node: AstNode) {
        const root = rootIdentifier(node.left);
        if (root && isParam(root.name)) report(root);
      },
      UpdateExpression(node: AstNode) {
        const root = rootIdentifier(node.argument);
        if (root && isParam(root.name)) report(root);
      },
      UnaryExpression(node: AstNode) {
        if (node.operator !== 'delete') return;
        const root = rootIdentifier(node.argument);
        if (root && isParam(root.name)) report(root);
      },
      CallExpression(node: AstNode) {
        const callee = node.callee as AstNode | undefined;
        if (!callee || callee.type !== 'MemberExpression' || callee.computed) return;
        const prop = callee.property as AstNode | undefined;
        const obj = callee.object as AstNode | undefined;
        const method = prop && prop.type === 'Identifier' && typeof prop.name === 'string' ? prop.name : '';
        const args = Array.isArray(node.arguments) ? node.arguments : [];
        if (obj && obj.type === 'Identifier' && obj.name === 'Object' && method === 'assign') {
          const target = args[0] ? rootIdentifier(args[0]) : null;
          if (target && isParam(target.name)) report(target);
          return;
        }
        const root = rootIdentifier(obj);
        if (!root || !isParam(root.name)) return;
        if (MUTATING_METHODS.has(method)) report(root);
      }
    };
  }
};
