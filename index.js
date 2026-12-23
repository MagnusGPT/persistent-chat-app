const express = require("express");
const app = express();
const http = require('http');
const server = http.createServer(app);
const db = require("./db");
const path = require("path");
const { fileURLToPath } = require('url');
const { setupWebSocket } = require('./websocket.js');
const session = require("express-session");

const SessionMiddleware = session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false
});

app.use(SessionMiddleware);

const authRoutes = require("./routes/auth");
const messageRoutes = require("./routes/messages");
const roomRoutes = require("./routes/rooms");

const appPort = process.env.PORT;

setupWebSocket(server, SessionMiddleware);

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.use("/", authRoutes);
app.use("/messages", messageRoutes);
app.use("/rooms", roomRoutes);

app.get('/', (req, res) => {
  res.redirect('/login'); // Defaults to a 302 temporary redirect
});

app.get('/chat/:roomId', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'chat.html'));
});

server.listen(appPort, () => {
    console.log("App listening on port " + appPort);
    console.log("Server: http://localhost:" + appPort);
});