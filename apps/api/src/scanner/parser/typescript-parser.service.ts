import { Injectable } from '@nestjs/common';
import ts from 'typescript';
import { SourceLanguage } from '@prisma/client';

@Injectable()
export class TypescriptParserService {
  parse(sourceText: string, fileName: string, language: SourceLanguage) {
    return ts.createSourceFile(
      fileName,
      sourceText,
      ts.ScriptTarget.Latest,
      true,
      scriptKindFor(language)
    );
  }
}

function scriptKindFor(language: SourceLanguage) {
  if (language === 'TSX') {
    return ts.ScriptKind.TSX;
  }
  if (language === 'JSX') {
    return ts.ScriptKind.JSX;
  }
  if (language === 'TYPESCRIPT') {
    return ts.ScriptKind.TS;
  }
  return ts.ScriptKind.JS;
}
