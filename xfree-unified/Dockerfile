FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN node scripts/build-all.mjs

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/www-marketing/dist ./www-marketing/dist
COPY firebase.json ./
COPY server/package.json server/package-lock.json server/index.mjs ./server/
RUN npm --prefix server ci --omit=dev --no-audit
USER node
CMD ["node", "server/index.mjs"]
