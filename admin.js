const express = require('express');
const admin = require('firebase-admin');
const app = express();
app.use(express.json());
app.use(express.static('public')); // Serve static files (HTML/CSS)

const db = admin.firestore();

// Middleware to protect admin routes (simplified, use proper auth in production)
const checkAdmin = (req, res, next) => {
  // Add proper admin authentication (e.g., Firebase Auth or custom token)
  next();
};

// Get all physiotherapists
app.get('/api/admin/physiotherapists', checkAdmin, async (req, res) => {
  const snapshot = await db.collection('users').where('role', '==', 'physiotherapist').get();
  const physios = [];
  snapshot.forEach(doc => physios.push({ phoneNumber: doc.id, ...doc.data() }));
  res.json(physios);
});

// Get all bookings
app.get('/api/admin/bookings', checkAdmin, async (req, res) => {
  const snapshot = await db.collection('bookings').get();
  const bookings = [];
  snapshot.forEach(doc => bookings.push({ id: doc.id, ...doc.data() }));
  res.json(bookings);
});

// Approve/Reject physiotherapist
app.post('/api/admin/verify-physio', checkAdmin, async (req, res) => {
  const { phoneNumber, status } = req.body;
  await db.collection('users').doc(phoneNumber).update({ status });
  res.json({ success: true });
});

app.listen(3001, () => console.log('Admin server running on port 3001'));