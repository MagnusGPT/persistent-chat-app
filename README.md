# Multi-Server Chat App

A real-time chat app built with Node.js, Express, WebSockets, PostgreSQL, Redis, and Nginx. The goal was to get multiple server instances running behind a load balancer and talking to each other cleanly instead of keeping everything in one process.

## How it works

- **Multiple Node.js instances** run the same app on different ports (`3001` and `3002`).
- **Nginx** sits in front on port `80` as a reverse proxy and load balancer, forwarding both HTTP and WebSocket traffic to the backend instances.
- **Redis Pub/Sub** broadcasts messages across servers so a user on port `3001` instantly gets messages sent by someone on port `3002`.
- **Redis caching** (Sorted Sets) stores recent messages per room so joining a room loads history fast without hitting PostgreSQL every time.
- **PostgreSQL** handles persistent storage for users, rooms, and message history.
- **Express sessions** are checked during the WebSocket upgrade handshake so only logged-in users can connect and messages use their real username.

## Setup

### 1. Requirements
- Node.js
- PostgreSQL
- Redis
- Nginx

### 2. Install & configure

    npm install

Copy `.env.example` to `.env` and fill in your Postgres, Redis, and session secret values:

    cp .env.example .env

Load the schema into PostgreSQL:

    psql -U <your_user> -d <your_db> -f sql/schema.sql

### 3. Run Redis and the servers

Start Redis, then launch two instances of the app in separate terminals:

    # Windows (cmd)
    set PORT=3001 && node index.js
    set PORT=3002 && node index.js

    (Or run "start.bat" which does it automatically.)

*(On Linux/macOS: `PORT=3001 node index.js` and `PORT=3002 node index.js`.)*

### 4. Run Nginx

Point your `nginx.conf` upstream block at `127.0.0.1:3001` and `127.0.0.1:3002` with WebSocket upgrade headers, test the config, and start it:

    nginx -t
    start nginx   # or `nginx` on Linux/macOS

Open `http://localhost`, log in, and head to `/chat/1` (or any room ID). To test cross-server messaging, open a second browser window in incognito and join the same room.