FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY dashboard ./dashboard
COPY scripts ./scripts
ENV PORT=3000
EXPOSE 3000
CMD ["npx", "tsx", "src/server.ts"]
