const express = require('express');
const router = express.Router();
const NotificationService = require('../services/notificationService');

// Get notifications for a user
router.get('/notifications/:phoneNumber', async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    const { limit = 50, page = 1 } = req.query;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const notifications = await NotificationService.getNotifications(
      phoneNumber, 
      parseInt(limit), 
      skip
    );
    
    res.json({ success: true, notifications });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get unread notification count
router.get('/notifications/:phoneNumber/unread-count', async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    
    // Validate phone number
    if (!phoneNumber || phoneNumber === 'undefined' || phoneNumber === 'null') {
      console.warn('Invalid phone number provided for unread count:', phoneNumber);
      return res.json({ success: true, count: 0 });
    }
    
    console.log('Getting unread count for phone number:', phoneNumber);
    const count = await NotificationService.getUnreadCount(phoneNumber);
    res.json({ success: true, count });
  } catch (error) {
    console.error('Error getting unread count:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark notification as read
router.put('/notifications/:notificationId/read', async (req, res) => {
  try {
    const { notificationId } = req.params;
    const { phoneNumber } = req.body;
    
    if (!phoneNumber) {
      return res.status(400).json({ success: false, error: 'Phone number is required' });
    }
    
    const notification = await NotificationService.markAsRead(notificationId, phoneNumber);
    
    if (!notification) {
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }
    
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark all notifications as read
router.put('/notifications/:phoneNumber/read-all', async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    const result = await NotificationService.markAllAsRead(phoneNumber);
    res.json({ success: true, modifiedCount: result.modifiedCount });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create a manual notification (for testing or admin use)
router.post('/notifications', async (req, res) => {
  try {
    const {
      recipientPhone,
      recipientType,
      type,
      title,
      message,
      priority = 'medium'
    } = req.body;
    
    if (!recipientPhone || !recipientType || !type || !title || !message) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: recipientPhone, recipientType, type, title, message' 
      });
    }
    
    const notification = await NotificationService.createNotification({
      recipientPhone,
      recipientType,
      type,
      title,
      message,
      priority
    });
    
    res.status(201).json({ success: true, notification });
  } catch (error) {
    console.error('Error creating notification:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Test endpoint to trigger appointment reminders (for development)
router.post('/notifications/test/appointment-reminder', async (req, res) => {
  try {
    const { bookingId } = req.body;
    
    if (!bookingId) {
      return res.status(400).json({ success: false, error: 'Booking ID is required' });
    }
    
    const Booking = require('../models/Booking');
    const booking = await Booking.findById(bookingId);
    
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }
    
    await NotificationService.sendAppointmentReminder(booking, 1); // 1 hour before
    res.json({ success: true, message: 'Test reminder sent' });
  } catch (error) {
    console.error('Error sending test reminder:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
