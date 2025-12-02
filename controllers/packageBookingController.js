const HomeVisitBooking = require('../models/HomeVisitBooking');
const Physiotherapist = require('../models/Physiotherapist');
const NotificationService = require('../services/notificationService');

// Accept package booking and create time slots for all days
exports.acceptPackageBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const {
      status,
      packageType,
      numberOfSessions,
      timeSlots,
      patientPhone,
      patientName,
      physioPhone,
      physioName,
    } = req.body;

    console.log('📦 Accepting package booking:', {
      bookingId,
      packageType,
      numberOfSessions,
      timeSlots: timeSlots?.length,
    });

    // Find the original booking
    const originalBooking = await HomeVisitBooking.findById(bookingId);
    if (!originalBooking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // Update the original booking status to confirmed
    originalBooking.status = 'confirmed';
    await originalBooking.save();

    console.log('✅ Original booking confirmed:', originalBooking._id);

    // Create additional bookings for remaining days (if any)
    // The first time slot is covered by the original booking
    const createdBookings = [originalBooking];

    if (timeSlots && timeSlots.length > 1) {
      for (let i = 1; i < timeSlots.length; i++) {
        const slot = timeSlots[i];

        const newBooking = new HomeVisitBooking({
          patientPhone,
          patientName,
          physioId: originalBooking.physioId,
          physioPhone,
          physioName,
          bookingType: originalBooking.bookingType,
          bookingDate: new Date(slot.date),
          date: new Date(slot.date),
          timeSlot: slot.timeSlot,
          time: slot.timeSlot,
          patientAddress: originalBooking.patientAddress,
          patientPincode: originalBooking.patientPincode,
          location: originalBooking.location,
          problemDescription: originalBooking.problemDescription,
          packageType: originalBooking.packageType,
          numberOfSessions: originalBooking.numberOfSessions,
          sessionFee: originalBooking.sessionFee,
          travelCharge: originalBooking.travelCharge,
          totalAmount: originalBooking.totalAmount,
          estimatedAmount: originalBooking.estimatedAmount,
          paymentMethod: originalBooking.paymentMethod,
          paymentStatus: originalBooking.paymentStatus,
          status: 'confirmed',
          // Link to parent package booking
          parentPackageBookingId: bookingId,
          packageDetails: originalBooking.packageDetails,
        });

        await newBooking.save();
        createdBookings.push(newBooking);

        console.log(`✅ Created slot ${i + 1}/${timeSlots.length} for ${slot.date}`);
      }
    }

    console.log(`✅ Total bookings created: ${createdBookings.length}`);

    // Send notifications to patient
    try {
      await NotificationService.sendPackageBookingConfirmation(originalBooking);
    } catch (notifError) {
      console.error('Error sending notification:', notifError);
      // Continue even if notification fails
    }

    return res.status(200).json({
      success: true,
      message: `Package booking confirmed. ${createdBookings.length} appointment slots created.`,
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

// Reject package booking
exports.rejectPackageBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { status } = req.body;

    console.log('❌ Rejecting package booking:', bookingId);

    const booking = await HomeVisitBooking.findByIdAndUpdate(
      bookingId,
      { status: 'rejected' },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    console.log('✅ Booking rejected:', booking._id);

    // Send rejection notification
    try {
      await NotificationService.sendBookingRejection(booking);
    } catch (notifError) {
      console.error('Error sending rejection notification:', notifError);
    }

    return res.status(200).json({
      success: true,
      message: 'Package booking rejected',
      booking,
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

// Get package bookings for a physiotherapist
exports.getPhysioPackageBookings = async (req, res) => {
  try {
    const { physioPhone } = req.params;
    const { status, packageType } = req.query;

    console.log('📦 Fetching package bookings for:', physioPhone);

    const query = {
      physioPhone,
      packageType: { $in: ['sevenDays', 'fourteenDays', 'twentyFiveDays'] },
    };

    if (status) {
      query.status = status;
    }

    if (packageType) {
      query.packageType = packageType;
    }

    const bookings = await HomeVisitBooking.find(query).sort({ date: -1 });

    console.log(`✅ Found ${bookings.length} package bookings`);

    return res.status(200).json({
      success: true,
      data: bookings,
      count: bookings.length,
    });
  } catch (error) {
    console.error('Error fetching package bookings:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch package bookings',
      error: error.message,
    });
  }
};
