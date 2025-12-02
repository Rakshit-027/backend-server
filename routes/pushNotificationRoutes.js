const express = require('express');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
const router = express.Router();

// Update push token for patient
router.post('/patient/push-token', async (req, res) => {
  try {
    const { phoneNumber, pushToken } = req.body;
    
    if (!phoneNumber || !pushToken) {
      return res.status(400).json({
        success: false,
        error: 'Phone number and push token are required'
      });
    }

    const patient = await Patient.findOneAndUpdate(
      { phoneNumber },
      { pushToken, lastActive: new Date() },
      { new: true, upsert: false }
    );

    if (!patient) {
      return res.status(404).json({
        success: false,
        error: 'Patient not found'
      });
    }

    console.log(`Updated push token for patient: ${phoneNumber}`);
    res.json({
      success: true,
      message: 'Push token updated successfully'
    });
  } catch (error) {
    console.error('Error updating patient push token:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Update push token for physiotherapist
router.post('/physiotherapist/push-token', async (req, res) => {
  try {
    const { phoneNumber, pushToken } = req.body;
    
    if (!phoneNumber || !pushToken) {
      return res.status(400).json({
        success: false,
        error: 'Phone number and push token are required'
      });
    }

    const physio = await Physiotherapist.findOneAndUpdate(
      { phoneNumber },
      { pushToken, lastActive: new Date() },
      { new: true, upsert: false }
    );

    if (!physio) {
      return res.status(404).json({
        success: false,
        error: 'Physiotherapist not found'
      });
    }

    console.log(`Updated push token for physiotherapist: ${phoneNumber}`);
    res.json({
      success: true,
      message: 'Push token updated successfully'
    });
  } catch (error) {
    console.error('Error updating physiotherapist push token:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Update notification preferences
router.post('/preferences', async (req, res) => {
  try {
    const { phoneNumber, userType, preferences } = req.body;
    
    if (!phoneNumber || !userType || !preferences) {
      return res.status(400).json({
        success: false,
        error: 'Phone number, user type, and preferences are required'
      });
    }

    let user;
    if (userType === 'patient') {
      user = await Patient.findOneAndUpdate(
        { phoneNumber },
        { notificationPreferences: preferences },
        { new: true }
      );
    } else if (userType === 'physiotherapist') {
      user = await Physiotherapist.findOneAndUpdate(
        { phoneNumber },
        { notificationPreferences: preferences },
        { new: true }
      );
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    res.json({
      success: true,
      message: 'Notification preferences updated successfully',
      preferences: user.notificationPreferences
    });
  } catch (error) {
    console.error('Error updating notification preferences:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Test push notification endpoint
router.post('/test-push', async (req, res) => {
  try {
    const { phoneNumber, userType, title, message } = req.body;
    
    if (!phoneNumber || !userType) {
      return res.status(400).json({
        success: false,
        error: 'Phone number and user type are required'
      });
    }

    const NotificationService = require('../services/notificationService');
    
    await NotificationService.createNotification({
      recipientPhone: phoneNumber,
      recipientType: userType,
      type: 'test_notification',
      title: title || 'Test Notification',
      message: message || 'This is a test push notification from PhysioPhy!',
      priority: 'medium',
      channels: { push: true, sms: false, email: false }
    });

    res.json({
      success: true,
      message: 'Test push notification sent successfully'
    });
  } catch (error) {
    console.error('Error sending test push notification:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;
