const mongoose = require('mongoose');
const Doctor = require('./models/Doctor');
const Physiotherapist = require('./models/Physiotherapist');
const Patient = require('./models/Patient');
require('dotenv').config();

async function seedDatabase() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Seed Doctors
    const doctors = [
      {
        phoneNumber: '+919876543210',
        fullName: 'Dr. Rajesh Kumar',
        specialization: 'Orthopedic Surgeon',
        clinicName: 'City Orthopedic Clinic',
        registrationNumber: 'MCI123456',
        email: 'rajesh.kumar@example.com',
        status: 'active',
      },
      {
        phoneNumber: '+919876543211',
        fullName: 'Dr. Priya Sharma',
        specialization: 'Physiotherapist',
        clinicName: 'Wellness Physiotherapy Center',
        registrationNumber: 'PTI789012',
        email: 'priya.sharma@example.com',
        status: 'active',
      },
      {
        phoneNumber: '+919876543212',
        fullName: 'Dr. Amit Patel',
        specialization: 'Sports Medicine',
        clinicName: 'Sports Injury Clinic',
        registrationNumber: 'MCI345678',
        email: 'amit.patel@example.com',
        status: 'pending',
      }
    ];

    for (const doctorData of doctors) {
      const existingDoctor = await Doctor.findOne({ phoneNumber: doctorData.phoneNumber });
      if (!existingDoctor) {
        await Doctor.create(doctorData);
        console.log(`✅ Created doctor: ${doctorData.fullName}`);
      } else {
        console.log(`⚠️  Doctor already exists: ${doctorData.fullName}`);
      }
    }

    // Seed Physiotherapists
    const physios = [
      {
        phoneNumber: '+919876543213',
        fullName: 'John Physiotherapist',
        qualifications: 'BPT, MPT',
        specializations: 'Sports Physiotherapy',
        hourlyRate: 500,
        email: 'john.physio@example.com',
        status: 'verified',
        applicationStatus: 'verified',
      },
      {
        phoneNumber: '+919876543214',
        fullName: 'Sarah Physiotherapist',
        qualifications: 'MPT, PhD',
        specializations: 'Neurological Physiotherapy',
        hourlyRate: 700,
        email: 'sarah.physio@example.com',
        status: 'verified',
        applicationStatus: 'verified',
      },
      {
        phoneNumber: '+919876543215',
        fullName: 'Mike Physiotherapist',
        qualifications: 'BPT',
        specializations: 'Pediatric Physiotherapy',
        hourlyRate: 400,
        email: 'mike.physio@example.com',
        status: 'pending_verification',
        applicationStatus: 'pending_verification',
      }
    ];

    for (const physioData of physios) {
      const existingPhysio = await Physiotherapist.findOne({ phoneNumber: physioData.phoneNumber });
      if (!existingPhysio) {
        await Physiotherapist.create(physioData);
        console.log(`✅ Created physiotherapist: ${physioData.fullName}`);
      } else {
        console.log(`⚠️  Physiotherapist already exists: ${physioData.fullName}`);
      }
    }

    // Seed Patients (if needed)
    const patients = [
      {
        phoneNumber: '+919876543216',
        fullName: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'patient',
      },
      {
        phoneNumber: '+919876543217',
        fullName: 'Bob Wilson',
        email: 'bob@example.com',
        role: 'patient',
      }
    ];

    for (const patientData of patients) {
      const existingPatient = await Patient.findOne({ phoneNumber: patientData.phoneNumber });
      if (!existingPatient) {
        await Patient.create(patientData);
        console.log(`✅ Created patient: ${patientData.fullName}`);
      } else {
        console.log(`⚠️  Patient already exists: ${patientData.fullName}`);
      }
    }

    console.log('\n🎉 Database seeding completed!');
    console.log(`📊 Current counts:`);
    console.log(`   Doctors: ${await Doctor.countDocuments()}`);
    console.log(`   Physiotherapists: ${await Physiotherapist.countDocuments()}`);
    console.log(`   Patients: ${await Patient.countDocuments()}`);

  } catch (error) {
    console.error('❌ Error seeding database:', error);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

seedDatabase();