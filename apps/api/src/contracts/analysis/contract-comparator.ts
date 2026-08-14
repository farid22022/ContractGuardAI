import {
  ChangeSeverity,
  ContractChangeCategory,
  ContractChangeType
} from '@prisma/client';
import { createHash } from 'crypto';
import { isRecord, stableNormalize } from '../openapi/openapi-parser.service';

export type ContractChangeResult = {
  fingerprint: string;
  changeType: ContractChangeType;
  category: ContractChangeCategory;
  severity: ChangeSeverity;
  breaking: boolean;
  path: string | null;
  method: string | null;
  location: Record<string, unknown>;
  oldValue: unknown | null;
  newValue: unknown | null;
  summary: string;
  description: string;
};

export type ContractComparisonResult = {
  totalChanges: number;
  breakingChanges: number;
  nonBreakingChanges: number;
  changes: ContractChangeResult[];
};

type CompareContext = {
  oldDoc: Record<string, unknown>;
  newDoc: Record<string, unknown>;
  path?: string;
  method?: string;
  schemaName?: string;
  responseStatus?: string;
  contentType?: string;
};

type SchemaScope = 'request' | 'response' | 'schema';

type SchemaCompareOptions = CompareContext & {
  oldSchema: unknown;
  newSchema: unknown;
  scope: SchemaScope;
  propertyPath?: string;
};

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);

export class ContractComparator {
  compare(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>
  ): ContractComparisonResult {
    const changes: ContractChangeResult[] = [];
    this.compareServers(oldDoc, newDoc, changes);
    this.compareSecurity(oldDoc.security, newDoc.security, { oldDoc, newDoc }, changes);
    this.comparePaths(oldDoc, newDoc, changes);
    this.compareComponentSchemas(oldDoc, newDoc, changes);

    const sorted = changes
      .map((change) => ({ ...change, fingerprint: fingerprintChange(change) }))
      .sort(changeSort);

    const breakingChanges = sorted.filter((change) => change.breaking).length;
    return {
      totalChanges: sorted.length,
      breakingChanges,
      nonBreakingChanges: sorted.length - breakingChanges,
      changes: sorted
    };
  }

  private compareServers(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldUrls = getServerUrls(oldDoc.servers);
    const newUrls = getServerUrls(newDoc.servers);
    if (!sameStringSet(oldUrls, newUrls)) {
      changes.push(
        makeChange({
          changeType: ContractChangeType.SERVER_CHANGED,
          category: ContractChangeCategory.SERVER,
          severity: ChangeSeverity.HIGH,
          breaking: true,
          location: { servers: true },
          oldValue: oldUrls,
          newValue: newUrls,
          summary: 'Server URLs changed.',
          description:
            'The contract server URL set changed. This may be operationally breaking for consumers configured against the previous API base URL.'
        })
      );
    }
  }

  private comparePaths(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldPaths = getPathItems(oldDoc);
    const newPaths = getPathItems(newDoc);
    const allPaths = unionKeys(oldPaths, newPaths);

    for (const path of allPaths) {
      const oldPathItem = oldPaths[path];
      const newPathItem = newPaths[path];

      if (!oldPathItem && newPathItem) {
        for (const method of getOperations(newPathItem)) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.ENDPOINT_ADDED,
              category: ContractChangeCategory.ENDPOINT,
              severity: ChangeSeverity.INFO,
              breaking: false,
              path,
              method: method.toUpperCase(),
              location: { path, method: method.toUpperCase() },
              oldValue: null,
              newValue: summarizeOperation(newPathItem[method]),
              summary: `${method.toUpperCase()} ${path} was added.`,
              description:
                'A new endpoint was added. Existing consumers can continue calling the previous contract.'
            })
          );
        }
        continue;
      }

      if (oldPathItem && !newPathItem) {
        for (const method of getOperations(oldPathItem)) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.ENDPOINT_REMOVED,
              category: ContractChangeCategory.ENDPOINT,
              severity: ChangeSeverity.CRITICAL,
              breaking: true,
              path,
              method: method.toUpperCase(),
              location: { path, method: method.toUpperCase() },
              oldValue: summarizeOperation(oldPathItem[method]),
              newValue: null,
              summary: `${method.toUpperCase()} ${path} was removed.`,
              description:
                'The endpoint no longer exists in the new contract. Existing consumers may still call it and fail.'
            })
          );
        }
        continue;
      }

      if (!oldPathItem || !newPathItem) {
        continue;
      }

      const allMethods = unionValues(getOperations(oldPathItem), getOperations(newPathItem));
      for (const method of allMethods) {
        const upperMethod = method.toUpperCase();
        const oldOperation = getRecord(oldPathItem[method]);
        const newOperation = getRecord(newPathItem[method]);

        if (!oldOperation && newOperation) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.METHOD_ADDED,
              category: ContractChangeCategory.ENDPOINT,
              severity: ChangeSeverity.INFO,
              breaking: false,
              path,
              method: upperMethod,
              location: { path, method: upperMethod },
              oldValue: null,
              newValue: summarizeOperation(newOperation),
              summary: `${upperMethod} ${path} was added.`,
              description:
                'A new HTTP method was added to an existing path. Existing consumers can continue using previous methods.'
            })
          );
          continue;
        }

        if (oldOperation && !newOperation) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.METHOD_REMOVED,
              category: ContractChangeCategory.ENDPOINT,
              severity: ChangeSeverity.CRITICAL,
              breaking: true,
              path,
              method: upperMethod,
              location: { path, method: upperMethod },
              oldValue: summarizeOperation(oldOperation),
              newValue: null,
              summary: `${upperMethod} ${path} was removed.`,
              description:
                'A previously available HTTP method was removed from the path. Consumers using that method may fail.'
            })
          );
          continue;
        }

        if (oldOperation && newOperation) {
          this.compareOperation(oldDoc, newDoc, path, upperMethod, oldPathItem, newPathItem, oldOperation, newOperation, changes);
        }
      }
    }
  }

  private compareOperation(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    path: string,
    method: string,
    oldPathItem: Record<string, unknown>,
    newPathItem: Record<string, unknown>,
    oldOperation: Record<string, unknown>,
    newOperation: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    if (
      typeof oldOperation.operationId === 'string'
      && typeof newOperation.operationId === 'string'
      && oldOperation.operationId !== newOperation.operationId
    ) {
      changes.push(
        makeChange({
          changeType: ContractChangeType.OPERATION_ID_CHANGED,
          category: ContractChangeCategory.ENDPOINT,
          severity: ChangeSeverity.LOW,
          breaking: false,
          path,
          method,
          location: { path, method, field: 'operationId' },
          oldValue: oldOperation.operationId,
          newValue: newOperation.operationId,
          summary: `${method} ${path} operationId changed.`,
          description:
            'The operationId changed. Generated clients may notice this, but runtime API compatibility is not necessarily broken.'
        })
      );
    }

    if (JSON.stringify(oldOperation.tags ?? []) !== JSON.stringify(newOperation.tags ?? [])) {
      changes.push(
        makeChange({
          changeType: ContractChangeType.TAGS_CHANGED,
          category: ContractChangeCategory.ENDPOINT,
          severity: ChangeSeverity.INFO,
          breaking: false,
          path,
          method,
          location: { path, method, field: 'tags' },
          oldValue: oldOperation.tags ?? [],
          newValue: newOperation.tags ?? [],
          summary: `${method} ${path} tags changed.`,
          description: 'Only operation tags changed. This is recorded as non-breaking metadata.'
        })
      );
    }

    this.compareSecurity(
      oldOperation.security ?? oldDoc.security,
      newOperation.security ?? newDoc.security,
      { oldDoc, newDoc, path, method },
      changes
    );
    this.compareParameters(oldDoc, newDoc, path, method, oldPathItem, newPathItem, oldOperation, newOperation, changes);
    this.compareRequestBodies(oldDoc, newDoc, path, method, oldOperation, newOperation, changes);
    this.compareResponses(oldDoc, newDoc, path, method, oldOperation, newOperation, changes);
  }

  private compareSecurity(
    oldSecurity: unknown,
    newSecurity: unknown,
    context: CompareContext,
    changes: ContractChangeResult[]
  ) {
    const oldRequired = hasSecurityRequirement(oldSecurity);
    const newRequired = hasSecurityRequirement(newSecurity);

    if (!oldRequired && newRequired) {
      changes.push(
        makeChange({
          changeType: ContractChangeType.SECURITY_REQUIREMENT_ADDED,
          category: ContractChangeCategory.SECURITY,
          severity: ChangeSeverity.CRITICAL,
          breaking: true,
          path: context.path,
          method: context.method,
          location: buildLocation(context, { security: true }),
          oldValue: oldSecurity ?? [],
          newValue: newSecurity ?? [],
          summary: context.path
            ? `${context.method} ${context.path} now requires authentication.`
            : 'Global security requirement was added.',
          description:
            'Authentication requirements were introduced where the old contract allowed unauthenticated access. Existing consumers may fail until credentials are supplied.'
        })
      );
    }

    if (oldRequired && !newRequired) {
      changes.push(
        makeChange({
          changeType: ContractChangeType.SECURITY_REQUIREMENT_REMOVED,
          category: ContractChangeCategory.SECURITY,
          severity: ChangeSeverity.LOW,
          breaking: false,
          path: context.path,
          method: context.method,
          location: buildLocation(context, { security: true }),
          oldValue: oldSecurity ?? [],
          newValue: newSecurity ?? [],
          summary: context.path
            ? `${context.method} ${context.path} authentication requirement was removed.`
            : 'Global security requirement was removed.',
          description:
            'An authentication requirement was removed. This is generally compatible for existing consumers.'
        })
      );
    }
  }

  private compareParameters(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    path: string,
    method: string,
    oldPathItem: Record<string, unknown>,
    newPathItem: Record<string, unknown>,
    oldOperation: Record<string, unknown>,
    newOperation: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldParameters = parameterMap(oldDoc, oldPathItem, oldOperation);
    const newParameters = parameterMap(newDoc, newPathItem, newOperation);
    const keys = unionKeys(oldParameters, newParameters);

    for (const key of keys) {
      const oldParameter = oldParameters[key];
      const newParameter = newParameters[key];
      const locationBase = {
        path,
        method,
        parameter: key,
        in: oldParameter?.in ?? newParameter?.in,
        name: oldParameter?.name ?? newParameter?.name
      };

      if (!oldParameter && newParameter) {
        const required = Boolean(newParameter.required);
        changes.push(
          makeChange({
            changeType: required
              ? ContractChangeType.REQUIRED_PARAMETER_ADDED
              : ContractChangeType.PARAMETER_ADDED,
            category: ContractChangeCategory.PARAMETER,
            severity: required ? ChangeSeverity.HIGH : ChangeSeverity.INFO,
            breaking: required,
            path,
            method,
            location: locationBase,
            oldValue: null,
            newValue: summarizeParameter(newParameter),
            summary: `${method} ${path} ${required ? 'required ' : ''}${newParameter.in} parameter "${newParameter.name}" was added.`,
            description: required
              ? 'A required request parameter was added. Existing consumers may not send it, so requests can fail validation.'
              : 'An optional request parameter was added. Existing requests remain compatible.'
          })
        );
        continue;
      }

      if (oldParameter && !newParameter) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.PARAMETER_REMOVED,
            category: ContractChangeCategory.PARAMETER,
            severity: ChangeSeverity.LOW,
            breaking: false,
            path,
            method,
            location: locationBase,
            oldValue: summarizeParameter(oldParameter),
            newValue: null,
            summary: `${method} ${path} ${oldParameter.in} parameter "${oldParameter.name}" was removed.`,
            description:
              'A request parameter was removed. This is usually compatible, though servers that reject unknown parameters may need a consumer check.'
          })
        );
        continue;
      }

      if (!oldParameter || !newParameter) {
        continue;
      }

      const oldSchema = resolveSchema(oldDoc, oldParameter.schema);
      const newSchema = resolveSchema(newDoc, newParameter.schema);
      const oldType = schemaType(oldSchema);
      const newType = schemaType(newSchema);

      if (oldType !== newType) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.PARAMETER_TYPE_CHANGED,
            category: ContractChangeCategory.PARAMETER,
            severity: ChangeSeverity.HIGH,
            breaking: true,
            path,
            method,
            location: locationBase,
            oldValue: summarizeSchema(oldSchema),
            newValue: summarizeSchema(newSchema),
            summary: `${method} ${path} parameter "${newParameter.name}" type changed from ${oldType} to ${newType}.`,
            description:
              'A request parameter type changed. Existing consumers may send values in the previous shape and fail validation.'
          })
        );
      }

      this.compareEnumValues(oldSchema, newSchema, {
        addedType: ContractChangeType.PARAMETER_ENUM_VALUE_ADDED,
        removedType: ContractChangeType.PARAMETER_ENUM_VALUE_REMOVED,
        category: ContractChangeCategory.ENUM,
        path,
        method,
        location: locationBase,
        summaryPrefix: `${method} ${path} parameter "${newParameter.name}"`
      }, changes);

      this.compareNullable(oldSchema, newSchema, {
        changeType: ContractChangeType.PARAMETER_NULLABILITY_CHANGED,
        category: ContractChangeCategory.PARAMETER,
        path,
        method,
        location: locationBase,
        summaryPrefix: `${method} ${path} parameter "${newParameter.name}"`
      }, changes);
    }
  }

  private compareRequestBodies(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    path: string,
    method: string,
    oldOperation: Record<string, unknown>,
    newOperation: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldContent = contentMap(resolveRequestBody(oldDoc, oldOperation.requestBody));
    const newContent = contentMap(resolveRequestBody(newDoc, newOperation.requestBody));
    const contentTypes = unionKeys(oldContent, newContent);

    for (const contentType of contentTypes) {
      const oldSchema = oldContent[contentType];
      const newSchema = newContent[contentType];

      if (oldSchema && !newSchema) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.REQUEST_CONTENT_TYPE_CHANGED,
            category: ContractChangeCategory.REQUEST_BODY,
            severity: ChangeSeverity.HIGH,
            breaking: true,
            path,
            method,
            location: { path, method, contentType, requestBody: true },
            oldValue: { contentType },
            newValue: null,
            summary: `${method} ${path} no longer accepts ${contentType} request bodies.`,
            description:
              'A request content type was removed. Consumers sending that media type may fail.'
          })
        );
        continue;
      }

      if (!oldSchema && newSchema) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.REQUEST_CONTENT_TYPE_CHANGED,
            category: ContractChangeCategory.REQUEST_BODY,
            severity: ChangeSeverity.INFO,
            breaking: false,
            path,
            method,
            location: { path, method, contentType, requestBody: true },
            oldValue: null,
            newValue: { contentType },
            summary: `${method} ${path} now accepts ${contentType} request bodies.`,
            description: 'A request content type was added. Existing consumers remain compatible.'
          })
        );
        continue;
      }

      if (oldSchema && newSchema) {
        this.compareSchemas({
          oldDoc,
          newDoc,
          oldSchema,
          newSchema,
          scope: 'request',
          path,
          method,
          contentType
        }, changes);
      }
    }
  }

  private compareResponses(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    path: string,
    method: string,
    oldOperation: Record<string, unknown>,
    newOperation: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldResponses = getRecords(oldOperation.responses);
    const newResponses = getRecords(newOperation.responses);
    const statuses = unionKeys(oldResponses, newResponses);

    for (const responseStatus of statuses) {
      const oldResponse = oldResponses[responseStatus];
      const newResponse = newResponses[responseStatus];

      if (oldResponse && !newResponse) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.RESPONSE_REMOVED,
            category: ContractChangeCategory.RESPONSE,
            severity: ChangeSeverity.MEDIUM,
            breaking: true,
            path,
            method,
            location: { path, method, responseStatus },
            oldValue: { responseStatus },
            newValue: null,
            summary: `${method} ${path} response ${responseStatus} was removed.`,
            description:
              'A documented response status code was removed. Consumers or generated clients may depend on it.'
          })
        );
        continue;
      }

      if (!oldResponse && newResponse) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.RESPONSE_ADDED,
            category: ContractChangeCategory.RESPONSE,
            severity: ChangeSeverity.INFO,
            breaking: false,
            path,
            method,
            location: { path, method, responseStatus },
            oldValue: null,
            newValue: { responseStatus },
            summary: `${method} ${path} response ${responseStatus} was added.`,
            description: 'A new response status was documented. Existing consumers remain compatible.'
          })
        );
        continue;
      }

      if (!oldResponse || !newResponse) {
        continue;
      }

      const oldContent = contentMap(oldResponse);
      const newContent = contentMap(newResponse);
      const contentTypes = unionKeys(oldContent, newContent);

      for (const contentType of contentTypes) {
        const oldSchema = oldContent[contentType];
        const newSchema = newContent[contentType];

        if (oldSchema && !newSchema) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.RESPONSE_CONTENT_TYPE_CHANGED,
              category: ContractChangeCategory.RESPONSE,
              severity: ChangeSeverity.HIGH,
              breaking: true,
              path,
              method,
              location: { path, method, responseStatus, contentType },
              oldValue: { contentType },
              newValue: null,
              summary: `${method} ${path} response ${responseStatus} no longer returns ${contentType}.`,
              description:
                'A response content type was removed. Consumers expecting that media type may fail.'
            })
          );
          continue;
        }

        if (!oldSchema && newSchema) {
          changes.push(
            makeChange({
              changeType: ContractChangeType.RESPONSE_CONTENT_TYPE_CHANGED,
              category: ContractChangeCategory.RESPONSE,
              severity: ChangeSeverity.INFO,
              breaking: false,
              path,
              method,
              location: { path, method, responseStatus, contentType },
              oldValue: null,
              newValue: { contentType },
              summary: `${method} ${path} response ${responseStatus} now returns ${contentType}.`,
              description: 'A response content type was added. Existing consumers remain compatible.'
            })
          );
          continue;
        }

        if (oldSchema && newSchema) {
          this.compareSchemas({
            oldDoc,
            newDoc,
            oldSchema,
            newSchema,
            scope: 'response',
            path,
            method,
            responseStatus,
            contentType
          }, changes);
        }
      }
    }
  }

  private compareComponentSchemas(
    oldDoc: Record<string, unknown>,
    newDoc: Record<string, unknown>,
    changes: ContractChangeResult[]
  ) {
    const oldSchemas = componentSchemas(oldDoc);
    const newSchemas = componentSchemas(newDoc);
    const names = unionKeys(oldSchemas, newSchemas);

    for (const schemaName of names) {
      const oldSchema = oldSchemas[schemaName];
      const newSchema = newSchemas[schemaName];

      if (oldSchema && !newSchema) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.SCHEMA_PROPERTY_REMOVED,
            category: ContractChangeCategory.SCHEMA,
            severity: ChangeSeverity.MEDIUM,
            breaking: true,
            location: { schema: schemaName },
            oldValue: summarizeSchema(oldSchema),
            newValue: null,
            summary: `Schema "${schemaName}" was removed.`,
            description:
              'A component schema was removed. Endpoints or generated clients referencing this schema may be affected.'
          })
        );
        continue;
      }

      if (!oldSchema && newSchema) {
        changes.push(
          makeChange({
            changeType: ContractChangeType.SCHEMA_PROPERTY_ADDED,
            category: ContractChangeCategory.SCHEMA,
            severity: ChangeSeverity.INFO,
            breaking: false,
            location: { schema: schemaName },
            oldValue: null,
            newValue: summarizeSchema(newSchema),
            summary: `Schema "${schemaName}" was added.`,
            description: 'A component schema was added. Existing consumers remain compatible.'
          })
        );
        continue;
      }

      if (oldSchema && newSchema) {
        this.compareSchemas({
          oldDoc,
          newDoc,
          oldSchema,
          newSchema,
          scope: 'schema',
          schemaName
        }, changes);
      }
    }
  }

  private compareSchemas(options: SchemaCompareOptions, changes: ContractChangeResult[]) {
    const oldSchema = resolveSchema(options.oldDoc, options.oldSchema);
    const newSchema = resolveSchema(options.newDoc, options.newSchema);
    const location = buildLocation(options, {
      property: options.propertyPath,
      responseStatus: options.responseStatus,
      contentType: options.contentType
    });
    const oldType = schemaType(oldSchema);
    const newType = schemaType(newSchema);

    if (oldType !== newType && options.propertyPath) {
      const isResponse = options.scope === 'response';
      changes.push(
        makeChange({
          changeType: typeChangeType(options.scope),
          category: categoryForScope(options.scope),
          severity: isResponse ? ChangeSeverity.CRITICAL : ChangeSeverity.HIGH,
          breaking: true,
          path: options.path,
          method: options.method,
          location,
          oldValue: summarizeSchema(oldSchema),
          newValue: summarizeSchema(newSchema),
          summary: `${locationLabel(options)} property "${options.propertyPath}" type changed from ${oldType} to ${newType}.`,
          description: isResponse
            ? 'A response property type changed. Consumers reading the previous shape may fail validation or runtime handling.'
            : 'A request or schema property type changed. Existing consumers may send or expect the previous shape.'
        })
      );
    }

    this.compareEnumValues(oldSchema, newSchema, {
      addedType: enumAddedType(options.scope),
      removedType: enumRemovedType(options.scope),
      category: ContractChangeCategory.ENUM,
      path: options.path,
      method: options.method,
      location,
      summaryPrefix: `${locationLabel(options)}${options.propertyPath ? ` property "${options.propertyPath}"` : ''}`
    }, changes);

    this.compareNullable(oldSchema, newSchema, {
      changeType: nullableChangeType(options.scope),
      category: categoryForScope(options.scope),
      path: options.path,
      method: options.method,
      location,
      summaryPrefix: `${locationLabel(options)}${options.propertyPath ? ` property "${options.propertyPath}"` : ''}`
    }, changes);

    const oldProperties = schemaProperties(oldSchema);
    const newProperties = schemaProperties(newSchema);
    const oldRequired = schemaRequired(oldSchema);
    const newRequired = schemaRequired(newSchema);
    const propertyNames = unionKeys(oldProperties, newProperties);

    for (const propertyName of propertyNames) {
      const childPath = options.propertyPath ? `${options.propertyPath}.${propertyName}` : propertyName;
      const oldProperty = oldProperties[propertyName];
      const newProperty = newProperties[propertyName];
      const childLocation = buildLocation(options, {
        property: childPath,
        responseStatus: options.responseStatus,
        contentType: options.contentType
      });

      if (oldProperty && !newProperty) {
        const isResponse = options.scope === 'response';
        const isRequest = options.scope === 'request';
        changes.push(
          makeChange({
            changeType: propertyRemovedType(options.scope),
            category: categoryForScope(options.scope),
            severity: isResponse ? ChangeSeverity.CRITICAL : isRequest ? ChangeSeverity.LOW : ChangeSeverity.MEDIUM,
            breaking: isResponse || options.scope === 'schema',
            path: options.path,
            method: options.method,
            location: childLocation,
            oldValue: summarizeSchema(oldProperty),
            newValue: null,
            summary: `${locationLabel(options)} property "${childPath}" was removed.`,
            description: isResponse
              ? 'The previous contract returned this response property. Consumers that read it may receive undefined or fail validation.'
              : 'A request or schema property was removed. This is usually compatible for request bodies but is recorded for review.'
          })
        );
        continue;
      }

      if (!oldProperty && newProperty) {
        const required = newRequired.has(propertyName);
        const isRequest = options.scope === 'request';
        const isBreaking = isRequest && required;
        changes.push(
          makeChange({
            changeType: propertyAddedType(options.scope, required),
            category: categoryForScope(options.scope),
            severity: isBreaking ? ChangeSeverity.HIGH : ChangeSeverity.INFO,
            breaking: isBreaking,
            path: options.path,
            method: options.method,
            location: childLocation,
            oldValue: null,
            newValue: summarizeSchema(newProperty),
            summary: `${locationLabel(options)} ${required ? 'required ' : ''}property "${childPath}" was added.`,
            description: isBreaking
              ? 'A required request property was added. Existing consumers may not send it, so requests can fail validation.'
              : 'A property was added in a compatible direction for existing consumers.'
          })
        );
        continue;
      }

      if (oldProperty && newProperty) {
        this.compareSchemas({
          ...options,
          oldSchema: oldProperty,
          newSchema: newProperty,
          propertyPath: childPath
        }, changes);
      }
    }

    this.compareRequiredChanges(options, oldProperties, newProperties, oldRequired, newRequired, changes);
  }

  private compareRequiredChanges(
    options: SchemaCompareOptions,
    oldProperties: Record<string, unknown>,
    newProperties: Record<string, unknown>,
    oldRequired: Set<string>,
    newRequired: Set<string>,
    changes: ContractChangeResult[]
  ) {
    const added = [...newRequired].filter(
      (property) => !oldRequired.has(property) && Boolean(oldProperties[property]) && Boolean(newProperties[property])
    );
    const removed = [...oldRequired].filter(
      (property) => !newRequired.has(property) && Boolean(oldProperties[property]) && Boolean(newProperties[property])
    );

    for (const property of added) {
      const propertyPath = options.propertyPath ? `${options.propertyPath}.${property}` : property;
      const location = buildLocation(options, {
        property: propertyPath,
        responseStatus: options.responseStatus,
        contentType: options.contentType,
        required: true
      });

      if (options.scope === 'response') {
        changes.push(
          makeChange({
            changeType: ContractChangeType.RESPONSE_PROPERTY_REQUIRED_CHANGED,
            category: ContractChangeCategory.RESPONSE,
            severity: ChangeSeverity.LOW,
            breaking: false,
            path: options.path,
            method: options.method,
            location,
            oldValue: { required: false },
            newValue: { required: true },
            summary: `${locationLabel(options)} response property "${propertyPath}" became required.`,
            description:
              'A response property became required. This is generally non-breaking for consumers because the server promises to return more consistently.'
          })
        );
      } else if (options.scope === 'request') {
        changes.push(
          makeChange({
            changeType: ContractChangeType.REQUIRED_REQUEST_PROPERTY_ADDED,
            category: ContractChangeCategory.REQUEST_BODY,
            severity: ChangeSeverity.HIGH,
            breaking: true,
            path: options.path,
            method: options.method,
            location,
            oldValue: { required: false },
            newValue: { required: true },
            summary: `${locationLabel(options)} request property "${propertyPath}" became required.`,
            description:
              'A request property became required. Existing consumers may omit it and fail validation.'
          })
        );
      } else {
        changes.push(
          makeChange({
            changeType: ContractChangeType.SCHEMA_REQUIRED_PROPERTY_ADDED,
            category: ContractChangeCategory.SCHEMA,
            severity: ChangeSeverity.HIGH,
            breaking: true,
            path: options.path,
            method: options.method,
            location,
            oldValue: { required: false },
            newValue: { required: true },
            summary: `Schema property "${propertyPath}" became required.`,
            description:
              'A component schema property became required. Endpoints using this schema may now reject older request shapes.'
          })
        );
      }
    }

    for (const property of removed) {
      const propertyPath = options.propertyPath ? `${options.propertyPath}.${property}` : property;
      const location = buildLocation(options, {
        property: propertyPath,
        responseStatus: options.responseStatus,
        contentType: options.contentType,
        required: true
      });
      const changeType = options.scope === 'schema'
        ? ContractChangeType.SCHEMA_REQUIRED_PROPERTY_REMOVED
        : options.scope === 'request'
          ? ContractChangeType.REQUIRED_REQUEST_PROPERTY_REMOVED
          : ContractChangeType.RESPONSE_PROPERTY_REQUIRED_CHANGED;

      changes.push(
        makeChange({
          changeType,
          category: categoryForScope(options.scope),
          severity: ChangeSeverity.LOW,
          breaking: false,
          path: options.path,
          method: options.method,
          location,
          oldValue: { required: true },
          newValue: { required: false },
          summary: `${locationLabel(options)} property "${propertyPath}" is no longer required.`,
          description:
            'A required constraint was relaxed. This is recorded as a low-risk, generally compatible change.'
        })
      );
    }
  }

  private compareEnumValues(
    oldSchema: unknown,
    newSchema: unknown,
    config: {
      addedType: ContractChangeType;
      removedType: ContractChangeType;
      category: ContractChangeCategory;
      path?: string;
      method?: string;
      location: Record<string, unknown>;
      summaryPrefix: string;
    },
    changes: ContractChangeResult[]
  ) {
    const oldEnum = schemaEnum(oldSchema);
    const newEnum = schemaEnum(newSchema);
    const removed = oldEnum.filter((value) => !newEnum.includes(value));
    const added = newEnum.filter((value) => !oldEnum.includes(value));

    for (const value of removed) {
      changes.push(
        makeChange({
          changeType: config.removedType,
          category: config.category,
          severity: ChangeSeverity.HIGH,
          breaking: true,
          path: config.path,
          method: config.method,
          location: { ...config.location, enumValue: value },
          oldValue: value,
          newValue: null,
          summary: `${config.summaryPrefix} enum value "${value}" was removed.`,
          description:
            'An enum value was removed. Consumers sending or expecting that value may fail validation.'
        })
      );
    }

    for (const value of added) {
      changes.push(
        makeChange({
          changeType: config.addedType,
          category: config.category,
          severity: ChangeSeverity.LOW,
          breaking: false,
          path: config.path,
          method: config.method,
          location: { ...config.location, enumValue: value },
          oldValue: null,
          newValue: value,
          summary: `${config.summaryPrefix} enum value "${value}" was added.`,
          description:
            'An enum value was added. This is usually compatible, though strict consumers should be checked.'
        })
      );
    }
  }

  private compareNullable(
    oldSchema: unknown,
    newSchema: unknown,
    config: {
      changeType: ContractChangeType;
      category: ContractChangeCategory;
      path?: string;
      method?: string;
      location: Record<string, unknown>;
      summaryPrefix: string;
    },
    changes: ContractChangeResult[]
  ) {
    const oldNullable = schemaNullable(oldSchema);
    const newNullable = schemaNullable(newSchema);

    if (oldNullable === newNullable) {
      return;
    }

    const restricted = oldNullable && !newNullable;
    changes.push(
      makeChange({
        changeType: config.changeType,
        category: config.category,
        severity: restricted ? ChangeSeverity.HIGH : ChangeSeverity.LOW,
        breaking: restricted,
        path: config.path,
        method: config.method,
        location: { ...config.location, nullable: true },
        oldValue: { nullable: oldNullable },
        newValue: { nullable: newNullable },
        summary: `${config.summaryPrefix} nullability changed from ${oldNullable} to ${newNullable}.`,
        description: restricted
          ? 'Nullability was restricted from nullable to non-nullable. Consumers that currently handle or send null may fail.'
          : 'Nullability was relaxed from non-nullable to nullable. This is generally compatible for existing consumers.'
      })
    );
  }
}

type ChangeInput = Omit<ContractChangeResult, 'fingerprint' | 'path' | 'method'> & {
  path?: string | null;
  method?: string | null;
};

function makeChange(change: ChangeInput): ContractChangeResult {
  return {
    ...change,
    path: change.path ?? null,
    method: change.method ?? null,
    fingerprint: ''
  };
}

function fingerprintChange(change: ContractChangeResult) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        stableNormalize({
          changeType: change.changeType,
          path: change.path,
          method: change.method,
          location: change.location,
          oldValue: change.oldValue,
          newValue: change.newValue
        })
      )
    )
    .digest('hex');
}

function changeSort(a: ContractChangeResult, b: ContractChangeResult) {
  const severityOrder = {
    [ChangeSeverity.CRITICAL]: 0,
    [ChangeSeverity.HIGH]: 1,
    [ChangeSeverity.MEDIUM]: 2,
    [ChangeSeverity.LOW]: 3,
    [ChangeSeverity.INFO]: 4
  };
  return Number(b.breaking) - Number(a.breaking)
    || severityOrder[a.severity] - severityOrder[b.severity]
    || String(a.path ?? '').localeCompare(String(b.path ?? ''))
    || String(a.method ?? '').localeCompare(String(b.method ?? ''))
    || a.changeType.localeCompare(b.changeType)
    || a.fingerprint.localeCompare(b.fingerprint);
}

function getPathItems(doc: Record<string, unknown>) {
  return getRecords(doc.paths);
}

function getOperations(pathItem: Record<string, unknown>) {
  return Object.keys(pathItem).filter((key) => HTTP_METHODS.has(key.toLowerCase()));
}

function getRecords(value: unknown): Record<string, Record<string, unknown>> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce<Record<string, Record<string, unknown>>>((result, [key, item]) => {
    if (isRecord(item)) {
      result[key] = item;
    }
    return result;
  }, {});
}

function getRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function unionKeys<T>(a: Record<string, T>, b: Record<string, T>) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
}

function unionValues(a: string[], b: string[]) {
  return [...new Set([...a, ...b])].sort();
}

function getServerUrls(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((server) => (isRecord(server) && typeof server.url === 'string' ? server.url : null))
    .filter((url): url is string => Boolean(url))
    .sort();
}

function sameStringSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function hasSecurityRequirement(security: unknown) {
  return Array.isArray(security)
    && security.some((requirement) => isRecord(requirement) && Object.keys(requirement).length > 0);
}

function parameterMap(
  doc: Record<string, unknown>,
  pathItem: Record<string, unknown>,
  operation: Record<string, unknown>
) {
  const parameters = [
    ...arrayOfRecords(pathItem.parameters),
    ...arrayOfRecords(operation.parameters)
  ].map((parameter) => resolveParameter(doc, parameter));

  return parameters.reduce<Record<string, Record<string, unknown>>>((result, parameter) => {
    const name = typeof parameter.name === 'string' ? parameter.name : '';
    const location = typeof parameter.in === 'string' ? parameter.in : '';
    if (name && location) {
      result[`${location}:${name}`] = parameter;
    }
    return result;
  }, {});
}

function arrayOfRecords(value: unknown) {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function resolveParameter(doc: Record<string, unknown>, parameter: Record<string, unknown>) {
  return resolveSchema(doc, parameter) as Record<string, unknown>;
}

function resolveRequestBody(doc: Record<string, unknown>, requestBody: unknown) {
  return resolveSchema(doc, requestBody);
}

function contentMap(container: unknown): Record<string, unknown> {
  if (!isRecord(container) || !isRecord(container.content)) {
    return {};
  }

  return Object.entries(container.content).reduce<Record<string, unknown>>((result, [contentType, media]) => {
    if (isRecord(media) && media.schema) {
      result[contentType] = media.schema;
    }
    return result;
  }, {});
}

function componentSchemas(doc: Record<string, unknown>) {
  if (!isRecord(doc.components) || !isRecord(doc.components.schemas)) {
    return {};
  }
  return doc.components.schemas;
}

function resolveSchema(
  doc: Record<string, unknown>,
  schema: unknown,
  seen = new Set<string>()
): unknown {
  if (!isRecord(schema)) {
    return schema;
  }

  if (typeof schema.$ref === 'string') {
    if (!schema.$ref.startsWith('#/') || seen.has(schema.$ref)) {
      return schema;
    }

    seen.add(schema.$ref);
    const resolved = schema.$ref
      .slice(2)
      .split('/')
      .reduce<unknown>((current, segment) => {
        if (!isRecord(current)) {
          return undefined;
        }
        return current[segment.replace(/~1/g, '/').replace(/~0/g, '~')];
      }, doc);
    return resolveSchema(doc, resolved, seen);
  }

  if (Array.isArray(schema.allOf)) {
    return schema.allOf
      .map((item) => resolveSchema(doc, item, new Set(seen)))
      .filter(isRecord)
      .reduce<Record<string, unknown>>((merged, item) => mergeSchemas(merged, item), {});
  }

  return schema;
}

function mergeSchemas(a: Record<string, unknown>, b: Record<string, unknown>) {
  return {
    ...a,
    ...b,
    properties: {
      ...(isRecord(a.properties) ? a.properties : {}),
      ...(isRecord(b.properties) ? b.properties : {})
    },
    required: [
      ...new Set([
        ...(Array.isArray(a.required) ? a.required.filter((item): item is string => typeof item === 'string') : []),
        ...(Array.isArray(b.required) ? b.required.filter((item): item is string => typeof item === 'string') : [])
      ])
    ]
  };
}

function schemaProperties(schema: unknown): Record<string, unknown> {
  const resolved = isRecord(schema) ? schema : {};
  return isRecord(resolved.properties) ? resolved.properties : {};
}

function schemaRequired(schema: unknown) {
  return new Set(
    isRecord(schema) && Array.isArray(schema.required)
      ? schema.required.filter((item): item is string => typeof item === 'string')
      : []
  );
}

function schemaEnum(schema: unknown) {
  return isRecord(schema) && Array.isArray(schema.enum)
    ? schema.enum.map((value) => String(value)).sort()
    : [];
}

function schemaNullable(schema: unknown) {
  if (!isRecord(schema)) {
    return false;
  }
  if (schema.nullable === true) {
    return true;
  }
  return Array.isArray(schema.type) && schema.type.includes('null');
}

function schemaType(schema: unknown): string {
  if (!isRecord(schema)) {
    return 'unknown';
  }

  if (Array.isArray(schema.type)) {
    return schema.type.map(String).sort().join('|');
  }

  if (typeof schema.type === 'string') {
    return schema.format ? `${schema.type}:${String(schema.format)}` : schema.type;
  }

  if (Array.isArray(schema.oneOf)) {
    return `oneOf:${schema.oneOf.length}`;
  }

  if (Array.isArray(schema.anyOf)) {
    return `anyOf:${schema.anyOf.length}`;
  }

  if (Array.isArray(schema.allOf)) {
    return 'allOf';
  }

  if (schema.properties) {
    return 'object';
  }

  if (schema.items) {
    return 'array';
  }

  return 'unknown';
}

function summarizeOperation(operation: unknown) {
  if (!isRecord(operation)) {
    return operation;
  }
  return {
    operationId: operation.operationId,
    summary: operation.summary,
    parameters: Array.isArray(operation.parameters) ? operation.parameters.length : 0,
    responses: isRecord(operation.responses) ? Object.keys(operation.responses) : []
  };
}

function summarizeParameter(parameter: Record<string, unknown>) {
  return {
    name: parameter.name,
    in: parameter.in,
    required: parameter.required === true,
    schema: summarizeSchema(parameter.schema)
  };
}

function summarizeSchema(schema: unknown): unknown {
  if (!isRecord(schema)) {
    return schema ?? null;
  }
  return stableNormalize({
    type: schema.type,
    format: schema.format,
    nullable: schemaNullable(schema),
    enum: schema.enum,
    required: schema.required,
    properties: isRecord(schema.properties) ? Object.keys(schema.properties).sort() : undefined,
    ref: schema.$ref
  });
}

function buildLocation(context: CompareContext, extra: Record<string, unknown>) {
  return {
    ...(context.path ? { path: context.path } : {}),
    ...(context.method ? { method: context.method } : {}),
    ...(context.schemaName ? { schema: context.schemaName } : {}),
    ...Object.fromEntries(Object.entries(extra).filter(([, value]) => typeof value !== 'undefined'))
  };
}

function locationLabel(options: SchemaCompareOptions) {
  if (options.path && options.method) {
    return `${options.method} ${options.path}`;
  }
  if (options.schemaName) {
    return `Schema "${options.schemaName}"`;
  }
  return 'Contract';
}

function categoryForScope(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeCategory.RESPONSE;
  }
  if (scope === 'request') {
    return ContractChangeCategory.REQUEST_BODY;
  }
  return ContractChangeCategory.SCHEMA;
}

function propertyRemovedType(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_PROPERTY_REMOVED;
  }
  if (scope === 'request') {
    return ContractChangeType.REQUEST_PROPERTY_REMOVED;
  }
  return ContractChangeType.SCHEMA_PROPERTY_REMOVED;
}

function propertyAddedType(scope: SchemaScope, required: boolean) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_PROPERTY_ADDED;
  }
  if (scope === 'request') {
    return required
      ? ContractChangeType.REQUIRED_REQUEST_PROPERTY_ADDED
      : ContractChangeType.REQUEST_PROPERTY_ADDED;
  }
  return required
    ? ContractChangeType.SCHEMA_REQUIRED_PROPERTY_ADDED
    : ContractChangeType.SCHEMA_PROPERTY_ADDED;
}

function typeChangeType(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_PROPERTY_TYPE_CHANGED;
  }
  if (scope === 'request') {
    return ContractChangeType.REQUEST_PROPERTY_TYPE_CHANGED;
  }
  return ContractChangeType.SCHEMA_PROPERTY_TYPE_CHANGED;
}

function enumAddedType(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_ENUM_VALUE_ADDED;
  }
  if (scope === 'request') {
    return ContractChangeType.REQUEST_ENUM_VALUE_ADDED;
  }
  return ContractChangeType.SCHEMA_ENUM_VALUE_ADDED;
}

function enumRemovedType(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_ENUM_VALUE_REMOVED;
  }
  if (scope === 'request') {
    return ContractChangeType.REQUEST_ENUM_VALUE_REMOVED;
  }
  return ContractChangeType.SCHEMA_ENUM_VALUE_REMOVED;
}

function nullableChangeType(scope: SchemaScope) {
  if (scope === 'response') {
    return ContractChangeType.RESPONSE_PROPERTY_NULLABILITY_CHANGED;
  }
  if (scope === 'request') {
    return ContractChangeType.REQUEST_PROPERTY_NULLABILITY_CHANGED;
  }
  return ContractChangeType.SCHEMA_NULLABILITY_CHANGED;
}
