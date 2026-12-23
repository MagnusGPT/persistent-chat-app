const messagesDiv = document.getElementById('messages');
const roomTitle = document.getElementById('room-title');
const statusEl = document.getElementById('status');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');

// Extract roomId from URL path (e.g., "/chat/1" -> "1")
const pathParts = window.location.pathname.split('/');
const currentRoom = pathParts[2];

roomTitle.textContent = currentRoom ? `Room #${currentRoom}` : 'Chat';

const unsubscribeBtn = document.getElementById('unsubscribe-btn');

unsubscribeBtn.addEventListener('click', () => {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'unsubscribe', currentRoom }));
  }
  window.location.href = '/rooms'; // change to your dashboard route if different
});

// Connect through Nginx using the same host/port
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const ws = new WebSocket(`${protocol}//${window.location.host}`);

function appendMessage(msg) {
  const row = document.createElement('div');
  row.className = 'message';

  const meta = document.createElement('div');
  meta.className = 'message-meta';

  const user = document.createElement('span');
  user.className = 'message-user';
  user.textContent = msg.username || msg.userId || 'User';

  const time = document.createElement('span');
  time.className = 'message-time';
  time.textContent = new Date(msg.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });

  const text = document.createElement('div');
  text.className = 'message-text';
  text.textContent = msg.text;

  meta.appendChild(user);
  meta.appendChild(time);
  row.appendChild(meta);
  row.appendChild(text);

  messagesDiv.appendChild(row);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

ws.addEventListener('open', () => {
  statusEl.textContent = 'Connected';
  statusEl.classList.add('online');

  if (!currentRoom) return;

  ws.send(JSON.stringify({
    type: 'join',
    roomId: currentRoom
  }));

  messageInput.disabled = false;
  sendBtn.disabled = false;
  messageInput.focus();
});

ws.addEventListener('close', () => {
  statusEl.textContent = 'Disconnected';
  statusEl.classList.remove('online');
  messageInput.disabled = true;
  sendBtn.disabled = true;
});

ws.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);

  if (data.type === 'history') {
    console.log('Received history payload:', data);

    if (data.roomName) {
      roomTitle.textContent = data.roomName;
      document.title = `${data.roomName} - Chat`;
    }

    messagesDiv.innerHTML = '';
    data.messages.forEach(appendMessage);
  }

  if (data.type === 'message') {
    appendMessage(data.message);
  }
});

messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentRoom) return;

  ws.send(JSON.stringify({
    type: 'message',
    roomId: currentRoom,
    text
  }));

  messageInput.value = '';
});