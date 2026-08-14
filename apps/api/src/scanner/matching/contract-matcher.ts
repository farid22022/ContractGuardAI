import { Injectable } from '@nestjs/common';
import { pathMatches } from '../analysis/endpoint-analyzer';

@Injectable()
export class ContractMatcher {
  endpointMatches(input: {
    contractPath: string | null;
    contractMethod: string | null;
    consumerPath: string | null;
    consumerMethod: string | null;
  }) {
    return Boolean(
      input.contractMethod
      && input.consumerMethod
      && input.contractMethod.toUpperCase() === input.consumerMethod.toUpperCase()
      && pathMatches(input.contractPath, input.consumerPath)
    );
  }
}
