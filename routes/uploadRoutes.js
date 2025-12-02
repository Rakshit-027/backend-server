/**
 * Example Upload Routes
 * 
 * This file demonstrates various upload scenarios using AWS S3.
 * These routes show how to:
 * - Upload a single image
 * - Upload multiple images
 * - Handle upload errors
 * - Return S3 URLs to the client
 * 
 * Include this router in your app.js to enable these example endpoints.
 */

const express = require('express');
const router = express.Router();
const { uploadImage, createS3Upload } = require('../config/s3Upload');

/**
 * POST /api/upload/single
 * Upload a single image file
 * 
 * Request:
 * - Content-Type: multipart/form-data
 * - Body: { image: <file> }
 * 
 * Response:
 * - S3 URL of uploaded image
 */
router.post('/single', uploadImage.single('image'), async (req, res) => {
  try {
    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please provide an image file.'
      });
    }

    // When using multer-s3, req.file contains S3 upload information
    console.log('✅ Image uploaded to S3:', {
      url: req.file.location,
      key: req.file.key,
      bucket: req.file.bucket,
      size: req.file.size,
      mimetype: req.file.mimetype
    });

    // Return the S3 URL to the client
    res.json({
      success: true,
      message: 'Image uploaded successfully',
      data: {
        url: req.file.location,        // Full S3 URL (use this to display/access the image)
        key: req.file.key,              // S3 file path/key
        originalName: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload image',
      error: error.message
    });
  }
});

/**
 * POST /api/upload/multiple
 * Upload multiple images (up to 5 files)
 * 
 * Request:
 * - Content-Type: multipart/form-data
 * - Body: { images: [<file1>, <file2>, ...] }
 * 
 * Response:
 * - Array of S3 URLs
 */
router.post('/multiple', uploadImage.array('images', 5), async (req, res) => {
  try {
    // Check if files were uploaded
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files uploaded. Please provide image files.'
      });
    }

    console.log(`✅ ${req.files.length} images uploaded to S3`);

    // Map files to return only necessary information
    const uploadedFiles = req.files.map(file => ({
      url: file.location,
      key: file.key,
      originalName: file.originalname,
      size: file.size,
      mimetype: file.mimetype
    }));

    res.json({
      success: true,
      message: `${req.files.length} images uploaded successfully`,
      data: uploadedFiles
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload images',
      error: error.message
    });
  }
});

/**
 * POST /api/upload/custom
 * Example of creating a custom upload configuration
 * This allows specific file types and sizes
 */
const customUpload = createS3Upload(
  'custom-folder',
  ['image/png', 'image/jpeg'], // Only PNG and JPEG
  2 * 1024 * 1024 // 2MB max
);

router.post('/custom', customUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded.'
      });
    }

    res.json({
      success: true,
      message: 'File uploaded to custom folder',
      data: {
        url: req.file.location,
        key: req.file.key
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload file',
      error: error.message
    });
  }
});

/**
 * Example: How to save S3 URL to MongoDB
 * This demonstrates integrating S3 uploads with database storage
 */
router.post('/save-to-db', uploadImage.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded.'
      });
    }

    const imageUrl = req.file.location; // S3 URL

    // Example: Save to MongoDB
    // Uncomment and modify based on your model
    /*
    const newRecord = new YourModel({
      title: req.body.title,
      imageUrl: imageUrl,  // Store S3 URL instead of local path
      uploadedAt: new Date()
    });
    
    await newRecord.save();
    
    res.json({
      success: true,
      message: 'Image uploaded and saved to database',
      data: newRecord
    });
    */

    // For this example, just return the URL
    res.json({
      success: true,
      message: 'Image uploaded successfully. In production, save this URL to your database.',
      data: {
        imageUrl: imageUrl,
        // Your other fields would go here
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload and save',
      error: error.message
    });
  }
});

module.exports = router;
