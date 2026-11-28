FROM node:26-alpine AS base
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate
RUN apk add --no-cache python3 make g++

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --prod=false

COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PRICER_PORT=4000
ENV PRICER_DB_PATH=/app/data/pricer.db

COPY --from=base --chown=node:node /app/package.json ./package.json
COPY --from=base --chown=node:node /app/node_modules ./node_modules
COPY --from=base --chown=node:node /app/dist ./dist

RUN mkdir -p /app/data/imports && chown -R node:node /app/data
USER node
EXPOSE 4000

CMD ["node", "dist/server.js"]
