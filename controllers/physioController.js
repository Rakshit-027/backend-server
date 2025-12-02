const Booking = require('../models/Booking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
const Session = require('../models/Session');
const Bill = require('../models/Bill');
const notificationService = require('../services/notificationService');

// Save physiotherapist progress for a completed appointment
exports.saveProgress = async (req, res) => {
  try {
    const { appointmentId, assessment, treatment, paymentConfirmed, paymentMethod, followUpRequired, followUpNotes, physiotherapistRemarks, sessionDate } = req.body;
    
    console.log('saveProgress called with:', { appointmentId, assessment, treatment, paymentConfirmed, paymentMethod, followUpRequired, followUpNotes, sessionDate });
    
    if (!appointmentId || !assessment || !treatment || !paymentConfirmed) {
      return res.status(400).json({ message: 'Missing required fields.' });
    }

    // Try to find the booking across all booking models
    let booking = await Booking.findById(appointmentId);
    let isHomeVisit = false;
    let isOnline = false;
    let isOffline = false;
    if (!booking) {
      booking = await HomeVisitBooking.findById(appointmentId);
      if (booking) isHomeVisit = true;
    }
    if (!booking) {
      const OnlineBooking = require('../models/OnlineBooking');
      booking = await OnlineBooking.findById(appointmentId);
      if (booking) isOnline = true;
    }
    if (!booking) {
      const OfflineBooking = require('../models/OfflineBooking');
      booking = await OfflineBooking.findById(appointmentId);
      if (booking) isOffline = true;
      if (!booking) {
        const OfflineAppointment = require('../models/OfflineAppointment');
        booking = await OfflineAppointment.findById(appointmentId);
        if (booking) isOffline = true;
      }
    }
    
    if (!booking) {
      console.log('❌ Appointment not found with ID:', appointmentId);
      return res.status(404).json({ message: 'Appointment not found.' });
    }
    
    console.log(`📝 Saving progress for ${isHomeVisit ? 'home visit' : (isOnline ? 'online' : (isOffline ? 'offline' : 'legacy'))} appointment`);

    // Authorize: ensure the physiotherapist is the assigned one when token provided
    const physioPhoneFromToken = req.user?.phoneNumber || req.user?.phone;
    if (physioPhoneFromToken && booking.physioPhone && physioPhoneFromToken !== booking.physioPhone) {
      console.warn('Unauthorized attempt to save progress by', physioPhoneFromToken, ', booking physioPhone:', booking.physioPhone);
      return res.status(403).json({ message: 'Unauthorized: You are not the assigned physiotherapist for this booking' });
    }

    // Find the patient by phone number
    const patient = await Patient.findOne({ phoneNumber: booking.patientPhone });
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found.' });
    }

    // Create a new Session document
    const session = new Session({
      patientId: patient._id,
      date: new Date().toISOString(),
      notes: `Assessment: ${assessment}\n\nTreatment: ${treatment}`,
      therapistComments: physiotherapistRemarks || followUpNotes || '',
      exercises: '',
      milestones: followUpRequired ? 'Follow-up required' : 'Session complete'
    });
    await session.save();

    // Add session reference to patient's progress
    if (!patient.progress) patient.progress = { sessions: [] };
    patient.progress.sessions.push(session._id);
    await patient.save();

    // Add a progress form to the booking document for quick access in the UI
    booking.progressForm = booking.progressForm || {};
    booking.progressForm.treatmentSummary = treatment;
    booking.progressForm.progressNotes = assessment;
    booking.progressForm.exercisesRecommended = req.body.exercisesRecommended || '';
    booking.progressForm.nextSteps = req.body.nextSteps || followUpNotes || '';
    booking.progressForm.outcomeAssessment = req.body.outcomeAssessment || '';
    booking.progressForm.physiotherapistRemarks = physiotherapistRemarks || '';
    booking.progressForm.completedAt = new Date();
    booking.progressForm.completedBy = req.user?.phoneNumber || booking.physioPhone || '';

    // Track per-session completion for packages
    if (sessionDate) {
      if (!booking.completedSessions) booking.completedSessions = [];
      // Check if this session date is already marked complete
      const alreadyCompleted = booking.completedSessions.find(cs => {
        const csDate = new Date(cs.completedDate).toISOString().split('T')[0];
        const reqDate = new Date(sessionDate).toISOString().split('T')[0];
        return csDate === reqDate;
      });
      if (!alreadyCompleted) {
        booking.completedSessions.push({
          sessionNumber: booking.completedSessions.length + 1,
          completedDate: new Date(sessionDate),
          feedback: assessment
        });
        console.log(`📅 Added session completion for date: ${sessionDate}`);
      }
      
      // If this is a child booking (has parentPackageBookingId), also update parent's completedSessions
      if (booking.parentPackageBookingId) {
        try {
          const parent = await Booking.findById(booking.parentPackageBookingId);
          if (parent) {
            if (!parent.completedSessions) parent.completedSessions = [];
            const parentAlreadyHasDate = parent.completedSessions.find(cs => {
              const csDate = new Date(cs.completedDate).toISOString().split('T')[0];
              const reqDate = new Date(sessionDate).toISOString().split('T')[0];
              return csDate === reqDate;
            });
            if (!parentAlreadyHasDate) {
              parent.completedSessions.push({
                sessionNumber: parent.completedSessions.length + 1,
                completedDate: new Date(sessionDate),
                feedback: assessment,
                childBookingId: booking._id
              });
              await parent.save();
              console.log(`📅 Updated parent booking completedSessions for date: ${sessionDate}`);
            }
          }
        } catch (parentErr) {
          console.error('Error updating parent booking completedSessions:', parentErr);
        }
      }
    }

    // Mark appointment as completed with payment information
    booking.status = 'completed';
    booking.paymentStatus = isHomeVisit ? 'paid' : 'done';
    booking.paymentMethod = paymentMethod || 'cash';
    await booking.save();

    // If cash payment was confirmed, generate a bill
    console.log('Payment info at completion: paymentConfirmed:', paymentConfirmed, 'paymentMethod:', paymentMethod, 'booking.paymentMethod:', booking.paymentMethod, 'booking.paymentStatus:', booking.paymentStatus);
    // Create bill if: (payment confirmed by physio OR booking already marked as paid) AND payment method is cash
    if ((paymentConfirmed || booking.paymentStatus === 'done' || booking.paymentStatus === 'paid') && (paymentMethod === 'cash' || booking.paymentMethod === 'cash')) {
      try {
        console.log('💰 Generating bill for cash payment...');
        
        // Calculate amounts (no GST for cash payments)
        const amount = Number(booking.charges || booking.estimatedAmount || booking.consultationFee || 500) || 500;
        const tax = 0; // No GST for cash payments
        const totalAmount = amount;
        
        // Determine appointment date and time (safe formatting)
        const safeDateStr = (d) => {
          if (!d) return null;
          try {
            if (typeof d === 'string') {
              if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
              if (d.includes('T')) return new Date(d).toISOString().split('T')[0];
              const dt = new Date(d);
              if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
              return null;
            }
            const dt = new Date(d);
            if (isNaN(dt.getTime())) return null;
            return dt.toISOString().split('T')[0];
          } catch (err) {
            return null;
          }
        };
        const appointmentDate = isHomeVisit ? (safeDateStr(booking.bookingDate) || safeDateStr(booking.date) || new Date().toISOString().split('T')[0]) : (safeDateStr(booking.date) || new Date().toISOString().split('T')[0]);
        const appointmentTime = isHomeVisit ? (booking.timeSlot || booking.time || '00:00') : (booking.time || booking.timeSlot || '00:00');
        
        // Create bill document
        const normalizedPhone = (booking.patientPhone || '').toString().replace(/[^0-9]/g, '').slice(-10);
        const bill = new Bill({
          billNumber: `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
          bookingId: booking._id,
          patientPhone: booking.patientPhone,
          patientPhoneNormalized: normalizedPhone,
          patientName: booking.patientName,
          physioPhone: booking.physioPhone,
          physioName: booking.physioName,
          physioId: booking.physioId || null,
          appointmentDate: appointmentDate,
          appointmentTime: appointmentTime,
          serviceType: booking.bookingType || booking.serviceType || 'consultation',
          duration: booking.duration || 30,
          problemDescription: booking.problemDescription || '',
          amount: amount,
          tax: tax,
          taxRate: 0,
          totalAmount: totalAmount,
          currency: 'INR',
          packageType: booking.packageType || 'perConsultation',
          numberOfSessions: booking.numberOfSessions || 1,
          paymentMethod: 'cash',
          paymentStatus: 'done',
          status: 'issued',
          invoiceDate: new Date().toISOString().split('T')[0],
          billData: {
            invoiceNumber: `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
            invoiceDate: new Date().toISOString().split('T')[0],
            paymentMethod: 'cash',
            description: `Physiotherapy Session - ${booking.bookingType || booking.serviceType || 'consultation'}`,
            subtotal: amount,
            taxAmount: tax,
            totalAmount: totalAmount,
          }
        });
        
        console.log('📘 Bill object to be saved', JSON.stringify({
          billNumber: bill.billNumber,
          bookingId: bill.bookingId,
          patientPhone: bill.patientPhone,
          physioPhone: bill.physioPhone,
          appointmentDate: bill.appointmentDate,
          amount: bill.amount,
          totalAmount: bill.totalAmount,
        }));
        await bill.save();
        console.log('✅ Bill created for cash payment:', bill.billNumber);
        
        // Also store bill info in booking for reference
        booking.billId = bill._id.toString();
        booking.billNumber = bill.billNumber;
        booking.billGeneratedAt = new Date();
        booking.billData = bill.billData;
        await booking.save();
        console.log('✅ Bill information stored in booking document');
      } catch (billError) {
        console.error('❌ Error generating bill for cash payment:', billError.message || billError);
        console.error('❌ Bill save stack:', billError.stack || 'no stack');
        // Continue with appointment completion even if bill generation fails
      }
    }

    // Send notification to patient to rate/review physiotherapist
    try {
      const physioName = booking.physioName || 'the physiotherapist';
      await notificationService.createNotification({
        recipientPhone: patient.phoneNumber,
        recipientType: 'patient',
        type: 'appointment_completed_with_payment',
        title: 'Appointment Completed',
        message: `Your appointment with ${physioName} is completed and payment has been received. Please rate and review your experience!`,
        relatedId: booking._id,
        relatedType: 'booking',
        priority: 'high',
        channels: { push: true, sms: false, email: false },
        metadata: {
          physioPhone: booking.physioPhone,
          physioName: physioName,
          allowReview: true,
          bookingType: isHomeVisit ? 'home_visit' : 'regular'
        }
      });
    } catch (notifyErr) {
      console.error('Error sending notification to patient:', notifyErr);
    }
    
    console.log('✅ Progress saved and appointment completed');
    res.status(200).json({ message: 'Progress saved and appointment completed.' });
  } catch (error) {
    console.error('Error saving physio progress:', error);
    res.status(500).json({ message: 'Internal server error.', error: error.message });
  }
};
