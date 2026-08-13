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

const appPort = 3000;


app.use(express.json());

app.use("/", authRoutes);
app.use("/messages", messageRoutes);

app.listen(appPort, () => {
    console.log("App listening on port 3000");
    console.log("Server: http://localhost:" + appPort);
});