FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache ffmpeg
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
RUN mkdir -p uploads
EXPOSE 5050
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5050/health || exit 1
CMD ["node", "src/server.js"]
