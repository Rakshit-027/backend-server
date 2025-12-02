const express = require('express');
const cors = require('cors');
const connectDB = require('./db/connection');
const path = require('path');
const fs = require('fs');
const app = express();

// Connect Database
connectDB();

// Increase request timeout for file uploads
app.use((req, res, next) => {
  res.setTimeout(300000); // 5 minutes for file uploads
  req.setTimeout(300000);
  next();
});

// Init Middleware
app.use(cors({
	origin: '*',
	methods: ['GET', 'POST', 'PUT', 'DELETE'],
	allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Increase body parser limits for file uploads
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const authRoutes = require('./routes/authRoutes');
const physioRoutes = require('./routes/physioRoutes');
const physioSignupRoutes = require('./routes/physioSignupRoutes');
const physioTimeSlotRoutes = require('./routes/physioTimeSlotRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const patientRoutes = require('./routes/patientRoutes');
const reportRoutes = require('./routes/reportRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const chatRoutes = require('./routes/chatRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const pushNotificationRoutes = require('./routes/pushNotificationRoutes');
const testRoutes = require('./routes/testRoutes');
const doctorDashboardRoutes = require('./routes/doctorDashboardRoutes');
const bookingTypeRoutes = require('./routes/bookingTypeRoutes');
const offlineBookingRoutes = require('./routes/offlineBookingRoutes');
const billRoutes = require('./routes/billRoutes');
const newBillRoutes = require('./routes/newBillRoutes');
const rescheduleRoutes = require('./routes/rescheduleRoutes');
const physioPackageBookingsRoutes = require('./routes/physioPackageBookingsRoutes');
const callRoutes = require('./routes/callRoutes');
const refundRoutes = require('./routes/refundRoutes');
const notificationScheduler = require('./services/notificationScheduler');
const uploadRoutes = require('./routes/uploadRoutes'); // Example S3 upload routes
const fcmRoutes = require('./routes/fcmRoutes'); // FCM Push Notification routes

// Define Routes
console.log('[App] Mounting routes...');
app.use('/api', authRoutes);
console.log('[App] Mounted authRoutes');
app.use('/api/physio', physioSignupRoutes);
app.use('/api/physio', physioTimeSlotRoutes);
app.use('/api/physio', physioRoutes);
app.use('/api/physio', physioPackageBookingsRoutes);  // Package bookings management
app.use('/', appointmentRoutes);  // Mount at root for public pages
app.use('/api', appointmentRoutes);  // Keep API routes as well
// Also mount appointment routes under /api/appointments for legacy clients
app.use('/api/appointments', appointmentRoutes);
app.use('/api', adminRoutes);
console.log('[App] Mounted adminRoutes at /api');
app.use('/api', patientRoutes);
app.use('/api', reportRoutes);
app.use('/api', reviewRoutes);
app.use('/api', notificationRoutes);
app.use('/api/doctor', doctorDashboardRoutes);
app.use('/api/push', pushNotificationRoutes);
app.use('/api/test', testRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/call', callRoutes);
app.use('/api/bookings', bookingTypeRoutes);
// Expose active-package endpoint for legacy frontend calls
const bookingTypeController = require('./controllers/bookingTypeController');
app.get('/api/active-package/:phoneNumber', bookingTypeController.getActivePackage);
app.post('/api/active-package', bookingTypeController.createActivePackage);
app.delete('/api/active-package/:phoneNumber', bookingTypeController.deactivateActivePackage);
app.use('/api', offlineBookingRoutes);
app.use('/api/bills', newBillRoutes);  // New Bill model routes (MUST be first)
app.use('/api/bills', billRoutes);  // Legacy routes (for backward compatibility)
app.use('/api', rescheduleRoutes);
app.use('/api', refundRoutes);  // Refund management routes
app.use('/api/upload', uploadRoutes);  // Example S3 upload endpoints
app.use('/api', fcmRoutes);  // FCM Push Notification routes (device-token, notify)

// Development routes
const devRoutes = require('./routes/devRoutes');
app.use('/api/dev', devRoutes);
console.log('[App] All routes mounted successfully');
// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use('/api/uploads', express.static(path.join(__dirname, "uploads"))); // Serve uploads at /api/uploads too
// app.use('/api/doctor', require('./routes/doctorRoutes')); // Commented out - merged into doctorDashboardRoutes
app.use('/uploads', express.static('uploads'));

// Ensure medical-reports directory exists
const reportsDir = path.join(__dirname, 'uploads/medical-reports');
if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}


const errorHandler = require('./middleware/errorMiddleware');

// Start notification scheduler
notificationScheduler.start();

// Error handling middleware
app.use(errorHandler);

module.exports = app;