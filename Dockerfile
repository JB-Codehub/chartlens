FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json tsconfig*.json ./
RUN npm ci --include=dev --ignore-scripts
COPY src ./src
COPY demo ./demo
RUN npm run build && npm run bundle:demo

FROM node:24-alpine
WORKDIR /app
ENV CHARTLENS_PUBLIC=1 NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY package.json ./
COPY demo ./demo
COPY --from=build /app/build/demo.js ./demo/main.js
COPY server ./server
COPY scripts/serve.mjs ./scripts/serve.mjs
COPY examples ./examples
USER node
CMD ["node","scripts/serve.mjs"]
