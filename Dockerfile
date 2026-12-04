FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY public ./public

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
# 預設為 sandbox 展示保護模式；正式上線收件請設為 APP_MODE=production 並自訂 ADMIN_PASSWORD
ENV APP_MODE=sandbox

EXPOSE 3000

CMD ["node", "server.js"]
