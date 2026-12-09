FROM node:22-alpine
WORKDIR /app
COPY . .
ENV NODE_ENV=production PORT=3000 SECURE_COOKIES=1 TRUST_PROXY=1 DB_FILE=/data/toa.sqlite
VOLUME /data
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
