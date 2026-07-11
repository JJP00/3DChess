FROM node:22-alpine AS builder
RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/3dchess_back/package.json apps/3dchess_back/package.json
COPY apps/3dchess_back/tsconfig.json apps/3dchess_back/tsconfig.json
COPY apps/3dchess_back/tsconfig.build.json apps/3dchess_back/tsconfig.build.json
COPY apps/3dchess_back/nest-cli.json apps/3dchess_back/nest-cli.json
COPY libs/shared/package.json libs/shared/package.json
COPY libs/shared/tsconfig.json libs/shared/tsconfig.json

RUN npm ci --include=dev

COPY libs/shared/ libs/shared/
COPY apps/3dchess_back/src/ apps/3dchess_back/src/

RUN npm run build --workspace=@3dchess/shared
RUN npm run build --workspace=3dchess_back
RUN npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app

COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/libs/shared/dist libs/shared/dist
COPY --from=builder /app/libs/shared/package.json libs/shared/package.json
COPY --from=builder /app/apps/3dchess_back/dist apps/3dchess_back/dist
COPY --from=builder /app/apps/3dchess_back/package.json apps/3dchess_back/package.json

ENV PORT=3000
EXPOSE 3000

CMD ["node", "apps/3dchess_back/dist/main.js"]
