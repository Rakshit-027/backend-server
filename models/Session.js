const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema({
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true
  },
  date: {
    type: String,
    required: true
  },
  notes: {
    type: String,
    default: ''
  },
  exercises: {
    type: String,
    default: ''
  },
  therapistComments: {
    type: String,
    default: ''
  },
  milestones: {
    type: String,
    default: ''
  },
  files: [{
    name: String,
    url: String,
    type: String
  }],
  images: [{
    name: String,
    url: String
  }],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Session', SessionSchema);