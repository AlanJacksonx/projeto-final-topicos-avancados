FROM node:22-alpine

RUN apk add --no-cache openssl

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
RUN npm install

COPY . .
RUN ./node_modules/.bin/prisma generate

EXPOSE 3000

CMD ["sh", "-c", "if [ ! -x ./node_modules/.bin/prisma ]; then npm install; fi && ./node_modules/.bin/prisma generate && ./node_modules/.bin/prisma migrate deploy && npm run start:dev"]