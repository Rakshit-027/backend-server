const mongoose = require('mongoose');

const TimeSlotSchema = new mongoose.Schema({
  centerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'OfflineCenter',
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
  duration: {
    type: Number,
    default: 30, // minutes
  },
  capacity: {
    type: Number,
    default: 1,
  },
  booked: {
    type: Number,
    default: 0,
  },
  physiotherapists: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Physiotherapist',
  }],
  status: {
    type: String,
    enum: ['available', 'full', 'closed'],
    default: 'available',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('TimeSlot', TimeSlotSchema);
