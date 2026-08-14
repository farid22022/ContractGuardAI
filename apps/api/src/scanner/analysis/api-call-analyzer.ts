import {
  ApiUsageType,
  ImpactConfidence,
  PropertyAccessType,
  SourceLanguage
} from '@prisma/client';
import ts from 'typescript';
import {
  EndpointDescriptor,
  FileAnalysisResult,
  FunctionEndpoint,
  SourceLocation
} from '../scanner.types';
import { HTTP_METHODS, normalizeEndpointExpression } from './endpoint-analyzer';
import { ImportAnalyzer, looksLikeClient } from './import-analyzer';
import { extractAccessChain, isNestedAccess } from './property-usage-analyzer';

type Binding = EndpointDescriptor & {
  source: 'axios-response' | 'fetch-response' | 'data';
};

const DEFAULT_CLIENT_NAMES = new Set(['api', 'apiClient', 'client', 'http', 'httpClient', 'request']);
const COMPARISON_OPERATORS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken
]);

export class ApiCallAnalyzer {
  private readonly importAnalyzer = new ImportAnalyzer();

  collectFunctionEndpoints(sourceFile: ts.SourceFile, language: SourceLanguage) {
    const context = this.createContext(sourceFile, language, new Map());
    const endpoints: FunctionEndpoint[] = [];

    const visit = (node: ts.Node) => {
      const endpoint = this.functionEndpointFromNode(node, context);
      if (endpoint) {
        endpoints.push(endpoint);
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return endpoints;
  }

  analyze(
    sourceFile: ts.SourceFile,
    relativePath: string,
    language: SourceLanguage,
    functionEndpoints: Map<string, FunctionEndpoint>
  ): FileAnalysisResult {
    const context = this.createContext(sourceFile, language, functionEndpoints);
    const responseBindings = new Map<string, Binding>();
    const dataBindings = new Map<string, Binding>();
    const usages: FileAnalysisResult['usages'] = [];
    const localFunctionEndpoints: FunctionEndpoint[] = [];

    const visit = (node: ts.Node) => {
      const localEndpoint = this.functionEndpointFromNode(node, context);
      if (localEndpoint && !localFunctionEndpoints.some((item) => item.name === localEndpoint.name)) {
        localFunctionEndpoints.push(localEndpoint);
      }

      if (ts.isVariableDeclaration(node)) {
        this.handleVariableDeclaration(node, context, relativePath, responseBindings, dataBindings, usages);
      } else if (ts.isCallExpression(node)) {
        if (this.handleArrayCallback(node, dataBindings, visit)) {
          return;
        }
        const call = this.detectApiCall(node, context);
        if (call) {
          usages.push({
            ...this.locationFor(node, sourceFile, relativePath),
            usageType: ApiUsageType.ENDPOINT_CALL,
            endpoint: call.endpoint,
            httpMethod: call.httpMethod,
            dynamicAccess: call.dynamicEndpoint,
            confidence: call.confidence
          });
          this.recordRequestProperties(node, call, sourceFile, relativePath, usages);
        }
      } else if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && !isNestedAccess(node)) {
        this.recordPropertyUsage(node, sourceFile, relativePath, responseBindings, dataBindings, usages);
      } else if (ts.isBinaryExpression(node) && COMPARISON_OPERATORS.has(node.operatorToken.kind)) {
        this.recordEnumUsage(node, sourceFile, relativePath, dataBindings, responseBindings, usages);
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return { usages: dedupeUsages(usages), functionEndpoints: localFunctionEndpoints };
  }

  private createContext(
    sourceFile: ts.SourceFile,
    language: SourceLanguage,
    functionEndpoints: Map<string, FunctionEndpoint>
  ) {
    const imports = this.importAnalyzer.analyze(sourceFile);
    const clientNames = new Set([...DEFAULT_CLIENT_NAMES, ...imports.clientNames]);
    const axiosNames = imports.axiosNames.size > 0 ? imports.axiosNames : new Set(['axios']);
    return { sourceFile, language, functionEndpoints, clientNames, axiosNames };
  }

  private functionEndpointFromNode(
    node: ts.Node,
    context: ReturnType<ApiCallAnalyzer['createContext']>
  ): FunctionEndpoint | null {
    const name = functionName(node);
    const body = functionBody(node);
    if (!name || !body) {
      return null;
    }

    const responseBindings = new Map<string, Binding>();
    const dataBindings = new Map<string, Binding>();
    const fallbackCalls: EndpointDescriptor[] = [];
    let returned: FunctionEndpoint | null = null;

    const inspect = (child: ts.Node) => {
      if (ts.isVariableDeclaration(child)) {
        this.bindVariable(child, context, responseBindings, dataBindings);
      }

      if (ts.isCallExpression(child)) {
        const call = this.detectApiCall(child, context);
        if (call && fallbackCalls.length === 0) {
          fallbackCalls.push(call);
        }
      }

      if (ts.isReturnStatement(child) && child.expression) {
        const expression = unwrapAwait(child.expression);
        const directCall = ts.isCallExpression(expression) ? this.detectApiCall(expression, context) : null;
        if (directCall) {
          returned = { ...directCall, name, returnsData: false };
          return;
        }

        const binding = bindingForExpression(expression, responseBindings, dataBindings);
        if (binding) {
          returned = {
            endpoint: binding.endpoint,
            httpMethod: binding.httpMethod,
            dynamicEndpoint: binding.dynamicEndpoint,
            confidence: binding.confidence,
            clientName: binding.clientName,
            name,
            returnsData: binding.source === 'data'
          };
        }
      }

      if (!returned) {
        ts.forEachChild(child, inspect);
      }
    };

    inspect(body);
    if (returned) {
      return returned;
    }
    const fallback = fallbackCalls[0];
    if (fallback && /^(get|list|fetch|load|read)/i.test(name)) {
      return {
        endpoint: fallback.endpoint,
        httpMethod: fallback.httpMethod,
        dynamicEndpoint: fallback.dynamicEndpoint,
        confidence: fallback.confidence,
        clientName: fallback.clientName,
        name,
        returnsData: true
      };
    }
    return null;
  }

  private handleVariableDeclaration(
    node: ts.VariableDeclaration,
    context: ReturnType<ApiCallAnalyzer['createContext']>,
    relativePath: string,
    responseBindings: Map<string, Binding>,
    dataBindings: Map<string, Binding>,
    usages: FileAnalysisResult['usages']
  ) {
    this.bindVariable(node, context, responseBindings, dataBindings);
    if (ts.isObjectBindingPattern(node.name) && node.initializer) {
      this.recordDestructuring(node, context.sourceFile, relativePath, responseBindings, dataBindings, usages);
    }
  }

  private bindVariable(
    node: ts.VariableDeclaration,
    context: ReturnType<ApiCallAnalyzer['createContext']>,
    responseBindings: Map<string, Binding>,
    dataBindings: Map<string, Binding>
  ) {
    if (!node.initializer) {
      return;
    }

    if (ts.isIdentifier(node.name)) {
      const name = node.name.text;
      const expression = unwrapAwait(node.initializer);
      const apiCall = ts.isCallExpression(expression) ? this.detectApiCall(expression, context) : null;

      if (apiCall) {
        const functionEndpoint = ts.isCallExpression(expression) ? this.functionEndpointForCall(expression, context) : null;
        const source = functionEndpoint?.returnsData ? 'data' : apiCall.clientName === 'fetch' ? 'fetch-response' : 'axios-response';
        const target = source === 'data' ? dataBindings : responseBindings;
        target.set(name, { ...apiCall, source });
        return;
      }

      const jsonBinding = this.fetchJsonBinding(expression, responseBindings);
      if (jsonBinding) {
        dataBindings.set(name, { ...jsonBinding, source: 'data' });
        return;
      }

      const binding = bindingForExpression(expression, responseBindings, dataBindings);
      if (binding) {
        dataBindings.set(name, { ...binding, source: 'data' });
      }
      return;
    }

    if (ts.isObjectBindingPattern(node.name)) {
      const expression = unwrapAwait(node.initializer);
      const apiCall = ts.isCallExpression(expression) ? this.detectApiCall(expression, context) : null;
      const binding = apiCall ? { ...apiCall, source: 'data' as const } : bindingForExpression(expression, responseBindings, dataBindings);
      if (!binding) {
        return;
      }

      for (const element of node.name.elements) {
        const propertyName = bindingPropertyName(element);
        const localName = bindingLocalName(element.name);
        if (!localName || !propertyName) {
          continue;
        }
        if (propertyName === 'data' && apiCall) {
          dataBindings.set(localName, { ...binding, source: 'data' });
        }
      }
    }
  }

  private detectApiCall(
    node: ts.CallExpression,
    context: ReturnType<ApiCallAnalyzer['createContext']>
  ): EndpointDescriptor | null {
    const expression = node.expression;

    if (ts.isIdentifier(expression) && expression.text === 'fetch') {
      return fetchDescriptor(node);
    }

    if (ts.isIdentifier(expression) && context.axiosNames.has(expression.text)) {
      return axiosObjectDescriptor(node, expression.text);
    }

    if (ts.isIdentifier(expression)) {
      return this.functionEndpointForCall(node, context);
    }

    if (!ts.isPropertyAccessExpression(expression)) {
      return null;
    }

    const method = expression.name.text.toUpperCase();
    if (!HTTP_METHODS.has(method)) {
      return null;
    }

    const objectName = identifierName(expression.expression);
    if (!objectName) {
      return null;
    }

    const isAxios = context.axiosNames.has(objectName);
    const isKnownClient = context.clientNames.has(objectName);
    const isHeuristic = looksLikeClient(objectName);
    if (!isAxios && !isKnownClient && !isHeuristic) {
      return null;
    }

    const firstArg = node.arguments[0];
    const endpoint = firstArg ? normalizeEndpointExpression(firstArg) : { endpoint: null, dynamic: true };
    return {
      endpoint: endpoint.endpoint,
      httpMethod: method,
      dynamicEndpoint: endpoint.dynamic,
      confidence: isAxios || isKnownClient ? ImpactConfidence.HIGH : ImpactConfidence.LOW,
      clientName: objectName
    };
  }

  private functionEndpointForCall(
    node: ts.CallExpression,
    context: ReturnType<ApiCallAnalyzer['createContext']>
  ) {
    if (!ts.isIdentifier(node.expression)) {
      return null;
    }
    const endpoint = context.functionEndpoints.get(node.expression.text);
    return endpoint ?? null;
  }

  private fetchJsonBinding(expression: ts.Expression, responseBindings: Map<string, Binding>) {
    if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) {
      return null;
    }
    if (expression.expression.name.text !== 'json') {
      return null;
    }
    const responseName = identifierName(expression.expression.expression);
    const binding = responseName ? responseBindings.get(responseName) : null;
    return binding?.source === 'fetch-response' ? binding : null;
  }

  private recordPropertyUsage(
    node: ts.PropertyAccessExpression | ts.ElementAccessExpression,
    sourceFile: ts.SourceFile,
    relativePath: string,
    responseBindings: Map<string, Binding>,
    dataBindings: Map<string, Binding>,
    usages: FileAnalysisResult['usages']
  ) {
    const chain = extractAccessChain(node);
    if (!chain) {
      return;
    }

    const responseBinding = responseBindings.get(chain.root);
    const dataBinding = dataBindings.get(chain.root);
    const binding = dataBinding ?? responseBinding;
    if (!binding) {
      return;
    }

    const propertyPath = propertyPathForBinding(chain.properties, binding);
    if (!propertyPath && !chain.dynamic) {
      return;
    }

    usages.push({
      ...this.locationFor(node, sourceFile, relativePath),
      usageType: ApiUsageType.RESPONSE_PROPERTY,
      endpoint: binding.endpoint,
      httpMethod: binding.httpMethod,
      propertyPath: propertyPath ?? undefined,
      accessType: chain.dynamic ? PropertyAccessType.DYNAMIC : chain.accessType,
      dynamicAccess: chain.dynamic || binding.dynamicEndpoint,
      confidence: chain.dynamic ? ImpactConfidence.LOW : binding.confidence
    });
  }

  private recordEnumUsage(
    node: ts.BinaryExpression,
    sourceFile: ts.SourceFile,
    relativePath: string,
    dataBindings: Map<string, Binding>,
    responseBindings: Map<string, Binding>,
    usages: FileAnalysisResult['usages']
  ) {
    const leftString = literalText(node.left);
    const rightString = literalText(node.right);
    const access = leftString ? node.right : rightString ? node.left : null;
    if (!access) {
      return;
    }

    const chain = extractAccessChain(access);
    if (!chain) {
      return;
    }

    const binding = dataBindings.get(chain.root) ?? responseBindings.get(chain.root);
    if (!binding) {
      return;
    }

    const propertyPath = propertyPathForBinding(chain.properties, binding);
    if (!propertyPath) {
      return;
    }

    usages.push({
      ...this.locationFor(node, sourceFile, relativePath),
      usageType: ApiUsageType.ENUM_REFERENCE,
      endpoint: binding.endpoint,
      httpMethod: binding.httpMethod,
      propertyPath,
      accessType: chain.accessType,
      dynamicAccess: binding.dynamicEndpoint,
      confidence: binding.confidence
    });
  }

  private recordDestructuring(
    node: ts.VariableDeclaration,
    sourceFile: ts.SourceFile,
    relativePath: string,
    responseBindings: Map<string, Binding>,
    dataBindings: Map<string, Binding>,
    usages: FileAnalysisResult['usages']
  ) {
    if (!ts.isObjectBindingPattern(node.name) || !node.initializer) {
      return;
    }

    const binding = bindingForExpression(unwrapAwait(node.initializer), responseBindings, dataBindings);
    if (!binding) {
      return;
    }

    for (const element of node.name.elements) {
      const propertyName = bindingPropertyName(element);
      if (!propertyName || propertyName === 'data') {
        continue;
      }
      usages.push({
        ...this.locationFor(element, sourceFile, relativePath),
        usageType: ApiUsageType.RESPONSE_PROPERTY,
        endpoint: binding.endpoint,
        httpMethod: binding.httpMethod,
        propertyPath: propertyName,
        accessType: PropertyAccessType.DESTRUCTURED,
        dynamicAccess: binding.dynamicEndpoint,
        confidence: binding.confidence
      });
    }
  }

  private recordRequestProperties(
    node: ts.CallExpression,
    call: EndpointDescriptor,
    sourceFile: ts.SourceFile,
    relativePath: string,
    usages: FileAnalysisResult['usages']
  ) {
    const requestBody = requestBodyExpression(node, call.httpMethod);
    if (!requestBody) {
      return;
    }

    for (const property of objectPropertyNames(requestBody)) {
      usages.push({
        ...this.locationFor(requestBody, sourceFile, relativePath),
        usageType: ApiUsageType.REQUEST_PROPERTY,
        endpoint: call.endpoint,
        httpMethod: call.httpMethod,
        propertyPath: property,
        accessType: PropertyAccessType.DIRECT,
        dynamicAccess: call.dynamicEndpoint,
        confidence: call.confidence
      });
    }
  }

  private handleArrayCallback(
    node: ts.CallExpression,
    dataBindings: Map<string, Binding>,
    visit: (node: ts.Node) => void
  ) {
    if (!ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== 'map') {
      return false;
    }

    const root = identifierName(node.expression.expression);
    const binding = root ? dataBindings.get(root) : null;
    const callback = node.arguments[0];
    if (!binding || !callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
      return false;
    }

    const firstParam = callback.parameters[0]?.name;
    if (firstParam && ts.isIdentifier(firstParam)) {
      dataBindings.set(firstParam.text, binding);
      visit(callback.body);
      dataBindings.delete(firstParam.text);
      return true;
    }

    return false;
  }

  private locationFor(node: ts.Node, sourceFile: ts.SourceFile, relativePath: string): SourceLocation {
    const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    return {
      filePath: relativePath,
      lineNumber: position.line + 1,
      columnNumber: position.character + 1,
      symbol: nearestSymbol(node),
      snippet: sourceFile.text.split(/\r?\n/)[position.line]?.trim()
    };
  }
}

function fetchDescriptor(node: ts.CallExpression): EndpointDescriptor {
  const endpointArg = node.arguments[0];
  const endpoint = endpointArg ? normalizeEndpointExpression(endpointArg) : { endpoint: null, dynamic: true };
  const method = methodFromFetchOptions(node.arguments[1]) ?? 'GET';
  return {
    endpoint: endpoint.endpoint,
    httpMethod: method,
    dynamicEndpoint: endpoint.dynamic,
    confidence: endpoint.dynamic ? ImpactConfidence.LOW : ImpactConfidence.HIGH,
    clientName: 'fetch'
  };
}

function axiosObjectDescriptor(node: ts.CallExpression, clientName: string): EndpointDescriptor | null {
  const options = node.arguments[0];
  if (!options || !ts.isObjectLiteralExpression(options)) {
    return null;
  }

  const method = stringProperty(options, 'method')?.toUpperCase() ?? 'GET';
  const url = expressionProperty(options, 'url') ?? expressionProperty(options, 'baseURL');
  if (!HTTP_METHODS.has(method) || !url) {
    return null;
  }

  const endpoint = normalizeEndpointExpression(url);
  return {
    endpoint: endpoint.endpoint,
    httpMethod: method,
    dynamicEndpoint: endpoint.dynamic,
    confidence: endpoint.dynamic ? ImpactConfidence.LOW : ImpactConfidence.HIGH,
    clientName
  };
}

function methodFromFetchOptions(node: ts.Expression | undefined) {
  if (!node || !ts.isObjectLiteralExpression(node)) {
    return null;
  }
  const method = stringProperty(node, 'method')?.toUpperCase();
  return method && HTTP_METHODS.has(method) ? method : null;
}

function requestBodyExpression(node: ts.CallExpression, method: string | null) {
  if (!method || method === 'GET' || method === 'HEAD') {
    return null;
  }

  if (ts.isPropertyAccessExpression(node.expression)) {
    return node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1]) ? node.arguments[1] : null;
  }

  const fetchOptions = node.arguments[1];
  if (ts.isIdentifier(node.expression) && node.expression.text === 'fetch' && fetchOptions && ts.isObjectLiteralExpression(fetchOptions)) {
    const body = expressionProperty(fetchOptions, 'body');
    if (body && ts.isCallExpression(body) && ts.isPropertyAccessExpression(body.expression) && body.arguments[0]) {
      return ts.isObjectLiteralExpression(body.arguments[0]) ? body.arguments[0] : null;
    }
    return body && ts.isObjectLiteralExpression(body) ? body : null;
  }

  return null;
}

function objectPropertyNames(node: ts.ObjectLiteralExpression) {
  return node.properties
    .map((property) => {
      if (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) {
        return propertyNameText(property.name);
      }
      return null;
    })
    .filter((name): name is string => Boolean(name));
}

function propertyNameText(name: ts.PropertyName) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return null;
}

function stringProperty(node: ts.ObjectLiteralExpression, propertyName: string) {
  const expression = expressionProperty(node, propertyName);
  return expression ? literalText(expression) : null;
}

function expressionProperty(node: ts.ObjectLiteralExpression, propertyName: string) {
  const property = node.properties.find((item) => {
    if (!ts.isPropertyAssignment(item)) {
      return false;
    }
    return propertyNameText(item.name) === propertyName;
  });

  return property && ts.isPropertyAssignment(property) ? property.initializer : null;
}

function unwrapAwait(node: ts.Expression): ts.Expression {
  if (ts.isAwaitExpression(node)) {
    return unwrapAwait(node.expression);
  }
  if (ts.isParenthesizedExpression(node)) {
    return unwrapAwait(node.expression);
  }
  return node;
}

function identifierName(node: ts.Expression) {
  if (ts.isIdentifier(node)) {
    return node.text;
  }
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  return null;
}

function bindingForExpression(
  node: ts.Expression,
  responseBindings: Map<string, Binding>,
  dataBindings: Map<string, Binding>
): Binding | null {
  if (ts.isIdentifier(node)) {
    return dataBindings.get(node.text) ?? responseBindings.get(node.text) ?? null;
  }

  const chain = extractAccessChain(node);
  if (!chain) {
    return null;
  }

  const responseBinding = responseBindings.get(chain.root);
  if (responseBinding && chain.properties[0] === 'data') {
    return { ...responseBinding, source: 'data' };
  }

  return dataBindings.get(chain.root) ?? null;
}

function propertyPathForBinding(properties: string[], binding: Binding) {
  if (binding.source === 'axios-response' && properties[0] === 'data') {
    return properties.slice(1).join('.') || null;
  }
  if (binding.source === 'fetch-response') {
    return null;
  }
  return properties.join('.') || null;
}

function literalText(node: ts.Expression) {
  return ts.isStringLiteralLike(node) ? node.text : null;
}

function functionName(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name) {
    return node.name.text;
  }
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
    return (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
      ? node.name.text
      : null;
  }
  return null;
}

function functionBody(node: ts.Node) {
  if (ts.isFunctionDeclaration(node)) {
    return node.body ?? null;
  }
  if (ts.isVariableDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
    return node.initializer.body;
  }
  return null;
}

function bindingPropertyName(element: ts.BindingElement) {
  if (element.propertyName) {
    return propertyNameText(element.propertyName);
  }
  return bindingLocalName(element.name);
}

function bindingLocalName(name: ts.BindingName): string | null {
  return ts.isIdentifier(name) ? name.text : null;
}

function nearestSymbol(node: ts.Node): string | undefined {
  let current: ts.Node | undefined = node;
  while (current) {
    if (ts.isFunctionDeclaration(current) && current.name) {
      return current.name.text;
    }
    if (ts.isMethodDeclaration(current) && current.name) {
      const name = propertyNameText(current.name);
      if (name) {
        return name;
      }
    }
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) {
      return current.name.text;
    }
    current = current.parent;
  }
  return undefined;
}

function dedupeUsages(usages: FileAnalysisResult['usages']) {
  const seen = new Set<string>();
  return usages.filter((usage) => {
    const key = [
      usage.filePath,
      usage.lineNumber,
      usage.columnNumber,
      usage.usageType,
      usage.endpoint,
      usage.httpMethod,
      usage.propertyPath
    ].join('|');
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
