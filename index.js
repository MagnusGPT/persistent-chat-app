const express = require("express");
const app = express();
const db = require("./db");

const session = require("express-session");

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false
}));

const authRoutes = require("./routes/auth");
const messageRoutes = require("./routes/messages");
const roomRoutes = require("./routes/rooms");

const appPort = process.env.PORT;


app.use(express.json());

app.use("/", authRoutes);
app.use("/messages", messageRoutes);
app.use("/rooms", roomRoutes);

app.get('/', (req, res) => {
  res.redirect('/login'); // Defaults to a 302 temporary redirect
});

app.listen(appPort, () => {
    console.log("App listening on port " + appPort);
    console.log("Server: http://localhost:" + appPort);
});