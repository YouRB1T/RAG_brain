FROM node:22-alpine

WORKDIR /app

RUN apk add --no-cache git font-noto fontconfig

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vitest.config.ts ./
COPY src ./src

RUN npm run build

EXPOSE 4000

CMD ["npm", "start", "--", "api-gateway"]
