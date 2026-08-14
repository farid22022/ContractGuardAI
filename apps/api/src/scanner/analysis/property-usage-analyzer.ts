import ts from 'typescript';
import { PropertyAccessType } from '@prisma/client';

export type AccessChain = {
  root: string;
  properties: string[];
  accessType: PropertyAccessType;
  optional: boolean;
  dynamic: boolean;
};

const CHAIN_METHODS = new Set([
  'at',
  'filter',
  'find',
  'forEach',
  'includes',
  'join',
  'map',
  'reduce',
  'slice',
  'some',
  'sort',
  'split',
  'toFixed',
  'toLocaleString',
  'toLowerCase',
  'toString',
  'toUpperCase',
  'trim'
]);

export function isNestedAccess(node: ts.Node) {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent))
    && parent.expression === node
  );
}

export function extractAccessChain(node: ts.Expression): AccessChain | null {
  const parts: string[] = [];
  let current: ts.Expression = node;
  let optional = false;
  let dynamic = false;
  let accessType: PropertyAccessType = 'DIRECT';

  while (true) {
    if (ts.isPropertyAccessExpression(current)) {
      parts.unshift(current.name.text);
      optional = optional || Boolean(current.questionDotToken);
      current = current.expression;
      continue;
    }

    if (ts.isElementAccessExpression(current)) {
      const property = stringFromLiteral(current.argumentExpression);
      if (property) {
        parts.unshift(property);
        accessType = 'ELEMENT';
      } else {
        dynamic = true;
        accessType = 'DYNAMIC';
      }
      current = current.expression;
      continue;
    }

    if (ts.isIdentifier(current)) {
      return {
        root: current.text,
        properties: trimCalledMethod(node, parts),
        accessType: optional ? 'OPTIONAL' : accessType,
        optional,
        dynamic
      };
    }

    return null;
  }
}

function trimCalledMethod(node: ts.Expression, properties: string[]) {
  if (properties.length <= 1) {
    return properties;
  }

  const parent = node.parent;
  const last = properties[properties.length - 1];
  if (last && ts.isCallExpression(parent) && parent.expression === node && CHAIN_METHODS.has(last)) {
    return properties.slice(0, -1);
  }

  return properties;
}

function stringFromLiteral(node: ts.Expression | undefined) {
  if (!node) {
    return null;
  }
  if (ts.isStringLiteralLike(node)) {
    return node.text;
  }
  return null;
}
