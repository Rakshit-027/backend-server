const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    // Redact password from the URI for safe logging
    const rawUri = process.env.MONGODB_URI || '';
    const redactedUri = rawUri.replace(/(:\/\/[^:]+:)([^@]+)(@)/, '$1*****$3');

    const isSrv = rawUri.startsWith('mongodb+srv://');
    const dbName = mongoose.connection?.name || 'unknown';
    const readyState = mongoose.connection?.readyState;

    console.log(`MongoDB Connected (${isSrv ? 'Atlas (SRV)' : 'Direct'})`);
    console.log(`  Database: ${dbName} | ReadyState: ${readyState}`);
    console.log(`  Connection URI (redacted): ${redactedUri}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1); // Exit process with failure
  }
};

module.exports = connectDB;