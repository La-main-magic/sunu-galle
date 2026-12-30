require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { randomBytes } = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = Number(process.env.PORT || 3000);
const rooms = new Map();
const ROOM_TTL = Math.max(30, Number(process.env.ROOM_TTL_MINUTES || 240)) * 60 * 1000;

app.use(express.json({ limit: "20kb" }));

// Les fichiers restent tous à la racine du projet, sans dossier public.
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/style.css", (_req, res) => res.sendFile(path.join(__dirname, "style.css")));
app.get("/app.js", (_req, res) => res.sendFile(path.join(__dirname, "app.js")));

function newCode() { return randomBytes(4).toString("hex").slice(0, 6).toUpperCase(); }
function cleanName(value) {
  return String(value || "Invité").trim().replace(/[<>]/g, "").slice(0, 24) || "Invité";
}
function getRoom(id) {
  const room = rooms.get(String(id || "").toUpperCase());
  if (!room) return null;
  if (Date.now() - room.lastActivity > ROOM_TTL) { rooms.delete(room.id); return null; }
  return room;
}
function participants(room) {
  return [...room.members.values()].map(m => ({ name: m.name, isHost: m.isHost }));
}
function touch(room) { room.lastActivity = Date.now(); }

app.get("/api/health", (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.post("/api/rooms", (_req, res) => {
  let id = newCode();
  while (rooms.has(id)) id = newCode();
  const room = {
    id, jitsiRoom: `CineSalonBC${randomBytes(18).toString("hex")}`, createdAt: Date.now(), lastActivity: Date.now(),
    members: new Map(), hostSocketId: null, messages: []
  };
  rooms.set(id, room);
  res.status(201).json({ room: { id: room.id, createdAt: room.createdAt } });
});
app.get("/api/rooms/:id", (req, res) => {
  const room = getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: "Salon introuvable ou expiré." });
  touch(room);
  res.json({ room: { id: room.id, participants: room.members.size } });
});

io.on("connection", socket => {
  socket.on("room:join", ({ roomId, name } = {}, ack = () => {}) => {
    const room = getRoom(roomId);
    if (!room) return ack({ ok: false, error: "Salon introuvable ou expiré." });
    const username = cleanName(name);
    const isHost = !room.hostSocketId;
    if (isHost) room.hostSocketId = socket.id;
    room.members.set(socket.id, { name: username, isHost });
    touch(room);
    socket.join(room.id);
    socket.data.roomId = room.id;
    socket.data.name = username;
    socket.data.isHost = isHost;
    ack({ ok: true, isHost, jitsiRoom: room.jitsiRoom, messages: room.messages.slice(-60) });
    io.to(room.id).emit("room:participants", participants(room));
    io.to(room.id).emit("room:notice", `${username} a rejoint le salon.`);
  });

  socket.on("chat:send", ({ text } = {}) => {
    const room = getRoom(socket.data.roomId);
    const message = String(text || "").trim().slice(0, 500);
    if (!room || !message) return;
    const item = { id: randomBytes(5).toString("hex"), name: socket.data.name, text: message, at: Date.now() };
    room.messages.push(item);
    room.messages = room.messages.slice(-100);
    touch(room);
    io.to(room.id).emit("chat:message", item);
  });

  socket.on("disconnect", () => {
    const room = getRoom(socket.data.roomId);
    if (!room) return;
    const member = room.members.get(socket.id);
    room.members.delete(socket.id);
    if (room.hostSocketId === socket.id) {
      room.hostSocketId = room.members.keys().next().value || null;
      if (room.hostSocketId) {
        const nextHost = room.members.get(room.hostSocketId);
        nextHost.isHost = true;
        const nextSocket = io.sockets.sockets.get(room.hostSocketId);
        if (nextSocket) nextSocket.data.isHost = true;
        io.to(room.hostSocketId).emit("room:host-changed", { isHost: true });
        io.to(room.id).emit("room:notice", `${nextHost.name} est maintenant hôte.`);
      }
    }
    io.to(room.id).emit("room:participants", participants(room));
    if (member) io.to(room.id).emit("room:notice", `${member.name} a quitté le salon.`);
    touch(room);
  });
});

const cleanup = setInterval(() => {
  for (const [id, room] of rooms) {
    if (Date.now() - room.lastActivity > ROOM_TTL) rooms.delete(id);
  }
}, 60_000);
cleanup.unref();

server.listen(PORT, "0.0.0.0", () => console.log(`Ciné-Salon 2.0 lancé sur le port ${PORT}`));
