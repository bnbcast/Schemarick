// SPDX-License-Identifier: MIT
/* Local ESLint rule (hardening 0059): switches over discriminated-union
 * discriminants must end in an `assertNever(...)` default branch, so adding a
 * union variant becomes a compile error instead of silently falling through.
 *
 * The discriminant is recognised by name (`kind`, `type`, `mode`, `status`,
 * `state`, `action`, `*Kind`, `*Type`, ...) because the rule has no type
 * information (the project uses the native TypeScript compiler).
 */
import type { AstNode } from './promise-helpers.ts';

interface RuleContext {
  report(descriptor: { node: AstNode; messageId: string; data?: Record<string, string> }): void;
}

function isUnionishName(name: string): boolean {
  return /^(kind|type|mode|status|state|variant|op|action|reason|code|phase|role|severity|category|shape)$/i.test(name) ||
    /(Kind|Type|Mode|Status|State|Action|Variant|Phase|Role|Severity|Category|Shape)$/.test(name);
}

function discriminantName(node: unknown): string {
  const n = node as AstNode | null | undefined;
  if (!n) return '';
  if (n.type === 'Identifier' && typeof n.name === 'string') return n.name;
  if (n.type === 'MemberExpression' && !n.computed) {
    const prop = n.property as AstNode | undefined;
    if (prop && prop.type === 'Identifier' && typeof prop.name === 'string') return prop.name;
  }
  if (n.type === 'TSNonNullExpression') return discriminantName(n.expression);
  if (n.type === 'TSAsExpression') return discriminantName(n.expression);
  return '';
}

function containsAssertNever(statement: unknown): boolean {
  if (!statement || typeof statement !== 'object') return false;
  const stack: AstNode[] = [statement as AstNode];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const callee = node.callee as AstNode | undefined;
    if (node.type === 'CallExpression' && callee && callee.type === 'Identifier' && callee.name === 'assertNever') return true;
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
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
  return false;
}

export const switchExhaustiveness = {
  meta: {
    type: 'problem' as const,
    docs: { description: 'Require assertNever in the default branch of switches over discriminated unions' },
    schema: [],
    messages: {
      missing: 'Switch over "{{name}}" needs a default branch calling assertNever(value) so new variants fail to compile.',
      fallback: 'Default branch of the "{{name}}" switch must call assertNever(value) instead of returning a fallback.'
    }
  },
  create(context: RuleContext) {
    return {
      SwitchStatement(node: AstNode) {
        const name = discriminantName(node.discriminant);
        if (!name || !isUnionishName(name)) return;
        const cases = (Array.isArray(node.cases) ? node.cases : []) as AstNode[];
        const defaultClause = cases.find((c) => c.test === null);
        if (!defaultClause) {
          context.report({ node, messageId: 'missing', data: { name } });
          return;
        }
        const consequent = Array.isArray(defaultClause.consequent) ? defaultClause.consequent : [];
        if (!consequent.some(containsAssertNever)) {
          context.report({ node: defaultClause, messageId: 'fallback', data: { name } });
        }
      }
    };
  }
};
