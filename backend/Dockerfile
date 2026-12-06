# Servidor da AGROVINC. Construa a partir da pasta raiz do projeto: docker build -f backend/Dockerfile -t agrovinc .
# O painel da equipe é gerado aqui dentro (primeira etapa), então não precisa gerar nada à mão antes.

# Etapa 1: gera o painel da equipe (arquivos prontos em /painel/dist)
FROM node:20-slim AS painel
WORKDIR /painel
COPY painel/package*.json ./
RUN npm ci
COPY painel ./
RUN npm run build

# Etapa 2: gera a versão web do app (entregue em /app, no mesmo endereço do servidor)
FROM node:20-slim AS web
WORKDIR /app
COPY app/package*.json ./
RUN npm ci --legacy-peer-deps
COPY app ./
ENV EXPO_BASE_URL=/app
RUN npx expo export --platform web --output-dir dist

# Etapa 3: o servidor, já com o painel e o app web dentro (entrega em /painel e /app)
FROM node:20-slim
WORKDIR /app
COPY backend/package*.json backend/
RUN cd backend && npm ci --omit=dev
COPY backend backend
COPY --from=painel /painel/dist painel/dist
COPY --from=web /app/dist app/dist
ENV NODE_ENV=production
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3333/pronto').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
USER node
WORKDIR /app/backend
CMD ["node", "src/server.js"]
