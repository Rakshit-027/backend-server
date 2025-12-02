/**
 * AWS S3 Connection Test
 * This script verifies if your AWS credentials are correctly configured
 * and can connect to S3.
 */

require('dotenv').config();
const { S3Client, ListBucketsCommand, GetBucketAclCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');

console.log('\n🔍 AWS S3 Connection Test (AWS SDK v3)\n');

// Log environment variables (redacted for security)
console.log('Environment Variables Check:');
console.log('  AWS_ACCESS_KEY_ID:', process.env.AWS_ACCESS_KEY_ID ? '✅ Set' : '❌ Not set');
console.log('  AWS_SECRET_ACCESS_KEY:', process.env.AWS_SECRET_ACCESS_KEY ? '✅ Set' : '❌ Not set');
console.log('  AWS_REGION:', process.env.AWS_REGION || '❌ Not set');
console.log('  AWS_BUCKET_NAME:', process.env.AWS_BUCKET_NAME || '❌ Not set');

// Check if required variables are present
const requiredVars = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_BUCKET_NAME'];
const missingVars = requiredVars.filter(v => !process.env[v]);

if (missingVars.length > 0) {
  console.error('\n❌ Missing environment variables:', missingVars);
  process.exit(1);
}

console.log('\n✅ All required environment variables are set\n');

// Configure AWS SDK v3
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  }
});

console.log('🔗 Attempting to connect to AWS S3...\n');

// Test 1: List buckets
(async () => {
  try {
    const data = await s3Client.send(new ListBucketsCommand({}));
    
    console.log('✅ Successfully connected to AWS S3!');
    console.log('\n📦 Your S3 Buckets:');
    data.Buckets.forEach(bucket => {
      console.log(`   - ${bucket.Name}`);
    });

    // Test 2: Check if your configured bucket exists
    const bucketName = process.env.AWS_BUCKET_NAME;
    const bucketExists = data.Buckets.some(b => b.Name === bucketName);
    
    if (bucketExists) {
      console.log(`\n✅ Configured bucket "${bucketName}" exists!`);
      
      // Test 3: Check bucket ACL and permissions
      try {
        const aclData = await s3Client.send(new GetBucketAclCommand({ Bucket: bucketName }));
        console.log(`\n✅ Successfully accessed bucket "${bucketName}" ACL`);
        console.log('   Owner:', aclData.Owner?.DisplayName || 'N/A');
      } catch (aclErr) {
        console.error(`\n⚠️  Could not check ACL for bucket "${bucketName}":`, aclErr.message);
      }

      // Test 4: Try to list objects in the bucket
      try {
        const listData = await s3Client.send(new ListObjectsV2Command({ 
          Bucket: bucketName, 
          MaxKeys: 5 
        }));
        console.log(`\n✅ Successfully listed objects in bucket`);
        console.log(`   Found ${listData.KeyCount} objects (showing first 5)`);
        if (listData.Contents && listData.Contents.length > 0) {
          listData.Contents.forEach(obj => {
            console.log(`   - ${obj.Key}`);
          });
        }
      } catch (listErr) {
        console.error(`\n⚠️  Could not list objects in bucket:`, listErr.message);
      }

      console.log('\n🎉 AWS S3 Connection Test Complete!\n');
      console.log('✅ Your S3 setup is working correctly. You can now use multer-s3 for uploads.\n');
      process.exit(0);
    } else {
      console.error(`\n❌ Configured bucket "${bucketName}" not found!`);
      console.log('Available buckets:', data.Buckets.map(b => b.Name).join(', '));
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Code:', error.Code);
    process.exit(1);
  }
})();
