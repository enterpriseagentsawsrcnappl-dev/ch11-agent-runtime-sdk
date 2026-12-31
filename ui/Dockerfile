FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# The API is the docker compose service "api" (see ../docker-compose.yml).
ENV API_PROXY_TARGET=http://api:8000
EXPOSE 18011

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "18011"]
