const mongoose = require('mongoose');
const Doctor = require('./models/Doctor');
const Patient = require('./models/Patient');
const jwt = require('jsonwebtoken');
require('dotenv').config();

async function checkDatabase() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Check for doctors
    const doctors = await Doctor.find().limit(5);
    console.log(`\n📋 Found ${await Doctor.countDocuments()} doctors in database`);
    
    if (doctors.length > 0) {
      console.log('\nFirst doctor:');
      const firstDoctor = doctors[0];
      console.log({
        _id: firstDoctor._id,
        fullName: firstDoctor.fullName,
        phoneNumber: firstDoctor.phoneNumber,
        role: firstDoctor.role
      });

      // Generate a real token for this doctor
      const token = jwt.sign(
        { id: firstDoctor._id.toString(), role: 'doctor' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
      console.log('\n🔑 Token for this doctor:');
      console.log(token);

      // Check for patients referred by this doctor
      const referredPatients = await Patient.find({
        $or: [
          { referredBy: firstDoctor._id },
          { referredDoctorPhone: firstDoctor.phoneNumber },
          { referredDoctorName: firstDoctor.fullName }
        ]
      });
      console.log(`\n👥 Found ${referredPatients.length} patients referred by this doctor`);
      
      if (referredPatients.length > 0) {
        console.log('First patient:', {
          fullName: referredPatients[0].fullName,
          phoneNumber: referredPatients[0].phoneNumber
        });
      }
    } else {
      console.log('\n⚠️  No doctors found in database');
    }

    await mongoose.connection.close();
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

checkDatabase();
