FROM node:20-slim

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package*.json ./
RUN npm install

# Bundle app source
COPY . .

# Build the NestJS app
RUN npm run build

# Expose port and start
EXPOSE 3000
CMD ["npm", "run", "start:prod"]
