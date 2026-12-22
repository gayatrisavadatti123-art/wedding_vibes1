FROM node:22-alpine AS build
WORKDIR /app
ARG API_INTERNAL_URL=http://backend:8000
ARG NEXT_PUBLIC_SITE_URL=
ENV API_INTERNAL_URL=$API_INTERNAL_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app .
USER node
EXPOSE 3000
CMD ["npm","start","--","-H","0.0.0.0"]
