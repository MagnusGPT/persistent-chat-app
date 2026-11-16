// routes/rooms.js
const express = require('express');
const db = require('../db.js');
const auth = require('../middleware/auth.js');
const path = require("path");

const router = express.Router();

// 1. Get ALL available rooms for room discovery list

router.get("/", auth, async (req, res) => {
  return res.status(200).sendFile(path.join(__dirname, "../public/rooms.html"));
});

router.get('/all', auth, async (req, res) => {
  try {
    const result = await db.query('SELECT id, room_name, created_at FROM rooms ORDER BY room_name ASC');
    res.json({ rooms: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch rooms', why: err.message });
  }
});

// 2. Get ONLY rooms the authenticated user is subscribed/joined to
router.get('/subscribed', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT r.id, r.room_name 
       FROM rooms r 
       JOIN room_members rm ON r.id = rm.room_id 
       WHERE rm.user_id = $1`,
      [req.session.userId]
    );
    res.json({ subscribedRooms: result.rows });
  } catch (err) {
    res.status(500).json({error: 'Failed to fetch subscribed rooms'});
  }
});

router.post('/create', auth, async (req, res) => {
  const roomName = (req.body.room_name || '').trim();

  if (!roomName) {
    return res.status(400).json({ error: 'Room name is required' });
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const roomResult = await client.query(
      'INSERT INTO rooms (room_name) VALUES ($1) RETURNING id, room_name, created_at',
      [roomName]
    );
    const newRoom = roomResult.rows[0];

    // Automatically subscribe the creator to the room
    await client.query(
      'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)',
      [newRoom.id, req.session.userId]
    );

    await client.query('COMMIT');
    return res.status(201).json({ room: newRoom });
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(500).json({ error: 'Failed to create room', why: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;