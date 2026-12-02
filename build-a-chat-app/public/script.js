const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status');
const messages = document.getElementById('messages');
const usernameInput = document.getElementById('username-input');
const messageInput = document.getElementById('message-input');
const connectBtn = document.getElementById('connect-btn');
const sendBtn = document.getElementById('send-btn');
const swatchBox = document.getElementById('swatches');
const colorPicker = document.getElementById('color-picker');
const modeBtn = document.getElementById('mode-btn');
const modeLabel = document.getElementById('mode-label');
const appearance = document.getElementById('appearance');

let socket = null;
let currentUser = '';
let opened = false;
let manualClose = false;

/* ---------- Theme ---------- */
const COLORS = ['#2f6bff', '#6d5efc', '#0d9488', '#16a34a', '#0284c7', '#475569'];

function readableText(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 160 ? '#141414' : '#ffffff';
}

function setColor(hex) {
  const root = document.documentElement;
  root.style.setProperty('--accent', hex);
  root.style.setProperty('--on-accent', readableText(hex));
  colorPicker.value = hex;
  swatchBox.querySelectorAll('.swatch').forEach((s) =>
    s.setAttribute('aria-pressed', String(s.dataset.color === hex))
  );
  try { localStorage.setItem('chat-color', hex); } catch {}
}

function setMode(mode) {
  document.documentElement.dataset.mode = mode;
  modeLabel.textContent = mode === 'dark' ? 'Light mode' : 'Dark mode';
  try { localStorage.setItem('chat-mode', mode); } catch {}
}

COLORS.forEach((hex) => {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.dataset.color = hex;
  b.style.background = hex;
  b.setAttribute('aria-label', `Use theme colour ${hex}`);
  b.addEventListener('click', () => setColor(hex));
  swatchBox.insertBefore(b, colorPicker);
});
colorPicker.addEventListener('input', (e) => setColor(e.target.value));
modeBtn.addEventListener('click', () =>
  setMode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark')
);

let savedColor = COLORS[0];
let savedMode = 'light';
try {
  savedColor = localStorage.getItem('chat-color') || savedColor;
  savedMode = localStorage.getItem('chat-mode') || savedMode;
} catch {}
setColor(savedColor);
setMode(savedMode);
appearance.open = window.matchMedia('(min-width: 761px)').matches;

/* ---------- Chat ---------- */
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Hues 40-310 only, so avatar colours never land in the red range.
function hueFor(name) {
  let hash = 0;
  for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) % 270;
  return 40 + hash;
}

function timeNow() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function appendMessage({ type, username, text }) {
  const el = document.createElement('div');
  el.classList.add('msg', type);

  if (type === 'chat') {
    if (username === currentUser) el.classList.add('own');
    el.innerHTML = `
      <div class="avatar" style="background:hsl(${hueFor(username)} 55% 42%)">${escapeHtml(String(username).charAt(0).toUpperCase())}</div>
      <div class="bubble">
        <div class="meta">
          <span class="username">${escapeHtml(username)}</span>
          <span class="time">${timeNow()}</span>
        </div>
        <div class="text">${escapeHtml(text)}</div>
      </div>`;
  } else {
    el.textContent = text;
  }

  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}

function setState(state) {
  const connected = state === 'connected';
  statusDot.className = state === 'idle' ? '' : state;
  statusText.textContent = {
    idle: 'Not connected',
    connecting: 'Connecting…',
    connected: `Connected as ${currentUser}`,
  }[state];
  messageInput.disabled = !connected;
  sendBtn.disabled = !connected;
  connectBtn.textContent = connected ? 'Disconnect' : state === 'connecting' ? 'Connecting…' : 'Connect';
  connectBtn.classList.toggle('live', connected);
  connectBtn.disabled = state === 'connecting';
  usernameInput.disabled = state !== 'idle';
  if (connected) messageInput.focus();
}

function connect() {
  currentUser = usernameInput.value.trim() || 'Anonymous';
  opened = false;
  manualClose = false;
  setState('connecting');

  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  socket = new WebSocket(`${protocol}://${location.host}/?username=${encodeURIComponent(currentUser)}`);

  socket.onopen = () => { opened = true; setState('connected'); };
  socket.onmessage = (event) => {
    try { appendMessage(JSON.parse(event.data)); } catch {}
  };
  socket.onclose = () => {
    if (!opened) {
      appendMessage({ type: 'system', text: 'Unable to connect. Check your network and try again.' });
    } else if (!manualClose) {
      appendMessage({ type: 'system', text: 'Connection lost. Select Connect to rejoin.' });
    }
    socket = null;
    setState('idle');
  };
}

connectBtn.addEventListener('click', () => {
  if (socket && socket.readyState === WebSocket.OPEN) {
    manualClose = true;
    socket.close();
    return;
  }
  connect();
});

function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || !socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ username: currentUser, text }));
  messageInput.value = '';
}

sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage();
});