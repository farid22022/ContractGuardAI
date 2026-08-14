# Limitations

ContractGuard AI v1.0.0 intentionally limits scope to keep the final project practical and explainable.

## Supported

- REST APIs
- OpenAPI 3.0 and 3.1
- JavaScript and TypeScript consumers
- GitHub App style repository workflow
- Local Ollama models
- Docker validation
- Pact detection and optional checks

## Not Supported In v1.0.0

- GraphQL
- gRPC
- Python, Java, or C# consumers
- Automatic production deployment
- Automatic PR merging
- Cloud AI dependency
- Large-scale multi-agent orchestration

## Known Analysis Limits

- Highly dynamic API paths may not resolve statically.
- Runtime-generated clients may require manual review.
- Semantic renames are not inferred by the deterministic diff engine.
- Dynamic property access may be low confidence or unknown.
- Consumer scanner coverage is not guaranteed to be 100 percent.
- AI proposals require developer review and validation.

## Operational Limits

- Large repositories are capped by configured file limits.
- Docker validation depends on local Docker availability unless mock mode is enabled.
- Ollama performance depends on local model size and hardware.
- GitHub live mode requires correct App credentials and webhook routing.
