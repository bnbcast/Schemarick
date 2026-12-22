// SPDX-License-Identifier: MIT
/* Local ESLint rule (hardening 0063): no floating promises.
 *
 * Flags an expression statement that evaluates to a Promise and is neither
 * awaited nor explicitly discarded with `void`:
 *
 *   fetch('/api/state');            // flagged
 *   loadProject();                  // flagged when loadProject is async in this file
 *   void fetch('/api/state');       // allowed (explicitly ignored)
 *   await fetch('/api/state');      // allowed
 *
 * The local equivalent exists because the project builds with TypeScript 7,
 * which cannot back @typescript-eslint's parser.
 */
import { collectAsyncNames, isPromiseExpression, unwrap, type AstNode } from './promise-helpers.ts';

interface RuleContext {
  report(descriptor: { node: AstNode; messageId: string }): void;
}

export const noFloatingPromises = {
  meta: {
    type: 'problem' as const,
    docs: { description: 'Disallow unhandled promise-producing expression statements' },
    schema: [],
    messages: {
      floating: 'Promise returned by this call is not handled. Await it, return it, or prefix the call with `void` to ignore it explicitly.'
    }
  },
  create(context: RuleContext) {
    let asyncNames = new Set<string>();
    return {
      Program(node: AstNode) {
        asyncNames = collectAsyncNames(node);
      },
      ExpressionStatement(node: AstNode) {
        const expression = unwrap(node.expression);
        if (!expression || expression.type === 'AwaitExpression') return;
        if (expression.type === 'UnaryExpression' && expression.operator === 'void') return;
        if (isPromiseExpression(expression, asyncNames)) {
          context.report({ node, messageId: 'floating' });
        }
      }
    };
  }
};
