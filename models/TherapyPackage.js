const mongoose = require('mongoose');

/**
 * TherapyPackage Model
 * Tracks active therapy packages for patients to enforce booking restrictions
 * Patients cannot book individual appointments while they have an active package
 */

const TherapyPackageSchema = new mongoose.Schema({
  patientId: {
    type: String, // patient phone number as ID
    required: true,
    index: true
  },
  packageType: {
    type: String,
    enum: ['7-day', '14-day', '25-day'],
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // Optional: track which physiotherapist provided the package
  physioPhone: {
    type: String,
    default: null
  },
  // Optional: total sessions included in package
  totalSessions: {
    type: Number,
    default: 0
  },
  // Optional: sessions completed
  sessionsCompleted: {
    type: Number,
    default: 0
  }
});

// Compound index for efficient queries
TherapyPackageSchema.index({ patientId: 1, isActive: 1 });
TherapyPackageSchema.index({ endDate: 1, isActive: 1 });

// Static method to check if patient has active package
TherapyPackageSchema.statics.hasActivePackage = async function(patientId) {
  const currentDate = new Date();
  const activePackage = await this.findOne({
    patientId,
    isActive: true,
    endDate: { $gte: currentDate }
  });
  return activePackage;
};

// Static method to deactivate expired packages
TherapyPackageSchema.statics.deactivateExpiredPackages = async function() {
  const currentDate = new Date();
  const result = await this.updateMany(
    {
      isActive: true,
      endDate: { $lt: currentDate }
    },
    {
      $set: { isActive: false }
    }
  );
  return result.modifiedCount;
};

// Instance method to check if package is still valid
TherapyPackageSchema.methods.isValid = function() {
  const currentDate = new Date();
  return this.isActive && this.endDate >= currentDate;
};

module.exports = mongoose.model('TherapyPackage', TherapyPackageSchema);