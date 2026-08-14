FROM node:20.19.0-bookworm-slim

LABEL org.opencontainers.image.title="ContractGuard validator"
LABEL org.opencontainers.image.description="Pinned Node.js validation image for isolated ContractGuard repair checks"

RUN corepack enable \
  && corepack prepare pnpm@10.29.3 --activate

USER node
WORKDIR /workspace/repair
