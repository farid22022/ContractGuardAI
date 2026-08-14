import ts from 'typescript';

export const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export function normalizeEndpointExpression(node: ts.Expression): {
  endpoint: string | null;
  dynamic: boolean;
} {
  const normalized = endpointFromExpression(node);
  if (!normalized) {
    return { endpoint: null, dynamic: true };
  }

  return { endpoint: normalizePath(normalized), dynamic: false };
}

export function normalizePath(input: string) {
  const withoutQuery = input.split('?')[0] ?? '';
  const withoutHash = withoutQuery.split('#')[0] ?? '';
  const path = pathnameFromUrl(withoutHash) ?? withoutHash;
  const trimmed = path.trim();
  if (!trimmed) {
    return null;
  }

  const prefixed = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return prefixed.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
}

export function pathMatches(contractPath: string | null, consumerPath: string | null) {
  if (!contractPath || !consumerPath) {
    return false;
  }

  const contractParts = splitPath(contractPath);
  const consumerParts = splitPath(consumerPath);
  if (contractParts.length !== consumerParts.length) {
    return false;
  }

  return contractParts.every((part, index) => {
    const consumerPart = consumerParts[index];
    return Boolean(
      consumerPart
      && (isTemplatePart(part) || isTemplatePart(consumerPart) || part === consumerPart)
    );
  });
}

function endpointFromExpression(node: ts.Expression): string | null {
  if (ts.isStringLiteralLike(node)) {
    return node.text;
  }

  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }

  if (ts.isTemplateExpression(node)) {
    let value = node.head.text;
    for (const span of node.templateSpans) {
      value += `{${placeholderName(span.expression)}}${span.literal.text}`;
    }
    return value;
  }

  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = endpointFromExpression(node.left);
    const right = endpointFromExpression(node.right);
    if (left && right) {
      return `${left}${right}`;
    }
    if (left) {
      return `${left}{param}`;
    }
    if (right) {
      return `{param}${right}`;
    }
  }

  return null;
}

function placeholderName(expression: ts.Expression) {
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return expression.name.text;
  }
  return 'param';
}

function pathnameFromUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.pathname;
  } catch {
    return null;
  }
}

function splitPath(path: string) {
  return path.split('/').filter(Boolean);
}

function isTemplatePart(value: string | undefined) {
  return Boolean(value?.startsWith('{') && value.endsWith('}'));
}
