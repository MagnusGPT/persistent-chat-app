const { WebSocketServer, WebSocket } = require('ws');
const { redisClient, redisSub } = require('./utils/redis.js');
const db = require('./db.js');
const roomSockets = new Map();

// Listen once for messages coming from Redis Pub/Sub (from ANY server instance)
redisSub.on('message', (channel, rawPayload) => {
  if (!channel.startsWith('room:')) return;

  const roomId = channel.slice('room:'.length);
  const localClients = roomSockets.get(roomId);
  if (!localClients) return;

  for (const client of localClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(rawPayload);
    }
  }
});

// Cache a message in Redis Sorted Set (keep only last 100 per room)
async function cacheMessage(roomId, msgPayload) {
  const key = `history:${roomId}`;
  await redisClient.zadd(key, msgPayload.timestamp, JSON.stringify(msgPayload));
  await redisClient.zremrangebyrank(key, 0, -101);
}

// Fetch recent room history from Redis, falling back to SQL on cache miss
async function getRoomHistory(roomId, limit = 50) {
  const key = `history:${roomId}`;
  const rawMessages = await redisClient.zrevrange(key, 0, limit - 1);

  if (rawMessages.length > 0) {
    return rawMessages.map((m) => JSON.parse(m)).reverse();
  }

  const result = await db.query(
    `SELECT m.id,
            m.room_id AS "roomId",
            m.user_id AS "userId",
            u.username,
            m.content,
            EXTRACT(EPOCH FROM m.created_at) * 1000 AS timestamp
     FROM messages m
     LEFT JOIN users u ON u.id = m.user_id
     WHERE m.room_id = $1
     ORDER BY m.created_at DESC
     LIMIT $2`,
    [roomId, limit]
  );

  const dbMessages = result.rows.reverse();

  for (const msg of dbMessages) {
    await cacheMessage(roomId, msg);
  }

  return dbMessages;
}

// Pass your Express session middleware into setupWebSocket
function setupWebSocket(server, sessionMiddleware) {
  const wss = new WebSocketServer({ noServer: true });

  // Intercept the HTTP -> WebSocket upgrade and run Express session middleware
    server.on('upgrade', (req, socket, head) => {
    sessionMiddleware(req, {}, (err) => {
        if (err) {
        console.error('Session middleware error:', err);
        socket.write('HTTP/1.1 500 Internal Server Error\r\n\r\n');
        socket.destroy();
        return;
        }

        // Use ?. so it never crashes even if req.session is undefined
        const userId = req.session?.userId ?? req.session?.user?.id;
        const username = req.session?.username ?? req.session?.user?.username;

        if (!userId) {
        console.log('No userId in session. req.session =', req.session, 'Cookie =', req.headers.cookie);
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
        }

        wss.handleUpgrade(req, socket, head, (ws) => {
        ws.userId = userId;
        ws.username = username || `User ${userId}`;
        wss.emit('connection', ws, req);
        });
    });
    });

  wss.on('connection', (ws) => {
    let currentRoom = null;

    console.log(`[Port ${process.env.PORT}] ${ws.username} connected`);

    ws.on('message', async (raw) => {
      let data;
      try {
        data = JSON.parse(raw.toString());
      } catch {
        return;
      }

      try {
        // 1. JOIN ROOM
        if (data.type === 'join') {
        const roomId = String(data.roomId || '').trim();
        if (!roomId) return;

        // If switching rooms, clean up the old one first
        if (currentRoom && roomSockets.has(currentRoom)) {
            const oldSet = roomSockets.get(currentRoom);
            oldSet.delete(ws);
            if (oldSet.size === 0) {
            roomSockets.delete(currentRoom);
            await redisSub.unsubscribe(`room:${currentRoom}`);
            }
        }

        currentRoom = roomId;
        db.query(
          'INSERT INTO room_members (user_id, room_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [ws.userId, currentRoom]
        ).catch((err) => console.error('Auto-subscribe error:', err.message));

        if (!roomSockets.has(currentRoom)) {
            roomSockets.set(currentRoom, new Set());
            await redisSub.subscribe(`room:${currentRoom}`);
        }
        roomSockets.get(currentRoom).add(ws);

        // Fetch room name (fallback safely if query fails or table/column differs)
        let roomName = `Room #${currentRoom}`;
        try {
            const roomResult = await db.query(
            'SELECT room_name FROM rooms WHERE id = $1',
            [currentRoom]
            );
            if (roomResult.rows[0]?.room_name) {
            roomName = roomResult.rows[0].room_name;
            }
        } catch (err) {
            console.error('Room name lookup error:', err.message);
        }

        // Fetch and send history + roomName
        const history = await getRoomHistory(currentRoom, 50);
        ws.send(JSON.stringify({
            type: 'history',
            roomName,
            messages: history
        }));
        }

        // 2. SEND MESSAGE
        if (data.type === 'message') {
          if (!currentRoom) return;

          const text = String(data.text || '').trim();
          if (!text) return;

          const msgPayload = {
            id: `${Date.now()}-${ws.userId}`,
            roomId: currentRoom,
            userId: ws.userId,
            username: ws.username,
            text,
            timestamp: Date.now()
          };

          const serialized = JSON.stringify({ type: 'message', message: msgPayload });

          await cacheMessage(currentRoom, msgPayload);
          await redisClient.publish(`room:${currentRoom}`, serialized);

          db.query(
            'INSERT INTO messages (room_id, user_id, content, created_at) VALUES ($1, $2, $3, NOW())',
            [currentRoom, ws.userId, text]
          ).catch((err) => console.error('DB Persistence Error:', err));
        }
        // UNSUBSCRIBE FROM ROOM
        if (data.type === 'unsubscribe') {
          const roomId = String(data.roomId || currentRoom || '').trim();
          if (!roomId) return;

          try {
            await db.query(
              'DELETE FROM room_members WHERE user_id = $1 AND room_id = $2',
              [ws.userId, roomId]
            );
          } catch (err) {
            console.error('Unsubscribe error:', err.message);
          }

          // Clean up socket from this room immediately
          if (roomSockets.has(roomId)) {
            const set = roomSockets.get(roomId);
            set.delete(ws);
            if (set.size === 0) {
              roomSockets.delete(roomId);
              await redisSub.unsubscribe(`room:${roomId}`);
            }
          }
        }
      } catch (err) {
        console.error('WebSocket handler error:', err);
      }
    });

    ws.on('close', () => {
      if (currentRoom && roomSockets.has(currentRoom)) {
        const set = roomSockets.get(currentRoom);
        set.delete(ws);
        if (set.size === 0) {
          roomSockets.delete(currentRoom);
          redisSub.unsubscribe(`room:${currentRoom}`);
        }
      }
      console.log(`[Port ${process.env.PORT}] ${ws.username} disconnected`);
    });
  });

  return wss;
}

module.exports = {
    setupWebSocket
}