FROM docker:cli AS dockercli
FROM node:20
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js monitoring.js v2.js auth.js backups.js volume-restore.py ./
COPY public ./public
ENV HOST=0.0.0.0 PORT=3003
EXPOSE 3003
CMD ["node", "server.js"]
