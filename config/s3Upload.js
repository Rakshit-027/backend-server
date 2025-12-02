/**
 * AWS S3 Upload Configuration
 * 
 * This module provides centralized configuration for uploading files to AWS S3.
 * It replaces the local file storage (uploads/ folder) with cloud-based S3 storage.
 * 
 * Features:
 * - Single and multiple file uploads
 * - Automatic file type validation
 * - Custom S3 folder structure
 * - Returns S3 URLs instead of local file paths
 */

const { S3Client } = require('@aws-sdk/client-s3');
const { GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const multer = require('multer');
const multerS3 = require('multer-s3');
const path = require('path');

// Validate required environment variables
const requiredEnvVars = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_BUCKET_NAME'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
if (missingVars.length > 0) {
  console.error('❌ Missing required environment variables:', missingVars.join(', '));
  throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
}

// Configure AWS SDK v3 S3Client with credentials from environment variables
const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  }
});

console.log('✅ AWS S3 Client (v3) initialized successfully');
console.log(`   Region: ${process.env.AWS_REGION}`);
console.log(`   Bucket: ${process.env.AWS_BUCKET_NAME}`);

/**
 * Generate a pre-signed URL for accessing a private S3 object
 * This allows temporary access to files without making the bucket public
 * @param {string} key - The S3 object key (file path in bucket)
 * @param {number} expiresIn - URL expiration time in seconds (default: 3600 = 1 hour)
 * @returns {Promise<string>} - Pre-signed URL
 */
const getPresignedUrl = async (key, expiresIn = 3600) => {
  try {
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: key,
    });
    const url = await getSignedUrl(s3Client, command, { expiresIn });
    console.log(`✅ Generated pre-signed URL for: ${key} (expires in ${expiresIn}s)`);
    return url;
  } catch (error) {
    console.error('❌ Error generating pre-signed URL:', error.message);
    throw error;
  }
};

/**
 * Create a multer upload middleware configured for S3
 * @param {string} folderName - The S3 folder/prefix where files will be stored
 * @param {string[]} allowedMimeTypes - Array of allowed MIME types (optional)
 * @param {number} maxFileSize - Maximum file size in bytes (default: 10MB)
 * @returns {multer.Multer} - Configured multer instance
 */
const createS3Upload = (folderName = 'uploads', allowedMimeTypes = null, maxFileSize = 10 * 1024 * 1024) => {
  // Configure multer to use S3 storage with v3 S3Client
  const storage = multerS3({
    s3: s3Client,  // Use S3Client from AWS SDK v3
    bucket: process.env.AWS_BUCKET_NAME,
    // NOTE: ACL is NOT set - bucket has ACL disabled (modern S3 best practice)
    // Files will inherit bucket's default permissions (private by default)
    // Add metadata (optional)
    metadata: function (req, file, cb) {
      cb(null, { 
        fieldName: file.fieldname,
        uploadDate: new Date().toISOString()
      });
    },
    // Define the key (file path in S3)
    key: function (req, file, cb) {
      // Create unique filename: folder/timestamp-randomNumber-originalname
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const fileExt = path.extname(file.originalname);
      const fileName = `${folderName}/${uniqueSuffix}${fileExt}`;
      cb(null, fileName);
    }
  });

  // File filter for validating file types
  const fileFilter = (req, file, cb) => {
    if (!allowedMimeTypes) {
      // If no specific MIME types specified, allow all files
      cb(null, true);
    } else if (allowedMimeTypes.includes(file.mimetype)) {
      // Allow if MIME type is in the allowed list
      cb(null, true);
    } else {
      // Reject file with error
      cb(new Error(`Only ${allowedMimeTypes.join(', ')} files are allowed!`), false);
    }
  };

  // Return configured multer instance
  return multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: maxFileSize }
  });
};

/**
 * Pre-configured upload instances for common use cases
 */

// Image uploads (profile pictures, general images)
const uploadImage = createS3Upload(
  'images',
  ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
  10 * 1024 * 1024 // 10MB
);

// Profile picture uploads
const uploadProfilePicture = createS3Upload(
  'profile-pictures',
  ['image/jpeg', 'image/jpg', 'image/png'],
  5 * 1024 * 1024 // 5MB
);

// Document uploads (PDFs, images)
const uploadDocument = createS3Upload(
  'documents',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024 // 10MB
);

// Medical report uploads
const uploadMedicalReport = createS3Upload(
  'medical-reports',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024 // 10MB
);

// Government ID uploads
const uploadGovernmentId = createS3Upload(
  'documents/government-id',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Education certificate uploads
const uploadEducationCertificate = createS3Upload(
  'documents/education',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Registration certificate uploads
const uploadRegistrationCertificate = createS3Upload(
  'documents/registration',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Experience certificate uploads
const uploadExperienceCertificate = createS3Upload(
  'documents/experience',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Address proof uploads
const uploadAddressProof = createS3Upload(
  'documents/address',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Cancelled cheque uploads
const uploadCancelledCheque = createS3Upload(
  'cancelled-cheques',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

// Consent form uploads
const uploadConsentForm = createS3Upload(
  'consent-forms/signed',
  ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'],
  10 * 1024 * 1024
);

/**
 * Multi-file upload with dynamic folder routing
 * Used for uploading multiple document types in a single request
 */
const uploadMultipleDocuments = multer({
  storage: multerS3({
    s3: s3Client,  // Use S3Client from AWS SDK v3
    bucket: process.env.AWS_BUCKET_NAME,
    // NOTE: ACL is NOT set - bucket has ACL disabled
    metadata: function (req, file, cb) {
      cb(null, { 
        fieldName: file.fieldname,
        uploadDate: new Date().toISOString()
      });
    },
    key: function (req, file, cb) {
      // Route to different S3 folders based on field name
      let uploadPath = 'documents';
      
      if (file.fieldname === 'governmentId') {
        uploadPath = 'documents/government-id';
      } else if (file.fieldname === 'educationCertificate') {
        uploadPath = 'documents/education';
      } else if (file.fieldname === 'registrationCertificate') {
        uploadPath = 'documents/registration';
      } else if (file.fieldname === 'experienceCertificate') {
        uploadPath = 'documents/experience';
      } else if (file.fieldname === 'addressProof') {
        uploadPath = 'documents/address';
      }

      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const fileExt = path.extname(file.originalname);
      cb(null, `${uploadPath}/${uniqueSuffix}${fileExt}`);
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024 }
});

/**
 * Helper function to delete a file from S3
 * Useful for cleanup when updating profile pictures or deleting records
 * @param {string} fileUrl - The full S3 URL of the file to delete
 */
const deleteFromS3 = async (fileUrl) => {
  try {
    // Extract the key from the URL
    const url = new URL(fileUrl);
    const key = url.pathname.substring(1); // Remove leading '/'

    const params = {
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: key
    };

    // Use AWS SDK v3 DeleteObjectCommand for deletion
    const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
    await s3Client.send(new DeleteObjectCommand(params));
    console.log(`✅ Deleted file from S3: ${key}`);
    return { success: true, message: 'File deleted successfully' };
  } catch (error) {
    console.error('❌ Error deleting file from S3:', error);
    return { success: false, error: error.message };
  }
};

module.exports = {
  // Core function to create custom upload configs
  createS3Upload,
  
  // Pre-configured upload instances
  uploadImage,
  uploadProfilePicture,
  uploadDocument,
  uploadMedicalReport,
  uploadGovernmentId,
  uploadEducationCertificate,
  uploadRegistrationCertificate,
  uploadExperienceCertificate,
  uploadAddressProof,
  uploadCancelledCheque,
  uploadConsentForm,
  uploadMultipleDocuments,
  
  // Utility functions
  deleteFromS3,
  getPresignedUrl,  // Generate pre-signed URLs for private files
  
  // Export S3Client for advanced usage (AWS SDK v3)
  s3Client
};
