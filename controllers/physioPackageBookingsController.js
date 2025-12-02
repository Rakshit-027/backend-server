/**
 * Physiotherapist Package Bookings Controller
 * Handles all package booking queries and management for physiotherapists
 */

const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const Physiotherapist = require('../models/Physiotherapist');
const appointmentReminderService = require('../services/appointmentReminderService');

/**
 * Get all package bookings for a physiotherapist
 * Supports filtering by status, package type, and date range
 */
exports.getPhysioPackageBookings = async (req, res) => {
  try {
    const { physioPhone } = req.params;
    const { status, packageType, startDate, endDate, sortBy = 'bookingDate' } = req.query;

    console.log('📦 Fetching package bookings for physio:', physioPhone);

    // Build filter query
    const filter = {
      physioPhone: physioPhone,
      packageType: { $ne: 'perConsultation' }, // Only multi-day packages
    };

    // Add optional filters
    if (status) {
      filter.status = status;
    }

    if (packageType && packageType !== 'all') {
      filter.packageType = packageType;
    }

    // Date range filter
    if (startDate || endDate) {
      filter.bookingDate = {};
      if (startDate) {
        filter.bookingDate.$gte = new Date(startDate);
      }
      if (endDate) {
        filter.bookingDate.$lte = new Date(endDate);
      }
    }

    // Fetch bookings with proper sorting
    let query = HomeVisitBooking.find(filter);

    // Apply sorting
    switch (sortBy) {
      case 'bookingDate':
        query = query.sort({ bookingDate: -1 });
        break;
      case 'status':
        query = query.sort({ status: 1 });
        break;
      case 'endDate':
        query = query.sort({ 'packageDetails.endDate': -1 });
        break;
      default:
        query = query.sort({ bookingDate: -1 });
    }

    const bookings = await query.exec();

    console.log(`✅ Found ${bookings.length} package bookings`);

    // Enrich bookings with session status
    const enrichedBookings = bookings.map((booking) => {
      const daysRemaining = booking.packageDetails?.endDate
        ? Math.ceil((new Date(booking.packageDetails.endDate) - new Date()) / (1000 * 60 * 60 * 24))
        : 0;

      const isExpired = daysRemaining < 0;
      const isAboutToExpire = daysRemaining > 0 && daysRemaining <= 3;

      return {
        _id: booking._id,
        patientName: booking.patientName,
        patientPhone: booking.patientPhone,
        bookingDate: booking.bookingDate,
        timeSlot: booking.timeSlot,
        packageType: booking.packageType,
        packageDetails: {
          ...booking.packageDetails?.toObject?.() || booking.packageDetails,
          sessionsCompleted: booking.packageDetails?.sessionsCompleted || 0,
          sessionsRemaining: booking.packageDetails?.sessionsRemaining || 0,
          packageDuration: booking.packageDetails?.packageDuration,
          startDate: booking.packageDetails?.startDate,
          endDate: booking.packageDetails?.endDate,
          daysRemaining,
          isExpired,
          isAboutToExpire,
        },
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        totalCharges: booking.totalAmount,
        completedSessions: booking.completedSessions || [],
      };
    });

    res.json({
      success: true,
      data: {
        total: enrichedBookings.length,
        bookings: enrichedBookings,
        filters: { status, packageType, startDate, endDate },
      },
    });
  } catch (error) {
    console.error('Error fetching package bookings:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Get package booking statistics for dashboard
 */
exports.getPackageBookingStats = async (req, res) => {
  try {
    const { physioPhone } = req.params;

    console.log('📊 Calculating package booking stats for:', physioPhone);

    const bookings = await HomeVisitBooking.find({
      physioPhone: physioPhone,
      packageType: { $ne: 'perConsultation' },
    });

    // Calculate statistics
    const stats = {
      total: bookings.length,
      byStatus: {
        pending: bookings.filter((b) => b.status === 'pending').length,
        confirmed: bookings.filter((b) => b.status === 'confirmed').length,
        completed: bookings.filter((b) => b.status === 'completed').length,
        cancelled: bookings.filter((b) => b.status === 'cancelled').length,
      },
      byPackageType: {
        sevenDays: bookings.filter((b) => b.packageType === 'sevenDays').length,
        fourteenDays: bookings.filter((b) => b.packageType === 'fourteenDays').length,
        twentyFiveDays: bookings.filter((b) => b.packageType === 'twentyFiveDays').length,
      },
      revenue: {
        total: bookings.reduce((sum, b) => sum + (b.totalAmount || 0), 0),
        byCurrency: 'INR',
      },
      sessionsStatus: {
        upcomingToday: bookings.filter(
          (b) =>
            new Date(b.bookingDate).toDateString() === new Date().toDateString() &&
            b.status === 'confirmed'
        ).length,
        aboutToExpire: bookings.filter((b) => {
          const daysRemaining = Math.ceil(
            (new Date(b.packageDetails?.endDate) - new Date()) / (1000 * 60 * 60 * 24)
          );
          return daysRemaining > 0 && daysRemaining <= 3;
        }).length,
        expiringSoon: bookings.filter((b) => {
          const daysRemaining = Math.ceil(
            (new Date(b.packageDetails?.endDate) - new Date()) / (1000 * 60 * 60 * 24)
          );
          return daysRemaining <= 0;
        }).length,
      },
    };

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error calculating stats:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Update package booking session count
 * Called when physiotherapist completes a session within a package
 */
exports.completePackageSession = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { feedback } = req.body;

    console.log('✅ Completing package session for booking:', bookingId);

    const booking = await HomeVisitBooking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    if (booking.packageType === 'perConsultation') {
      return res.status(400).json({
        success: false,
        error: 'Single consultation bookings do not support session tracking',
      });
    }

    // Update session count
    const sessionNumber = (booking.packageDetails?.sessionsCompleted || 0) + 1;
    const totalSessions = booking.packageDetails?.numberOfSessions || 7;

    booking.packageDetails.sessionsCompleted = sessionNumber;
    booking.packageDetails.sessionsRemaining = Math.max(0, totalSessions - sessionNumber);

    // Add completed session record
    if (!booking.completedSessions) {
      booking.completedSessions = [];
    }

    booking.completedSessions.push({
      sessionNumber,
      completedDate: new Date(),
      feedback: feedback || '',
    });

    // Mark as completed if all sessions done
    if (sessionNumber >= totalSessions) {
      booking.status = 'completed';
      console.log('🎉 Package completed - all sessions done');
    }

    await booking.save();

    res.json({
      success: true,
      data: {
        sessionNumber,
        sessionsCompleted: booking.packageDetails.sessionsCompleted,
        sessionsRemaining: booking.packageDetails.sessionsRemaining,
        bookingStatus: booking.status,
        message: sessionNumber >= totalSessions ? 'Package completed!' : 'Session recorded',
      },
    });
  } catch (error) {
    console.error('Error completing session:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Get detailed view of a specific package booking
 */
exports.getPackageBookingDetails = async (req, res) => {
  try {
    const { bookingId } = req.params;

    console.log('🔍 Fetching package booking details:', bookingId);

    const booking = await HomeVisitBooking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    if (booking.packageType === 'perConsultation') {
      return res.status(400).json({
        success: false,
        error: 'Not a package booking',
      });
    }

    // Calculate package status
    const endDate = new Date(booking.packageDetails?.endDate);
    const daysRemaining = Math.ceil((endDate - new Date()) / (1000 * 60 * 60 * 24));
    const isExpired = daysRemaining < 0;
    const completionPercentage = (
      ((booking.packageDetails?.sessionsCompleted || 0) /
        (booking.packageDetails?.numberOfSessions || 1)) *
      100
    ).toFixed(0);

    res.json({
      success: true,
      data: {
        bookingId: booking._id,
        patientInfo: {
          name: booking.patientName,
          phone: booking.patientPhone,
          address: booking.patientAddress,
        },
        packageInfo: {
          type: booking.packageType,
          startDate: booking.packageDetails?.startDate,
          endDate: booking.packageDetails?.endDate,
          daysRemaining,
          isExpired,
          totalSessions: booking.packageDetails?.numberOfSessions || 0,
          sessionsCompleted: booking.packageDetails?.sessionsCompleted || 0,
          sessionsRemaining: booking.packageDetails?.sessionsRemaining || 0,
          completionPercentage,
        },
        pricing: {
          basePrice: booking.packageDetails?.basePrice,
          tax: booking.packageDetails?.tax,
          totalCharges: booking.totalAmount,
          paymentStatus: booking.paymentStatus,
        },
        firstSessionDetails: {
          date: booking.bookingDate,
          timeSlot: booking.timeSlot,
        },
        completedSessions: booking.completedSessions || [],
        status: booking.status,
        notes: booking.notes,
      },
    });
  } catch (error) {
    console.error('Error fetching booking details:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Update booking notes
 */
exports.updateBookingNotes = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { notes } = req.body;

    console.log('📝 Updating notes for booking:', bookingId);

    const booking = await HomeVisitBooking.findByIdAndUpdate(
      bookingId,
      { notes },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    res.json({
      success: true,
      data: {
        bookingId: booking._id,
        notes: booking.notes,
      },
    });
  } catch (error) {
    console.error('Error updating notes:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Accept a package booking and create time slots for all days
 * PUT /api/physio/package-booking/:bookingId/accept
 * Body: {
 *   packageType: 'sevenDays' | 'fourteenDays' | 'twentyFiveDays',
 *   numberOfSessions: number,
 *   timeSlots: [{ date: 'YYYY-MM-DD', timeSlot: '10:00 AM' }, ...]
 * }
 */
exports.acceptPackageBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { packageType, numberOfSessions, timeSlots } = req.body;

    console.log('📦 Accepting package booking:', {
      bookingId,
      packageType,
      numberOfSessions,
      timeSlotsCount: timeSlots?.length,
    });

    // Find the original booking - check OnlineBooking first (package bookings are created there)
    let originalBooking = await OnlineBooking.findById(bookingId);
    
    // Fallback to HomeVisitBooking if not found
    if (!originalBooking) {
      originalBooking = await HomeVisitBooking.findById(bookingId);
    }
    
    if (!originalBooking) {
      console.error('❌ Booking not found in any model:', bookingId);
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }
    
    console.log('✅ Found booking in', originalBooking.constructor.modelName, 'model');

    // Update the original booking status to confirmed
    originalBooking.status = 'confirmed';
    
    // Get parent meet link (from first time slot - same for all)
    const parentMeetLink = timeSlots && timeSlots.length > 0 ? timeSlots[0].meetingLink : '';
    
    // Add meet link to the parent booking if provided
    if (parentMeetLink) {
      originalBooking.meetingLink = parentMeetLink;
      console.log('📞 Meeting link added for all sessions:', parentMeetLink);
    }
    
    // Calculate package end date
    const startDate = new Date(originalBooking.bookingDate || originalBooking.date);
    let endDate = new Date(startDate);
    const dayCount = packageType === 'sevenDays' ? 7 : packageType === 'fourteenDays' ? 14 : 25;
    endDate.setDate(endDate.getDate() + dayCount - 1);

    // Update package details
    originalBooking.packageDetails = {
      ...originalBooking.packageDetails,
      packageType,
      numberOfSessions,
      startDate,
      endDate,
      sessionsCompleted: 0,
      sessionsRemaining: numberOfSessions,
      packageDuration: dayCount,
    };

    await originalBooking.save();
    console.log('✅ Original booking confirmed:', originalBooking._id);

    // Create additional bookings for remaining days
    const createdBookings = [originalBooking];

    if (timeSlots && timeSlots.length > 1) {
      for (let i = 1; i < timeSlots.length; i++) {
        const slot = timeSlots[i];

        // Use the same model as the original booking (OnlineBooking or HomeVisitBooking)
        const BookingModel = originalBooking.constructor;
        
        const newBooking = new BookingModel({
          patientPhone: originalBooking.patientPhone,
          patientName: originalBooking.patientName,
          physioId: originalBooking.physioId,
          physioPhone: originalBooking.physioPhone,
          physioName: originalBooking.physioName,
          bookingType: originalBooking.bookingType,
          bookingDate: new Date(slot.date),
          date: new Date(slot.date),
          timeSlot: slot.timeSlot,
          time: slot.timeSlot,
          consultationType: originalBooking.consultationType,
          problemDescription: originalBooking.problemDescription,
          packageType: originalBooking.packageType,
          numberOfSessions: originalBooking.numberOfSessions,
          sessionFee: originalBooking.sessionFee,
          consultationFee: originalBooking.consultationFee,
          totalAmount: originalBooking.totalAmount,
          estimatedAmount: originalBooking.estimatedAmount,
          charges: originalBooking.charges,
          paymentMethod: originalBooking.paymentMethod,
          paymentStatus: originalBooking.paymentStatus,
          status: 'confirmed',
          // Use parent's meeting link for all child bookings
          meetingLink: parentMeetLink || '',
          // Link to parent package booking
          parentPackageBookingId: bookingId,
          packageDetails: {
            ...originalBooking.packageDetails,
            dayNumber: i + 1,
            totalDays: dayCount,
          },
        });

        // For HomeVisitBooking, add required fields
        if (BookingModel.modelName === 'HomeVisitBooking') {
          newBooking.patientAddress = originalBooking.patientAddress;
          newBooking.patientPincode = originalBooking.patientPincode;
          newBooking.location = originalBooking.location;
          newBooking.travelCharge = originalBooking.travelCharge;
        }

        await newBooking.save();
        createdBookings.push(newBooking);
        const meetLinkInfo = parentMeetLink ? ` (with Google Meet)` : '';
        console.log(`✅ Created slot ${i + 1}/${timeSlots.length} for ${slot.date} using ${BookingModel.modelName}${meetLinkInfo}`);
      }
    }

    console.log(`✅ Total bookings created: ${createdBookings.length}`);

    // Schedule reminders for all created slots
    schedulePackageReminders(createdBookings, originalBooking.patientPhone, originalBooking.patientName);

    return res.status(200).json({
      success: true,
      message: `Package booking confirmed. ${createdBookings.length} appointment slots created. Reminders scheduled for each day.`,
      bookings: createdBookings,
      totalSlots: createdBookings.length,
    });
  } catch (error) {
    console.error('Error accepting package booking:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to accept package booking',
      error: error.message,
    });
  }
};

/**
 * Schedule daily reminders for package bookings
 * Called after accepting package to set up reminders for all days
 */
const schedulePackageReminders = (bookings, patientPhone, patientName) => {
  console.log('📬 Scheduling reminders for', bookings.length, 'bookings');
  
  try {
    // Use the appointment reminder service to schedule reminders
    appointmentReminderService.schedulePackageReminders(bookings, patientPhone, patientName);
    console.log('✅ Reminders scheduled successfully');
  } catch (error) {
    console.error('❌ Error scheduling reminders:', error);
    // Continue even if reminder scheduling fails
  }
};

/**
 * Reject a package booking
 * PUT /api/physio/package-booking/:bookingId/reject
 * Body: { reason?: string }
 */
exports.rejectPackageBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { reason } = req.body;

    console.log('❌ Rejecting package booking:', bookingId);

    const booking = await HomeVisitBooking.findByIdAndUpdate(
      bookingId,
      {
        status: 'rejected',
        rejectionReason: reason,
        rejectionDate: new Date(),
      },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    console.log('✅ Booking rejected:', booking._id);

    // DEMERIT POINTS & REFUND HANDLING (same as regular bookings)
    let demeritInfo = null;
    try {
      const Physiotherapist = require('../models/Physiotherapist');
      const Refund = require('../models/Refund');
      
      // 1. Deduct demerit points
      const physio = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
      if (physio) {
        const previousPoints = physio.demeritPoints || 110;
        physio.demeritPoints = Math.max(0, previousPoints - 6);
        
        console.log(`⚠️ [Demerit] Physio ${physio.fullName} points: ${previousPoints} → ${physio.demeritPoints}`);
        
        demeritInfo = {
          previousPoints,
          currentPoints: physio.demeritPoints,
          pointsDeducted: -6,
          warningIssued: false,
          banned: false,
          banDuration: null,
          banExpiry: null,
        };
        
        // Check for warnings and bans
        if (physio.demeritPoints === 100 && !physio.warningIssued) {
          physio.warningIssued = true;
          physio.warningDate = new Date();
          demeritInfo.warningIssued = true;
          console.log(`⚠️ [Warning] Issued warning to ${physio.fullName} at 100 points`);
        } else if (physio.demeritPoints < 95 && physio.demeritPoints >= 85) {
          physio.isBanned = true;
          const banExpiry = new Date();
          banExpiry.setDate(banExpiry.getDate() + 2);
          physio.banExpiry = banExpiry;
          physio.banReason = 'Demerit points below 95 - 2 day ban';
          demeritInfo.banned = true;
          demeritInfo.banDuration = '2 days';
          demeritInfo.banExpiry = banExpiry;
          console.log(`🚫 [Ban] Banned ${physio.fullName} for 2 days until ${banExpiry.toISOString()}`);
        } else if (physio.demeritPoints < 85) {
          physio.isBanned = true;
          physio.banExpiry = null;
          physio.banReason = 'Demerit points below 85 - Permanent ban';
          demeritInfo.banned = true;
          demeritInfo.banDuration = 'permanent';
          demeritInfo.banExpiry = null;
          console.log(`🚫 [Ban] PERMANENT BAN for ${physio.fullName}`);
        }
        
        await physio.save();
      }
      
      // 2. Create refund request if payment was made online
      const hasOnlinePayment = booking.razorpayPaymentId || booking.paymentMethod === 'online';
      if (hasOnlinePayment) {
        const refundData = {
          bookingId: booking._id,
          bookingType: 'HomeVisitBooking',
          patientPhone: booking.patientPhone || booking.phoneNumber,
          patientName: booking.patientName,
          physioPhone: booking.physioPhone,
          physioName: booking.physioName,
          razorpayPaymentId: booking.razorpayPaymentId,
          razorpayOrderId: booking.razorpayOrderId,
          amount: booking.totalAmount || booking.packagePrice || booking.estimatedAmount || 0,
          rejectionReason: `Package booking rejected by physiotherapist: ${reason || 'No reason provided'}`,
          status: 'pending',
        };
        
        const Refund = require('../models/Refund');
        const refund = new Refund(refundData);
        await refund.save();
        
        console.log(`💰 [Refund] Created refund request for package:`, {
          refundId: refund._id,
          amount: refund.amount,
          patientName: refund.patientName,
        });
      }
      
      // 3. Send notification to patient about rejection and refund
      try {
        const Notification = require('../models/Notification');
        
        const patientPhone = booking.patientPhone || booking.phoneNumber;
        const physioName = booking.physioName || 'Physiotherapist';
        const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : booking.date || '';
        const timeStr = booking.timeSlot || booking.time || '';
        const packageName = booking.packageType === 'sevenDays' ? '7-Day' : 
                           booking.packageType === 'fourteenDays' ? '14-Day' : 
                           booking.packageType === 'twentyFiveDays' ? '25-Day' : 'Package';
        
        let notificationMessage = `Your ${packageName} package booking with ${physioName} starting ${dateStr} at ${timeStr} has been rejected.`;
        
        if (hasOnlinePayment) {
          const amount = booking.totalAmount || booking.packagePrice || booking.estimatedAmount || 0;
          notificationMessage += ` Your payment of ₹${amount} will be refunded within 30-40 minutes.`;
        }
        
        const notification = new Notification({
          userId: patientPhone,
          recipientPhone: patientPhone,
          recipientType: 'patient',
          type: 'package_booking_rejected',
          title: 'Package Booking Rejected',
          message: notificationMessage,
          relatedId: booking._id,
          relatedType: 'booking',
          priority: 'high',
          isRead: false,
          createdAt: new Date(),
        });
        
        await notification.save();
        console.log(`📱 [Notification] Sent package rejection notification to patient ${patientPhone}`);
      } catch (notificationError) {
        console.error('❌ [Notification] Error sending patient notification:', notificationError.message);
        // Don't fail the rejection if notification fails
      }
    } catch (demeritError) {
      console.error('❌ [Demerit] Error processing demerit/refund:', demeritError.message);
      // Don't fail the rejection if demerit logic fails
    }

    return res.status(200).json({
      success: true,
      message: 'Package booking rejected',
      booking,
      demeritInfo,
    });
  } catch (error) {
    console.error('Error rejecting package booking:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to reject package booking',
      error: error.message,
    });
  }
};
