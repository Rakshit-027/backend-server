const mongoose = require('mongoose');
require('dotenv').config();

const Physiotherapist = require('../models/Physiotherapist');

const checkAndFixDatabase = async () => {
  try {
    console.log('\n=== Checking Database Connection ===');
    console.log('MongoDB URI:', process.env.MONGODB_URI);
    
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('✅ MongoDB Connected');

    console.log('\n=== Checking Physiotherapist Collection ===');
    
    // Get collection info
    const collection = mongoose.connection.collection('physiotherapists');
    console.log('Collection name:', collection.name);
    
    // Get indexes
    console.log('\n--- Current Indexes ---');
    const indexes = await collection.getIndexes();
    console.log(JSON.stringify(indexes, null, 2));
    
    // Count documents
    const count = await Physiotherapist.countDocuments();
    console.log('\nTotal documents in collection:', count);
    
    // List all documents
    if (count > 0) {
      console.log('\n--- All Documents ---');
      const docs = await Physiotherapist.find({}, { _id: 1, phoneNumber: 1, signupStep: 1, createdAt: 1 });
      docs.forEach((doc, idx) => {
        console.log(`${idx + 1}. ID: ${doc._id}, Phone: ${doc.phoneNumber}, Step: ${doc.signupStep}, Created: ${doc.createdAt}`);
      });
    } else {
      console.log('⚠️  No documents found in collection');
    }
    
    // Check for specific ID if provided
    const testPhysioId = '68f8f02402b20aaf886768e8';
    console.log(`\n--- Searching for ID: ${testPhysioId} ---`);
    const foundById = await Physiotherapist.findById(testPhysioId);
    if (foundById) {
      console.log('✅ Found:', foundById._id);
    } else {
      console.log('❌ Not found');
    }
    
    // Check for duplicate indexes
    console.log('\n=== Checking for Duplicate Indexes ===');
    const phoneIndex = Object.values(indexes).find(idx => 
      idx.key && Object.keys(idx.key).includes('phoneNumber')
    );
    if (phoneIndex) {
      console.log('Phone index:', phoneIndex);
    }
    
    // Try to drop and recreate unique index
    console.log('\n=== Attempting to Fix Unique Index ===');
    try {
      await collection.dropIndex('phoneNumber_1');
      console.log('✅ Dropped phoneNumber_1 index');
    } catch (err) {
      console.log('⚠️  Index not found or already dropped');
    }
    
    // Recreate the index through Mongoose
    await Physiotherapist.collection.createIndex({ phoneNumber: 1 }, { unique: true, sparse: true });
    console.log('✅ Recreated phoneNumber unique index with sparse option');
    
    console.log('\n=== Database Check Complete ===\n');
    
  } catch (error) {
    console.error('Error:', error.message);
    console.error(error);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
};

checkAndFixDatabase();
