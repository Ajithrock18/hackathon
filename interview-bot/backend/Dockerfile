FROM node:18-slim

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package*.json ./
RUN npm ci --only=production

# Bundle app source
COPY . .

# Use a non-root user for better security (optional)
RUN useradd --user-group --create-home --shell /bin/false appuser && chown -R appuser /usr/src/app
USER appuser

ENV NODE_ENV=production
EXPOSE 8001

CMD ["node", "server.js"]
