const express = require('express');
const db = require('../db');
const bcrypt = require('bcrypt');
const { validateCredentials } = require("../utils/validation");
const path = require("path");


const router = express.Router();

router.get("/login", (req, res) => {
    return res.status(201).sendFile(path.join(__dirname, "../public/login.html"));
});

router.post("/login", async (req, res) => {
    const { username, password } = req.body;

    const result = await db.query(`
        SELECT *
        FROM users
        WHERE username = $1
    `, [username.toLowerCase()]);

    const user = result.rows[0];

    if(!user) {
        return res.status(401).json({
            message: "Invalid credentials."
        });
    }

    const passwordCorrect = await bcrypt.compare(
        password,   
        user.password_hash
    );

    if (!passwordCorrect) {
        return res.status(401).json({
            message: "Invalid credentials."
        });
    }

    req.session.userId = user.id;
    req.session.username = user.username;

    return res.status(302).redirect("/rooms");
});

router.post("/register", async (req, res) => {

    if (!validateCredentials(req.body)) {
        return res.status(400).json({
            message: "Invalid credentials."
        });
    }

    const { username, password } = req.body;

    const passwordHash = await bcrypt.hash(password, 10);

    try {
        await db.query(`
            INSERT INTO users 
            (username, password_hash) 
            VALUES 
            ($1, $2)
            `,[
            username.toLowerCase(), 
            passwordHash
        ]);
        
        return res.status(201).json({ 
            message: "User created successfully." 
        });
    } 
    catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({ 
                message: "This username already exists." 
            });
        }
        return res.status(500).json({ 
            message: "Internal server error."
        });
    }
});


router.post("/logout", (req, res) => {

    req.session.destroy((err) => {

        if (err) {
            return res.status(500).json({
                message: "Could not log out."
            });
        }

        res.json({
            message: "Logged out successfully."
        });

    });

});


module.exports = router;