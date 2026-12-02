import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIME_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
};

const server = http.createServer((req, res) => {
  const urlPath = new URL(req.url, "http://localhost").pathname;
  const fileName = urlPath === "/" ? "index.html" : path.basename(urlPath);
  const ext = path.extname(fileName);

  fs.readFile(path.join(__dirname, "public", fileName), (err, data) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500, {
        "Content-Type": "text/plain",
      });
      res.end(err.code === "ENOENT" ? "Not found" : "Error reading the file");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "text/plain" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });

const broadcast = (message) => {
  const payload = JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
};

wss.on("connection", (socket, req) => {
  const username = new URL(req.url, "http://localhost").searchParams.get(
    "username",
  );
  broadcast({ type: "system", text: `${username} joined` });

  socket.on("message", (data) => {
    try {
      const { username, text } = JSON.parse(data.toString());
      broadcast({ type: "chat", username, text });
    } catch {
      // ignore malformed JSON
    }
  });

  socket.on("close", () => {
    broadcast({ type: "system", text: `${username} left` });
  });
});

const PORT = 3001;

server.listen(PORT, () => {
  console.log(`Chat server running at http://localhost:${PORT}`);
});