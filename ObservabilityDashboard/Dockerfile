# Stage 1: build the React (Vite) client. VITE_* vars must be present at build
# time since Vite inlines them into the static bundle.
FROM node:20-alpine AS client-build
WORKDIR /app
COPY package.json ./
COPY client/ ./client/
WORKDIR /app/client
RUN npm install

ARG VITE_GRAFANA_URL
ARG VITE_GRAFANA_DASHBOARD_UID
ARG VITE_GRAFANA_DASHBOARD_SLUG
ENV VITE_GRAFANA_URL=$VITE_GRAFANA_URL \
    VITE_GRAFANA_DASHBOARD_UID=$VITE_GRAFANA_DASHBOARD_UID \
    VITE_GRAFANA_DASHBOARD_SLUG=$VITE_GRAFANA_DASHBOARD_SLUG

RUN npm run build

# Stage 2: Express server that serves the client build and the traffic-generator API.
FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY server/ ./server/
WORKDIR /app/server
RUN npm install --omit=dev
COPY --from=client-build /app/client/dist /app/client/dist

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "index.js"]
