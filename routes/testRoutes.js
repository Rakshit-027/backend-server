const express = require('express');
const router = express.Router();
const NotificationService = require('../services/notificationService');

// Test notification creation
router.post('/test-notification', async (req, res) => {
  try {
    const { recipientPhone, recipientType, title, message } = req.body;
    
    console.log('Test notification request:', req.body);
    
    if (!recipientPhone) {
      return res.status(400).json({ 
        success: false, 
        error: 'recipientPhone is required for test notification' 
      });
    }
    
    const notification = await NotificationService.createNotification({
      recipientPhone: recipientPhone,
      recipientType: recipientType || 'patient',
      type: 'test',
      title: title || 'Test Notification',
      message: message || 'This is a test notification',
      priority: 'medium'
    });
    
    res.json({ 
      success: true, 
      message: 'Test notification created successfully',
      notification: notification
    });
  } catch (error) {
    console.error('Test notification error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Test appointment booking notification flow
router.post('/test-booking-notifications', async (req, res) => {
  try {
    const mockBooking = {
      _id: 'test_booking_id',
      patientPhone: req.body.patientPhone || '+917758960603',
      physioPhone: req.body.physioPhone || '+917758960604',
      date: '2025-09-01',
      time: '10:00',
      charges: 500,
      paymentMethod: 'cash',
      paymentStatus: 'pending'
    };
    
    console.log('Testing booking notifications with mock data:', mockBooking);
    
    await NotificationService.sendAppointmentConfirmation(mockBooking);
    await NotificationService.sendPaymentReminder(mockBooking);
    
    res.json({ 
      success: true, 
      message: 'Test booking notifications sent successfully',
      mockBooking: mockBooking
    });
  } catch (error) {
    console.error('Test booking notifications error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

module.exports = router;
