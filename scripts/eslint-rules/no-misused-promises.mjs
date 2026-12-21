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
import { collectAsyncNames, isAsyncFunction, isPromiseExpression, unwrap } from './promise-helpers.mjs';

const VOID_CALLBACK_METHODS = new Set(['forEach', 'filter', 'some', 'every', 'find', 'findIndex', 'sort', 'reduce']);
const CALLBACK_APIS = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'addEventListener', 'removeEventListener']);

function isConditionPromise(node, asyncNames) {
  return Boolean(node) && isPromiseExpression(node, asyncNames);
}

export const noMisusedPromises = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow promises in conditions and async callbacks where a sync value is expected' },
    schema: [],
    messages: {
      condition: 'Promise used in a condition is always truthy. Await it before testing its result.',
      callback: 'Async function passed where a synchronous callback is expected; errors and ordering are not awaited.'
    }
  },
  create(context) {
    let asyncNames = new Set();
    const reportCondition = (node) => {
      if (isConditionPromise(node, asyncNames)) context.report({ node, messageId: 'condition' });
    };
    return {
      Program(node) {
        asyncNames = collectAsyncNames(node);
      },
      IfStatement(node) { reportCondition(node.test); },
      WhileStatement(node) { reportCondition(node.test); },
      DoWhileStatement(node) { reportCondition(node.test); },
      ForStatement(node) { if (node.test) reportCondition(node.test); },
      ConditionalExpression(node) { reportCondition(node.test); },
      LogicalExpression(node) {
        if (node.operator === '&&' || node.operator === '||' || node.operator === '??') {
          reportCondition(node.left);
        }
      },
      CallExpression(node) {
        const callee = unwrap(node.callee);
        if (!callee) return;
        let methodName = '';
        if (callee.type === 'Identifier') {
          methodName = callee.name;
          if (CALLBACK_APIS.has(methodName) && node.arguments.some((arg) => isAsyncFunction(unwrap(arg)))) {
            context.report({ node, messageId: 'callback' });
          }
        } else if (callee.type === 'MemberExpression' && !callee.computed) {
          const property = unwrap(callee.property);
          methodName = property && property.type === 'Identifier' ? property.name : '';
          if (VOID_CALLBACK_METHODS.has(methodName)) {
            const callback = unwrap(node.arguments[0]);
            if (isAsyncFunction(callback)) context.report({ node, messageId: 'callback' });
          }
        }
      },
      NewExpression(node) {
        const callee = unwrap(node.callee);
        if (callee && callee.type === 'Identifier' && callee.name === 'Promise' && node.arguments.some((arg) => isAsyncFunction(unwrap(arg)))) {
          context.report({ node, messageId: 'callback' });
        }
      }
    };
  }
};
