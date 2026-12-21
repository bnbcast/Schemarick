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
const MUTATING_METHODS = new Set([
  'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill',
  'copyWithin', 'set', 'add', 'delete', 'clear'
]);

function paramNames(pattern, out) {
  if (!pattern) return out;
  switch (pattern.type) {
    case 'Identifier':
      out.add(pattern.name);
      break;
    case 'AssignmentPattern':
      paramNames(pattern.left, out);
      break;
    case 'RestElement':
      paramNames(pattern.argument, out);
      break;
    case 'ObjectPattern':
      for (const prop of pattern.properties) {
        paramNames(prop.type === 'RestElement' ? prop.argument : prop.value, out);
      }
      break;
    case 'ArrayPattern':
      for (const element of pattern.elements) paramNames(element, out);
      break;
    default:
      break;
  }
  return out;
}

/** Root identifier of a member chain like a.b[c].d -> a (TS wrappers unwrapped). */
function rootIdentifier(node) {
  let current = node;
  while (current) {
    switch (current.type) {
      case 'Identifier':
        return current;
      case 'MemberExpression':
        current = current.object;
        break;
      case 'TSAsExpression':
      case 'TSTypeAssertion':
      case 'TSNonNullExpression':
      case 'TSSatisfiesExpression':
        current = current.expression;
        break;
      case 'ChainExpression':
        current = current.expression;
        break;
      default:
        return null;
    }
  }
  return null;
}

export const noParamMutation = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow hidden mutation of function arguments' },
    schema: [],
    messages: {
      mutated: "'{{name}}' is a function argument and must not be mutated (return a new value instead)."
    }
  },
  create(context) {
    const frames = [];

    function enterFunction(node) {
      const names = new Set();
      for (const param of node.params) paramNames(param, names);
      frames.push(names);
    }

    function leaveFunction() {
      frames.pop();
    }

    function isParam(name) {
      if (!name) return false;
      for (let i = frames.length - 1; i >= 0; i--) {
        if (frames[i].has(name)) return true;
      }
      return false;
    }

    function report(identifier) {
      context.report({ node: identifier, messageId: 'mutated', data: { name: identifier.name } });
    }

    return {
      FunctionDeclaration: enterFunction,
      'FunctionDeclaration:exit': leaveFunction,
      FunctionExpression: enterFunction,
      'FunctionExpression:exit': leaveFunction,
      ArrowFunctionExpression: enterFunction,
      'ArrowFunctionExpression:exit': leaveFunction,
      AssignmentExpression(node) {
        const root = rootIdentifier(node.left);
        if (root && isParam(root.name)) report(root);
      },
      UpdateExpression(node) {
        const root = rootIdentifier(node.argument);
        if (root && isParam(root.name)) report(root);
      },
      UnaryExpression(node) {
        if (node.operator !== 'delete') return;
        const root = rootIdentifier(node.argument);
        if (root && isParam(root.name)) report(root);
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== 'MemberExpression' || callee.computed) return;
        const method = callee.property.type === 'Identifier' ? callee.property.name : '';
        if (callee.object.type === 'Identifier' && callee.object.name === 'Object' && method === 'assign') {
          const target = node.arguments[0] ? rootIdentifier(node.arguments[0]) : null;
          if (target && isParam(target.name)) report(target);
          return;
        }
        const root = rootIdentifier(callee.object);
        if (!root || !isParam(root.name)) return;
        if (MUTATING_METHODS.has(method)) report(root);
      }
    };
  }
};
