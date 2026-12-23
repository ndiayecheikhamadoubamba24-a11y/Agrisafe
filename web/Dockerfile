# Contexte de construction : racine du dépôt.
FROM node:22-alpine AS build
WORKDIR /srv/web
COPY web/package*.json ./
RUN npm ci
COPY shared /srv/shared
COPY web .
ARG VITE_API_URL
RUN npm run build

FROM nginx:alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /srv/web/dist /usr/share/nginx/html
