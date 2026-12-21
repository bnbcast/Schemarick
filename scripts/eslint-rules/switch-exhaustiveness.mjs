// SPDX-License-Identifier: MIT
/* Local ESLint rule (hardening 0059): switches over discriminated-union
 * discriminants must end in an `assertNever(...)` default branch, so adding a
 * union variant becomes a compile error instead of silently falling through.
 *
 * The discriminant is recognised by name (`kind`, `type`, `mode`, `status`,
 * `state`, `action`, `*Kind`, `*Type`, ...) because the rule has no type
 * information (the project uses the native TypeScript compiler).
 */
function isUnionishName(name) {
  return /^(kind|type|mode|status|state|variant|op|action|reason|code|phase|role|severity|category|shape)$/i.test(name) ||
    /(Kind|Type|Mode|Status|State|Action|Variant|Phase|Role|Severity|Category|Shape)$/.test(name);
}

function discriminantName(node) {
  if (!node) return '';
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') return node.property.name;
  if (node.type === 'TSNonNullExpression') return discriminantName(node.expression);
  if (node.type === 'TSAsExpression') return discriminantName(node.expression);
  return '';
}

function containsAssertNever(statement) {
  if (!statement) return false;
  const stack = [statement];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'CallExpression' && node.callee && node.callee.type === 'Identifier' && node.callee.name === 'assertNever') return true;
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      const value = node[key];
      if (Array.isArray(value)) stack.push(...value);
      else if (value && typeof value === 'object' && typeof value.type === 'string') stack.push(value);
    }
  }
  return false;
}

export const switchExhaustiveness = {
  meta: {
    type: 'problem',
    docs: { description: 'Require assertNever in the default branch of switches over discriminated unions' },
    schema: [],
    messages: {
      missing: 'Switch over "{{name}}" needs a default branch calling assertNever(value) so new variants fail to compile.',
      fallback: 'Default branch of the "{{name}}" switch must call assertNever(value) instead of returning a fallback.'
    }
  },
  create(context) {
    return {
      SwitchStatement(node) {
        const name = discriminantName(node.discriminant);
        if (!name || !isUnionishName(name)) return;
        const defaultClause = node.cases.find((c) => c.test === null);
        if (!defaultClause) {
          context.report({ node, messageId: 'missing', data: { name } });
          return;
        }
        if (!defaultClause.consequent.some(containsAssertNever)) {
          context.report({ node: defaultClause, messageId: 'fallback', data: { name } });
        }
      }
    };
  }
};
