const express = require('express');
const router = express.Router();
const { protect: auth } = require('../middleware/authMiddleware');
const Booking = require('../models/Booking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const NotificationService = require('../services/notificationService');

// Initiate a reschedule request (from patient or physiotherapist)
router.post('/reschedule-request', auth, async (req, res) => {
  try {
    const { bookingId, newDate, newTime, initiatedBy, reason } = req.body;

    console.log('📋 Reschedule Request Received:', { bookingId, newDate, newTime, initiatedBy, reason });

    if (!bookingId || !newDate || !newTime || !initiatedBy) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: bookingId, newDate, newTime, initiatedBy' 
      });
    }

    // Find the booking
    let booking = await Booking.findById(bookingId);
    let bookingType = 'regular';
    
    if (!booking) {
      booking = await HomeVisitBooking.findById(bookingId);
      bookingType = 'home_visit';
    }
    
    if (!booking) {
      booking = await OnlineBooking.findById(bookingId);
      bookingType = 'online_consultation';
    }

    if (!booking) {
      console.error('❌ Booking not found:', bookingId);
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }

    console.log('✅ Booking found:', { bookingId, bookingType, physioPhone: booking.physioPhone, patientPhone: booking.patientPhone });

    // Validate required phone numbers
    if (!booking.patientPhone || !booking.physioPhone) {
      console.error('❌ Missing phone numbers:', { patientPhone: booking.patientPhone, physioPhone: booking.physioPhone });
      return res.status(400).json({ 
        success: false, 
        error: 'Booking missing required contact information (patientPhone or physioPhone)' 
      });
    }

    // Store previous date/time (all three booking types use bookingDate/timeSlot or date/time)
    const previousDate = (bookingType === 'regular') ? booking.date : booking.bookingDate;
    const previousTime = (bookingType === 'regular') ? booking.time : booking.timeSlot;

    // Update booking with reschedule request
    booking.rescheduleRequest = {
      initiatedBy,
      newDate,
      newTime,
      previousDate,
      previousTime,
      status: 'pending',
      reason: reason || '',
      requestedAt: new Date(),
    };

    // Update status based on who initiated
    if (initiatedBy === 'patient') {
      booking.status = 'reschedule_pending_physio'; // Waiting for physio response
    } else {
      booking.status = 'reschedule_pending_patient'; // Waiting for patient response
    }

    await booking.save();
    console.log('✅ Booking updated with reschedule request');

    // Send notification to the other party
    const recipientPhone = initiatedBy === 'patient' ? booking.physioPhone : booking.patientPhone;
    const recipientType = initiatedBy === 'patient' ? 'physiotherapist' : 'patient';
    const initiatorName = initiatedBy === 'patient' ? booking.patientName : booking.physioName;

    console.log('📧 Sending notification to:', { recipientPhone, recipientType, initiatorName });

    try {
      await NotificationService.createNotification({
        recipientPhone,
        recipientType,
        type: 'reschedule_requested',
        title: 'Reschedule Request',
        message: `${initiatorName} has requested to reschedule the appointment from ${previousDate} at ${previousTime} to ${newDate} at ${newTime}.`,
        relatedId: booking._id.toString(),
        relatedType: 'booking',
        priority: 'high',
        metadata: {
          bookingId: booking._id,
          newDate,
          newTime,
          previousDate,
          previousTime,
          initiatedBy,
        }
      });
      console.log('✅ Notification sent successfully');
    } catch (notifError) {
      console.error('⚠️ Notification error (continuing anyway):', notifError.message);
      // Don't fail the request if notification fails
    }

    console.log(`✅ Reschedule request created by ${initiatedBy} for booking ${bookingId}`);
    res.json({ 
      success: true, 
      message: 'Reschedule request sent successfully',
      booking: booking 
    });

  } catch (error) {
    console.error('❌ Error creating reschedule request:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Respond to a reschedule request (accept or decline)
router.put('/reschedule-request/:bookingId/respond', auth, async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { action, respondedBy } = req.body; // action: 'accept' or 'decline'

    console.log('📋 Reschedule Response Received:', { bookingId, action, respondedBy });

    if (!action || !respondedBy) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: action, respondedBy' 
      });
    }

    // Find the booking
    let booking = await Booking.findById(bookingId);
    let bookingType = 'regular';
    
    if (!booking) {
      booking = await HomeVisitBooking.findById(bookingId);
      bookingType = 'home_visit';
    }
    
    if (!booking) {
      booking = await OnlineBooking.findById(bookingId);
      bookingType = 'online_consultation';
    }

    if (!booking) {
      console.error('❌ Booking not found:', bookingId);
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }

    // Validate required phone numbers
    if (!booking.patientPhone || !booking.physioPhone) {
      console.error('❌ Missing phone numbers:', { patientPhone: booking.patientPhone, physioPhone: booking.physioPhone });
      return res.status(400).json({ 
        success: false, 
        error: 'Booking missing required contact information' 
      });
    }

    if (!booking.rescheduleRequest || booking.rescheduleRequest.status !== 'pending') {
      console.error('❌ No pending reschedule request:', bookingId);
      return res.status(400).json({ 
        success: false, 
        error: 'No pending reschedule request found' 
      });
    }

    const rescheduleReq = booking.rescheduleRequest;

    if (action === 'accept') {
      // Update booking date and time
      if (isHomeVisit) {
        booking.bookingDate = rescheduleReq.newDate;
        booking.timeSlot = rescheduleReq.newTime;
      } else {
        booking.date = rescheduleReq.newDate;
        booking.time = rescheduleReq.newTime;
      }
      
      booking.status = 'confirmed';
      booking.rescheduleRequest.status = 'accepted';
      booking.rescheduleRequest.respondedAt = new Date();

      await booking.save();
      console.log('✅ Booking rescheduled successfully');

      // Notify the initiator
      const recipientPhone = rescheduleReq.initiatedBy === 'patient' ? booking.physioPhone : booking.patientPhone;
      const recipientType = rescheduleReq.initiatedBy === 'patient' ? 'physiotherapist' : 'patient';
      const responderName = respondedBy === 'patient' ? (booking.patientName || 'Patient') : (booking.physioName || 'Physiotherapist');

      console.log('📧 Sending acceptance notification to:', { recipientPhone, recipientType });

      try {
        await NotificationService.createNotification({
          recipientPhone,
          recipientType,
          type: 'reschedule_accepted',
          title: 'Reschedule Accepted',
          message: `${responderName} has accepted your reschedule request. The appointment is now scheduled for ${rescheduleReq.newDate} at ${rescheduleReq.newTime}.`,
          relatedId: booking._id.toString(),
          relatedType: 'booking',
          priority: 'high',
          metadata: {
            bookingId: booking._id,
            newDate: rescheduleReq.newDate,
            newTime: rescheduleReq.newTime,
          }
        });
        console.log('✅ Acceptance notification sent');
      } catch (notifError) {
        console.error('⚠️ Notification error (continuing anyway):', notifError.message);
      }

      console.log(`✅ Reschedule request accepted for booking ${bookingId}`);
      res.json({ 
        success: true, 
        message: 'Reschedule request accepted',
        booking 
      });

    } else if (action === 'decline') {
      // Revert to confirmed status with original date/time
      booking.status = 'confirmed';
      booking.rescheduleRequest.status = 'declined';
      booking.rescheduleRequest.respondedAt = new Date();

      await booking.save();
      console.log('✅ Reschedule request declined');

      // Notify the initiator
      const recipientPhone = rescheduleReq.initiatedBy === 'patient' ? booking.physioPhone : booking.patientPhone;
      const recipientType = rescheduleReq.initiatedBy === 'patient' ? 'physiotherapist' : 'patient';
      const responderName = respondedBy === 'patient' ? (booking.patientName || 'Patient') : (booking.physioName || 'Physiotherapist');

      console.log('📧 Sending decline notification to:', { recipientPhone, recipientType });

      try {
        await NotificationService.createNotification({
          recipientPhone,
          recipientType,
          type: 'reschedule_declined',
          title: 'Reschedule Declined',
          message: `${responderName} has declined your reschedule request. The appointment remains scheduled for ${rescheduleReq.previousDate} at ${rescheduleReq.previousTime}.`,
          relatedId: booking._id.toString(),
          relatedType: 'booking',
          priority: 'high',
          metadata: {
            bookingId: booking._id,
            previousDate: rescheduleReq.previousDate,
            previousTime: rescheduleReq.previousTime,
          }
        });
        console.log('✅ Decline notification sent');
      } catch (notifError) {
        console.error('⚠️ Notification error (continuing anyway):', notifError.message);
      }

      console.log(`✅ Reschedule request declined for booking ${bookingId}`);
      res.json({ 
        success: true, 
        message: 'Reschedule request declined',
        booking 
      });

    } else {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid action. Use "accept" or "decline"' 
      });
    }

  } catch (error) {
    console.error('❌ Error responding to reschedule request:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
