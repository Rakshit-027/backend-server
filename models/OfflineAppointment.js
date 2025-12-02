const mongoose = require('mongoose');

const OfflineAppointmentSchema = new mongoose.Schema({
  patientPhoneNumber: {
    type: String,
    required: true,
  },
  patientName: {
    type: String,
    required: true,
  },
  patientPhone: {
    type: String,
    required: true,
  },
  centerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'OfflineCenter',
    required: true,
  },
  centerName: {
    type: String,
    required: true,
  },
  slotId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TimeSlot',
    required: true,
  },
  date: {
    type: String,
    required: true, // Format: YYYY-MM-DD
  },
  time: {
    type: String,
    required: true, // Format: HH:MM AM/PM
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'rejected', 'completed', 'cancelled'],
    default: 'pending',
  },
  appointmentNotes: {
    type: String,
    required: false,
  },
  adminNotes: {
    type: String,
    required: false,
  },
  rejectionReason: {
    type: String,
    required: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  confirmedAt: {
    type: Date,
    required: false,
  },
  completedAt: {
    type: Date,
    required: false,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('OfflineAppointment', OfflineAppointmentSchema);
