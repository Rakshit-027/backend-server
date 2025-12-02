const mongoose = require('mongoose');

const DoctorSchema = new mongoose.Schema({
  phoneNumber: { type: String, required: true },
  fullName: { type: String, required: true },
  specialization: { type: String },
  clinicName: { type: String },
  registrationNumber: { type: String }, // medical council ID
  email: { type: String },
  profilePicture: { type: String }, // URL
  referredPatients: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Patient' }],
  status: { type: String, enum: ['active', 'inactive', 'pending'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  role: { type: String, default: 'doctor' }
});

module.exports = mongoose.model('Doctor', DoctorSchema);
