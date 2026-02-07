const express = require('express');
const { createServer } = require('node:http');
const { Server } = require('socket.io');
const session = require('express-session');
const path = require('path');
const mongoose = require('mongoose');
const Message = require('./models/Message'); // import model

const app = express();
const server = createServer(app);
const io = new Server(server);

// Connect MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/chatApp')
.then(() => console.log('✅ MongoDB connected'))
.catch(err => console.log('❌ MongoDB connection error:', err));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');

// Sessions
app.use(
  session({
    secret: 'supersecretkey',
    resave: false,
    saveUninitialized: true,
  })
);

// Routes
app.get('/', (req, res) => {
  if (req.session.username) {
    res.redirect('/chat');
  } else {
    res.render('login');
  }
});

app.post('/login', (req, res) => {
  const { username } = req.body;
  if (username.trim() === '') return res.redirect('/');
  req.session.username = username;
  res.redirect('/chat');
});

app.get('/chat', (req, res) => {
  if (!req.session.username) return res.redirect('/');
  res.render('chat', { username: req.session.username });
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// ✅ Socket.IO with MongoDB
io.on('connection', async (socket) => {
  console.log('🟢 User connected:', socket.id);

  // Load last 50 messages when a new user connects
  const messages = await Message.find().sort({ createdAt: 1 }).limit(50);
  socket.emit('load messages', messages);

  // When a user joins
  socket.on('join', (username) => {
    socket.username = username;
    io.emit('user joined', `${username} joined the chat`);
  });

  // When a message is sent
  socket.on('chat message', async (msg) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Save message to MongoDB
    const message = new Message({ username: socket.username, msg, time });
    await message.save();

    io.emit('chat message', { username: socket.username, msg, time });
  });

  // Typing events
  socket.on('typing', () => {
    socket.broadcast.emit('typing', socket.username);
  });

  socket.on('stop typing', () => {
    socket.broadcast.emit('stop typing');
  });

  // When a user disconnects
  socket.on('disconnect', () => {
    if (socket.username) io.emit('user left', `${socket.username} left the chat`);
  });
});

// Start server
server.listen(3000, () => {
  console.log('✅ Server running at http://localhost:3000');
});
