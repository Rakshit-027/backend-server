const OfflineCenter = require('../models/OfflineCenter');
const TimeSlot = require('../models/TimeSlot');
const OfflineAppointment = require('../models/OfflineAppointment');
const Notification = require('../models/Notification');

// ==================== CENTERS ====================

// Get all offline centers
exports.getAllCenters = async (req, res) => {
  try {
    const centers = await OfflineCenter.find({ status: 'active' });
    
    if (!centers || centers.length === 0) {
      return res.status(200).json([]);
    }

    res.status(200).json(centers);
  } catch (error) {
    console.error('Error fetching centers:', error);
    res.status(500).json({ error: 'Failed to fetch centers', details: error.message });
  }
};

// Get center by ID
exports.getCenterById = async (req, res) => {
  try {
    const { centerId } = req.params;
    const center = await OfflineCenter.findById(centerId);

    if (!center) {
      return res.status(404).json({ error: 'Center not found' });
    }

    res.status(200).json(center);
  } catch (error) {
    console.error('Error fetching center:', error);
    res.status(500).json({ error: 'Failed to fetch center', details: error.message });
  }
};

// Create new center (Admin only)
exports.createCenter = async (req, res) => {
  try {
    const { name, address, city, state, phone, email, latitude, longitude, operatingHours, services, capacity } = req.body;

    if (!name || !address || !city || !state || !phone) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const newCenter = new OfflineCenter({
      name,
      address,
      city,
      state,
      phone,
      email,
      latitude,
      longitude,
      operatingHours,
      services,
      capacity,
    });

    await newCenter.save();
    res.status(201).json({ message: 'Center created successfully', center: newCenter });
  } catch (error) {
    console.error('Error creating center:', error);
    res.status(500).json({ error: 'Failed to create center', details: error.message });
  }
};

// Update center (Admin only)
exports.updateCenter = async (req, res) => {
  try {
    const { centerId } = req.params;
    const updates = req.body;

    const center = await OfflineCenter.findByIdAndUpdate(
      centerId,
      { ...updates, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );

    if (!center) {
      return res.status(404).json({ error: 'Center not found' });
    }

    res.status(200).json({ message: 'Center updated successfully', center });
  } catch (error) {
    console.error('Error updating center:', error);
    res.status(500).json({ error: 'Failed to update center', details: error.message });
  }
};

// ==================== TIME SLOTS ====================

// Get all available slots for a center
exports.getSlotsByCenter = async (req, res) => {
  try {
    const { centerId } = req.params;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Verify center exists
    const center = await OfflineCenter.findById(centerId);
    if (!center) {
      return res.status(404).json({ error: 'Center not found' });
    }

    // Fetch available slots for next 7 days
    const slots = await TimeSlot.find({
      centerId: centerId,
      date: { $gte: today.toISOString().split('T')[0] },
      status: { $in: ['available', 'full'] },
    }).sort({ date: 1, time: 1 });

    if (!slots || slots.length === 0) {
      return res.status(200).json([]);
    }

    res.status(200).json(slots);
  } catch (error) {
    console.error('Error fetching slots:', error);
    res.status(500).json({ error: 'Failed to fetch slots', details: error.message });
  }
};

// Create time slots (Admin only)
exports.createSlot = async (req, res) => {
  try {
    const { centerId, date, time, duration, capacity, physiotherapists } = req.body;

    if (!centerId || !date || !time || !capacity) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Check if slot already exists
    const existingSlot = await TimeSlot.findOne({ centerId, date, time });
    if (existingSlot) {
      return res.status(400).json({ error: 'Slot already exists for this date and time' });
    }

    const newSlot = new TimeSlot({
      centerId,
      date,
      time,
      duration: duration || 30,
      capacity,
      physiotherapists,
    });

    await newSlot.save();
    res.status(201).json({ message: 'Slot created successfully', slot: newSlot });
  } catch (error) {
    console.error('Error creating slot:', error);
    res.status(500).json({ error: 'Failed to create slot', details: error.message });
  }
};

// Create multiple slots at once (Admin bulk operation)
exports.createBulkSlots = async (req, res) => {
  try {
    const { centerId, startDate, endDate, times, capacity } = req.body;

    if (!centerId || !startDate || !endDate || !times || !capacity) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const createdSlots = [];
    let current = new Date(startDate);
    let end = new Date(endDate);

    while (current <= end) {
      const dateString = current.toISOString().split('T')[0];
      
      for (const time of times) {
        const existingSlot = await TimeSlot.findOne({ centerId, date: dateString, time });
        if (!existingSlot) {
          const slot = new TimeSlot({
            centerId,
            date: dateString,
            time,
            capacity,
          });
          await slot.save();
          createdSlots.push(slot);
        }
      }

      current.setDate(current.getDate() + 1);
    }

    res.status(201).json({ message: `${createdSlots.length} slots created successfully`, slots: createdSlots });
  } catch (error) {
    console.error('Error creating bulk slots:', error);
    res.status(500).json({ error: 'Failed to create bulk slots', details: error.message });
  }
};

// ==================== APPOINTMENTS ====================

// Create offline appointment (Patient)
exports.createAppointment = async (req, res) => {
  try {
    const { patientName, patientPhone, centerId, centerName, slotId, date, time, appointmentNotes } = req.body;
    const patientPhoneNumber = req.user?.phoneNumber || patientPhone;

    // Validate required fields
    if (!patientName || !patientPhone || !centerId || !slotId || !date || !time) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Verify center exists
    const center = await OfflineCenter.findById(centerId);
    if (!center) {
      return res.status(404).json({ error: 'Center not found' });
    }

    // Verify slot exists and is available
    const slot = await TimeSlot.findById(slotId);
    if (!slot) {
      return res.status(404).json({ error: 'Time slot not found' });
    }

    if (slot.status === 'full') {
      return res.status(400).json({ error: 'Time slot is fully booked' });
    }

    // Check if patient already has a booking for this slot
    const existingBooking = await OfflineAppointment.findOne({
      centerId,
      slotId,
      patientPhoneNumber: patientPhoneNumber || patientPhone,
      status: { $ne: 'cancelled' },
    });

    if (existingBooking) {
      return res.status(400).json({ error: 'You already have a booking for this slot' });
    }

    // Create appointment
    const newAppointment = new OfflineAppointment({
      patientPhoneNumber: patientPhoneNumber || patientPhone,
      patientName,
      patientPhone,
      centerId,
      centerName,
      slotId,
      date,
      time,
      appointmentNotes,
      status: 'pending',
    });

    await newAppointment.save();

    // Update slot booking count
    slot.booked += 1;
    if (slot.booked >= slot.capacity) {
      slot.status = 'full';
    }
    await slot.save();

    // Create notification for patient
    try {
      const notification = new Notification({
        userId: patientPhoneNumber || patientPhone,
        type: 'appointment_booking',
        title: 'Appointment Request Submitted',
        message: `Your offline appointment request for ${date} at ${time} has been submitted and is pending confirmation.`,
        data: {
          appointmentId: newAppointment._id,
          center: centerName,
        },
        isRead: false,
      });
      await notification.save();
    } catch (notificationError) {
      console.warn('Failed to create notification:', notificationError.message);
    }

    res.status(201).json({
      message: 'Appointment created successfully',
      appointment: newAppointment,
      bookingId: newAppointment._id,
    });
  } catch (error) {
    console.error('Error creating appointment:', error);
    res.status(500).json({ error: 'Failed to create appointment', details: error.message });
  }
};

// Get all appointments for a patient
exports.getPatientAppointments = async (req, res) => {
  try {
    const patientPhone = req.params.patientPhone;

    const appointments = await OfflineAppointment.find({ patientPhoneNumber: patientPhone })
      .populate('centerId', 'name address phone city')
      .sort({ date: -1 });

    res.status(200).json(appointments);
  } catch (error) {
    console.error('Error fetching appointments:', error);
    res.status(500).json({ error: 'Failed to fetch appointments', details: error.message });
  }
};

// Get single appointment by ID
exports.getAppointmentById = async (req, res) => {
  try {
    const { appointmentId } = req.params;

    const appointment = await OfflineAppointment.findById(appointmentId)
      .populate('centerId')
      .populate('slotId');

    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    res.status(200).json(appointment);
  } catch (error) {
    console.error('Error fetching appointment:', error);
    res.status(500).json({ error: 'Failed to fetch appointment', details: error.message });
  }
};

// Cancel appointment (Patient)
exports.cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { cancellationReason } = req.body;

    const appointment = await OfflineAppointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (appointment.status === 'completed' || appointment.status === 'cancelled') {
      return res.status(400).json({ error: `Cannot cancel a ${appointment.status} appointment` });
    }

    appointment.status = 'cancelled';
    appointment.adminNotes = cancellationReason || 'Cancelled by patient';
    await appointment.save();

    // Free up the slot
    const slot = await TimeSlot.findById(appointment.slotId);
    if (slot) {
      slot.booked = Math.max(0, slot.booked - 1);
      if (slot.booked < slot.capacity) {
        slot.status = 'available';
      }
      await slot.save();
    }

    res.status(200).json({ message: 'Appointment cancelled successfully', appointment });
  } catch (error) {
    console.error('Error cancelling appointment:', error);
    res.status(500).json({ error: 'Failed to cancel appointment', details: error.message });
  }
};

// ==================== ADMIN OPERATIONS ====================

// Get all appointments (Admin)
exports.getAllAppointments = async (req, res) => {
  try {
    const { status, centerId, startDate, endDate } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (centerId) filter.centerId = centerId;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = startDate;
      if (endDate) filter.date.$lte = endDate;
    }

    const appointments = await OfflineAppointment.find(filter)
      .populate('centerId', 'name address')
      .sort({ createdAt: -1 });

    res.status(200).json(appointments);
  } catch (error) {
    console.error('Error fetching all appointments:', error);
    res.status(500).json({ error: 'Failed to fetch appointments', details: error.message });
  }
};

// Confirm appointment (Admin)
exports.confirmAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { adminNotes } = req.body;

    const appointment = await OfflineAppointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (appointment.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending appointments can be confirmed' });
    }

    appointment.status = 'confirmed';
    appointment.confirmedAt = Date.now();
    if (adminNotes) appointment.adminNotes = adminNotes;
    await appointment.save();

    // Create notification
    try {
      const notification = new Notification({
        userId: appointment.patientPhoneNumber,
        type: 'appointment_confirmed',
        title: 'Appointment Confirmed',
        message: `Your offline appointment for ${appointment.date} at ${appointment.time} at ${appointment.centerName} has been confirmed.`,
        data: {
          appointmentId: appointment._id,
        },
        isRead: false,
      });
      await notification.save();
    } catch (notificationError) {
      console.warn('Failed to create notification:', notificationError.message);
    }

    res.status(200).json({ message: 'Appointment confirmed successfully', appointment });
  } catch (error) {
    console.error('Error confirming appointment:', error);
    res.status(500).json({ error: 'Failed to confirm appointment', details: error.message });
  }
};

// Reject appointment (Admin)
exports.rejectAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { rejectionReason, adminNotes } = req.body;

    const appointment = await OfflineAppointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (appointment.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending appointments can be rejected' });
    }

    appointment.status = 'rejected';
    appointment.rejectionReason = rejectionReason || 'No reason provided';
    if (adminNotes) appointment.adminNotes = adminNotes;
    await appointment.save();

    // Free up the slot
    const slot = await TimeSlot.findById(appointment.slotId);
    if (slot) {
      slot.booked = Math.max(0, slot.booked - 1);
      if (slot.booked < slot.capacity) {
        slot.status = 'available';
      }
      await slot.save();
    }

    // Create notification
    try {
      const notification = new Notification({
        userId: appointment.patientPhoneNumber,
        type: 'appointment_rejected',
        title: 'Appointment Request Rejected',
        message: `Your offline appointment request for ${appointment.date} at ${appointment.time} has been rejected. Reason: ${rejectionReason || 'No reason provided'}`,
        data: {
          appointmentId: appointment._id,
        },
        isRead: false,
      });
      await notification.save();
    } catch (notificationError) {
      console.warn('Failed to create notification:', notificationError.message);
    }

    res.status(200).json({ message: 'Appointment rejected successfully', appointment });
  } catch (error) {
    console.error('Error rejecting appointment:', error);
    res.status(500).json({ error: 'Failed to reject appointment', details: error.message });
  }
};

// Mark appointment as completed (Admin)
exports.completeAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;

    const appointment = await OfflineAppointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (appointment.status !== 'confirmed') {
      return res.status(400).json({ error: 'Only confirmed appointments can be marked as completed' });
    }

    appointment.status = 'completed';
    appointment.completedAt = Date.now();
    await appointment.save();

    res.status(200).json({ message: 'Appointment marked as completed', appointment });
  } catch (error) {
    console.error('Error completing appointment:', error);
    res.status(500).json({ error: 'Failed to complete appointment', details: error.message });
  }
};

// Get statistics (Admin)
exports.getStatistics = async (req, res) => {
  try {
    const { centerId, startDate, endDate } = req.query;
    const filter = {};

    if (centerId) filter.centerId = centerId;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = startDate;
      if (endDate) filter.date.$lte = endDate;
    }

    const totalAppointments = await OfflineAppointment.countDocuments(filter);
    const confirmedAppointments = await OfflineAppointment.countDocuments({ ...filter, status: 'confirmed' });
    const pendingAppointments = await OfflineAppointment.countDocuments({ ...filter, status: 'pending' });
    const rejectedAppointments = await OfflineAppointment.countDocuments({ ...filter, status: 'rejected' });
    const completedAppointments = await OfflineAppointment.countDocuments({ ...filter, status: 'completed' });

    res.status(200).json({
      totalAppointments,
      confirmedAppointments,
      pendingAppointments,
      rejectedAppointments,
      completedAppointments,
    });
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics', details: error.message });
  }
};
