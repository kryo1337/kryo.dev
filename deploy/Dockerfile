FROM oven/bun:1-alpine AS build
RUN apk add --no-cache brotli oxipng
WORKDIR /src
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build \
  && find dist -type f -name '*.png' -exec oxipng -q -o 4 --strip safe {} + \
  && chmod -R a+rX dist \
  && find dist -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.svg' -o -name '*.txt' -o -name '*.bin' \) -exec gzip -9 -k {} + \
  && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.svg' -o -name '*.txt' -o -name '*.bin' \) -exec brotli -q 11 -k {} +

FROM alpine:3.24
RUN apk add --no-cache nginx nginx-mod-http-brotli && ln -sf /dev/stderr /var/log/nginx/error.log
COPY deploy/nginx.conf /etc/nginx/http.d/default.conf
COPY --from=build /src/dist/ /usr/share/nginx/html/
EXPOSE 8080
STOPSIGNAL SIGQUIT
CMD ["nginx", "-g", "daemon off;"]
