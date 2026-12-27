# EmotionAI — production image (static app + zero-dependency Node server)
FROM node:20-alpine

WORKDIR /app

# Copy the whole project (see .dockerignore for exclusions)
COPY . .

ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["node", "server.js"]
