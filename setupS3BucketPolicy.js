/**
 * S3 Bucket Policy Configuration Script
 * 
 * This script enables public read access to S3 objects via bucket policy.
 * Run this ONCE to configure your bucket for public image serving.
 * 
 * Usage: node setupS3BucketPolicy.js
 */

require('dotenv').config();
const { S3Client, PutBucketPolicyCommand } = require('@aws-sdk/client-s3');

// Configure AWS SDK v3
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  }
});

const bucketName = process.env.AWS_BUCKET_NAME;

// Bucket policy to allow public read access
const bucketPolicy = {
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'PublicReadGetObject',
      Effect: 'Allow',
      Principal: '*',
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${bucketName}/*`
    }
  ]
};

console.log('\n🔒 AWS S3 Bucket Policy Configuration\n');
console.log(`Setting policy for bucket: ${bucketName}`);
console.log('Policy:', JSON.stringify(bucketPolicy, null, 2));

(async () => {
  try {
    const command = new PutBucketPolicyCommand({
      Bucket: bucketName,
      Policy: JSON.stringify(bucketPolicy)
    });

    await s3Client.send(command);
    console.log('\n✅ Bucket policy updated successfully!');
    console.log('\n📋 Policy Details:');
    console.log(`   - Allows: Public read access (GetObject)`);
    console.log(`   - Denies: List, delete, upload (only via credentials)`);
    console.log(`   - Bucket: ${bucketName}`);
    console.log(`   - All objects: /*`);
    console.log('\n📸 Your images are now publicly accessible:');
    console.log(`   https://${bucketName}.s3.${process.env.AWS_REGION}.amazonaws.com/profile-pictures/filename.jpg`);
    console.log('\n⚠️  Make sure "Block Public Access" settings are configured correctly:');
    console.log('   ✅ Block public access (bucket settings) - can be OFF');
    console.log('   ✅ Ignore public ACLs - should be ON');
    console.log('   ✅ Block public access (object settings) - should be ON');
    console.log('\n');

  } catch (error) {
    console.error('❌ Error setting bucket policy:', error.message);
    if (error.code === 'AccessDenied') {
      console.error('\n⚠️  IAM user lacks permissions to set bucket policy.');
      console.error('   Required permission: s3:PutBucketPolicy');
      console.error('   Please update IAM policy or do this manually in AWS Console.');
    }
    process.exit(1);
  }
})();
