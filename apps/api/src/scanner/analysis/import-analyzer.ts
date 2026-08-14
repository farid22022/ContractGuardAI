import ts from 'typescript';

export type ImportAnalysisResult = {
  axiosNames: Set<string>;
  clientNames: Set<string>;
};

const API_CLIENT_HINTS = ['api', 'client', 'http', 'request', 'service'];

export class ImportAnalyzer {
  analyze(sourceFile: ts.SourceFile): ImportAnalysisResult {
    const axiosNames = new Set<string>();
    const clientNames = new Set<string>();

    sourceFile.forEachChild((node) => {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) {
        return;
      }

      const source = node.moduleSpecifier.text.toLowerCase();
      const clause = node.importClause;
      if (!clause) {
        return;
      }

      if (source === 'axios' && clause.name) {
        axiosNames.add(clause.name.text);
      }

      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) {
          const importedName = element.name.text;
          if (source === 'axios') {
            axiosNames.add(importedName);
          }
          if (looksLikeClient(importedName) || looksLikeClient(source)) {
            clientNames.add(importedName);
          }
        }
      }

      if (clause.name && (looksLikeClient(clause.name.text) || looksLikeClient(source))) {
        clientNames.add(clause.name.text);
      }
    });

    return { axiosNames, clientNames };
  }
}

export function looksLikeClient(name: string) {
  const normalized = name.toLowerCase();
  return API_CLIENT_HINTS.some((hint) => normalized.includes(hint));
}
