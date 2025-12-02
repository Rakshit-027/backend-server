/**
 * Script to update doctor referredPatients lists based on existing bookings
 * 
 * This script finds all bookings with doctor assignments and adds those patients
 * to the respective doctor's referredPatients array if they're not already present.
 * 
 * Run with: node scripts/updateDoctorReferredPatients.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/physiophy';

async function updateDoctorReferredPatients() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB successfully');

    // Get all bookings with doctor assignments
    console.log('Fetching bookings with doctor assignments...');
    const bookings = await Booking.find({
      doctorPhone: { $ne: null, $exists: true }
    }).distinct('doctorPhone');
    
    console.log(`Found ${bookings.length} distinct doctor phone numbers with bookings`);
    
    // Process each doctor's bookings
    for (const doctorPhone of bookings) {
      console.log(`Processing doctor with phone: ${doctorPhone}`);
      
      // Find the doctor
      const doctor = await Doctor.findOne({ phoneNumber: doctorPhone });
      if (!doctor) {
        console.log(`No doctor found with phone number ${doctorPhone}, skipping...`);
        continue;
      }
      
      // Get all patient phone numbers from bookings assigned to this doctor
      const patientPhones = await Booking.find({ 
        doctorPhone: doctorPhone 
      }).distinct('patientPhone');
      
      console.log(`Doctor ${doctor.fullName} has ${patientPhones.length} patients with bookings`);
      
      // Get patient IDs and update doctor's referredPatients
      let updated = false;
      for (const patientPhone of patientPhones) {
        const patient = await Patient.findOne({ phoneNumber: patientPhone });
        if (!patient) {
          console.log(`No patient found with phone number ${patientPhone}, skipping...`);
          continue;
        }
        
        // Check if patient is already in doctor's referredPatients
        const patientIdStr = patient._id.toString();
        const existingReferredPatients = doctor.referredPatients.map(id => id.toString());
        
        if (!existingReferredPatients.includes(patientIdStr)) {
          console.log(`Adding patient ${patient.fullName} (${patientIdStr}) to doctor ${doctor.fullName}'s referredPatients`);
          doctor.referredPatients.push(patient._id);
          updated = true;
        }
      }
      
      // Save doctor if updates were made
      if (updated) {
        await doctor.save();
        console.log(`Updated doctor ${doctor.fullName}'s referredPatients list`);
      } else {
        console.log(`No updates needed for doctor ${doctor.fullName}`);
      }
    }
    
    console.log('Script completed successfully');
  } catch (error) {
    console.error('Error in script:', error);
  } finally {
    // Close MongoDB connection
    await mongoose.connection.close();
    console.log('MongoDB connection closed');
  }
}

// Execute the function
updateDoctorReferredPatients().then(() => {
  console.log('Done!');
  process.exit(0);
}).catch(err => {
  console.error('Script failed:', err);
  process.exit(1);
});