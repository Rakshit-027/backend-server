const mongoose = require('mongoose');
const Physiotherapist = require('../models/Physiotherapist');

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/appointment_booking', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const db = mongoose.connection;

db.on('error', console.error.bind(console, 'connection error:'));
db.once('open', async function() {
  console.log('MongoDB Connected for verification...');

  try {
    // 1. Count all physiotherapists
    const totalCount = await Physiotherapist.countDocuments();
    console.log(`Total physiotherapists in database: ${totalCount}`);

    // 2. List all physiotherapists
    const allPhysios = await Physiotherapist.find({});
    console.log('\nAll physiotherapists:');
    allPhysios.forEach(physio => {
      console.log({
        id: physio._id.toString(),
        phone: physio.phoneNumber,
        step: physio.signupStep,
        verified: physio.phoneVerified,
        status: physio.applicationStatus,
        name: physio.fullName || 'N/A'
      });
    });

    // 3. Check for duplicate phone numbers
    const duplicates = await Physiotherapist.aggregate([
      { $group: { 
        _id: "$phoneNumber",
        count: { $sum: 1 },
        ids: { $push: "$_id" }
      }},
      { $match: { count: { $gt: 1 } }}
    ]);

    if (duplicates.length > 0) {
      console.log('\nFound duplicate phone numbers:');
      duplicates.forEach(dup => {
        console.log(`Phone: ${dup._id}, Count: ${dup.count}, IDs: ${dup.ids.join(', ')}`);
      });
    } else {
      console.log('\nNo duplicate phone numbers found');
    }

    // 4. Check for any potential data inconsistencies
    const inconsistencies = await Physiotherapist.find({
      $or: [
        { signupStep: { $exists: false } },
        { phoneVerified: { $exists: false } },
        { applicationStatus: { $exists: false } }
      ]
    });

    if (inconsistencies.length > 0) {
      console.log('\nFound records with missing required fields:');
      inconsistencies.forEach(doc => {
        console.log({
          id: doc._id.toString(),
          phone: doc.phoneNumber,
          missingFields: [
            !doc.signupStep ? 'signupStep' : null,
            !doc.phoneVerified ? 'phoneVerified' : null,
            !doc.applicationStatus ? 'applicationStatus' : null
          ].filter(Boolean)
        });
      });
    } else {
      console.log('\nNo data inconsistencies found');
    }

  } catch (error) {
    console.error('Error during verification:', error);
  } finally {
    mongoose.disconnect();
  }
});