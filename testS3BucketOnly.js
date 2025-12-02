/**
 * AWS S3 Bucket-only Connection Test
 * This script avoids listing all buckets (which requires s3:ListAllMyBuckets)
 * and instead tests bucket-scoped permissions like GetBucketAcl and ListObjectsV2.
 */

require('dotenv').config();
const { S3Client, GetBucketAclCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');

console.log('\n🔍 AWS S3 Bucket-only Connection Test (AWS SDK v3)\n');

console.log('Environment Variables Check:');
console.log('  AWS_ACCESS_KEY_ID:', process.env.AWS_ACCESS_KEY_ID ? '✅ Set' : '❌ Not set');
console.log('  AWS_SECRET_ACCESS_KEY:', process.env.AWS_SECRET_ACCESS_KEY ? '✅ Set' : '❌ Not set');
console.log('  AWS_REGION:', process.env.AWS_REGION || '❌ Not set');
console.log('  AWS_BUCKET_NAME:', process.env.AWS_BUCKET_NAME || '❌ Not set');

const requiredVars = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_BUCKET_NAME'];
const missingVars = requiredVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
  console.error('\n❌ Missing environment variables:', missingVars);
  process.exit(1);
}

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  }
});

const bucketName = process.env.AWS_BUCKET_NAME;

(async () => {
  console.log('\n🔗 Attempting bucket-scoped operations for bucket:', bucketName, "\n");

  // Test 1: GetBucketAcl
  try {
    const acl = await s3Client.send(new GetBucketAclCommand({ Bucket: bucketName }));
    console.log('✅ GetBucketAcl succeeded');
    console.log('   Owner:', acl.Owner?.DisplayName || acl.Owner?.ID || 'N/A');
  } catch (err) {
    console.error('\n❌ GetBucketAcl failed:', err.message);
    if (err.Code) console.error('   Code:', err.Code);
  }

  // Test 2: ListObjectsV2
  try {
    const list = await s3Client.send(new ListObjectsV2Command({ Bucket: bucketName, MaxKeys: 5 }));
    console.log('\n✅ ListObjectsV2 succeeded');
    console.log('   KeyCount:', list.KeyCount || 0);
    if (list.Contents && list.Contents.length > 0) {
      list.Contents.forEach(obj => console.log('   -', obj.Key));
    }
  } catch (err) {
    console.error('\n❌ ListObjectsV2 failed:', err.message);
    if (err.Code) console.error('   Code:', err.Code);
  }

  console.log('\n🎉 Bucket-only test complete\n');
  process.exit(0);
})();
