const express = require("express");

const authRoutes = require("./routes/auth");
const messageRoutes = require("./routes/messages");

const app = express();

app.use(express.json());

app.use("/", authRoutes);
app.use("/messages", messageRoutes);

app.listen(3000);