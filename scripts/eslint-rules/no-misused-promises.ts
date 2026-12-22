// SPDX-License-Identifier: MIT
/* Local ESLint rule (hardening 0063): no misused promises.
 *
 * Flags promises used where a boolean or a synchronous callback is expected:
 *
 *   if (fetch('/api')) {}                         // promise in condition
 *   promise && run();                             // promise in logical test
 *   items.forEach(async (item) => { await f(item); });  // async callback
 *   setTimeout(async () => { await save(); }, 0);       // async timer callback
 *
 * The local equivalent exists because the project builds with TypeScript 7,
 * which cannot back @typescript-eslint's parser.
 */
import { collectAsyncNames, isAsyncFunction, isPromiseExpression, unwrap, type AstNode } from './promise-helpers.ts';

interface RuleContext {
  report(descriptor: { node: AstNode; messageId: string }): void;
}

const VOID_CALLBACK_METHODS = new Set(['forEach', 'filter', 'some', 'every', 'find', 'findIndex', 'sort', 'reduce']);
const CALLBACK_APIS = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'addEventListener', 'removeEventListener']);

function isConditionPromise(node: unknown, asyncNames: ReadonlySet<string>): boolean {
  return Boolean(node) && isPromiseExpression(node, asyncNames);
}

export const noMisusedPromises = {
  meta: {
    type: 'problem' as const,
    docs: { description: 'Disallow promises in conditions and async callbacks where a sync value is expected' },
    schema: [],
    messages: {
      condition: 'Promise used in a condition is always truthy. Await it before testing its result.',
      callback: 'Async function passed where a synchronous callback is expected; errors and ordering are not awaited.'
    }
  },
  create(context: RuleContext) {
    let asyncNames = new Set<string>();
    const reportCondition = (node: unknown) => {
      if (isConditionPromise(node, asyncNames) && node && typeof node === 'object') {
        context.report({ node: node as AstNode, messageId: 'condition' });
      }
    };
    return {
      Program(node: AstNode) {
        asyncNames = collectAsyncNames(node);
      },
      IfStatement(node: AstNode) { reportCondition(node.test); },
      WhileStatement(node: AstNode) { reportCondition(node.test); },
      DoWhileStatement(node: AstNode) { reportCondition(node.test); },
      ForStatement(node: AstNode) { if (node.test) reportCondition(node.test); },
      ConditionalExpression(node: AstNode) { reportCondition(node.test); },
      LogicalExpression(node: AstNode) {
        if (node.operator === '&&' || node.operator === '||' || node.operator === '??') {
          reportCondition(node.left);
        }
      },
      CallExpression(node: AstNode) {
        const callee = unwrap(node.callee);
        if (!callee) return;
        const args = Array.isArray(node.arguments) ? node.arguments : [];
        let methodName = '';
        if (callee.type === 'Identifier' && typeof callee.name === 'string') {
          methodName = callee.name;
          if (CALLBACK_APIS.has(methodName) && args.some((arg) => isAsyncFunction(unwrap(arg)))) {
            context.report({ node, messageId: 'callback' });
          }
        } else if (callee.type === 'MemberExpression' && !callee.computed) {
          const property = unwrap(callee.property);
          methodName = property && property.type === 'Identifier' && typeof property.name === 'string' ? property.name : '';
          if (VOID_CALLBACK_METHODS.has(methodName)) {
            const callback = unwrap(args[0]);
            if (isAsyncFunction(callback)) context.report({ node, messageId: 'callback' });
          }
        }
      },
      NewExpression(node: AstNode) {
        const callee = unwrap(node.callee);
        const args = Array.isArray(node.arguments) ? node.arguments : [];
        if (callee && callee.type === 'Identifier' && callee.name === 'Promise' && args.some((arg) => isAsyncFunction(unwrap(arg)))) {
          context.report({ node, messageId: 'callback' });
        }
      }
    };
  }
};
