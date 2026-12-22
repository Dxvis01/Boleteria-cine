FROM node:18-alpine

WORKDIR /app

# Dependencias de sistema para Chromium (Playwright)
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    nodejs \
    npm

# Variable para que Puppeteer/Playwright use Chromium del sistema
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV CHROME_EXECUTABLE_PATH=/usr/bin/chromium-browser

COPY package.json ./

RUN npm install

COPY . .

# Instalar binarios de Chromium para Playwright
RUN npx playwright install chromium --with-deps 2>/dev/null || true

EXPOSE 3002

CMD ["node", "scraper.js"]
