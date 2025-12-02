const express = require('express');
const router = express.Router();
const physioSignupController = require('../controllers/physioSignupController');

// Import S3 upload configurations (replaces local multer storage)
const { 
  uploadProfilePicture,
  uploadCancelledCheque,
  uploadConsentForm,
  uploadMultipleDocuments
} = require('../config/s3Upload');

// ============ NOTE: Local file storage has been replaced with AWS S3 ============
// All file uploads now go directly to S3 bucket configured in config/s3Upload.js
// File URLs returned are now S3 URLs instead of local paths.
// ================================================================================

// Step 1: Initiate Phone Verification
router.post('/signup/initiate', physioSignupController.initiatePhoneVerification);

// Step 1: Verify OTP
router.post('/signup/verify-otp', physioSignupController.verifyOTP);

// Step 2: Update Basic Details
router.put('/signup/:physioId/basic-details', uploadProfilePicture.single('profilePicture'), physioSignupController.updateBasicDetails);

// Step 3: Update Bank Details (with UPI ID, no file upload)
router.put('/signup/:physioId/bank-details', physioSignupController.updateBankDetails);

// Step 3: Validate UPI ID with Razorpay
router.post('/validate-upi', physioSignupController.validateUPI);

// Step 4: Upload Documents and Accept Terms
router.put('/signup/:physioId/documents',
  (req, res, next) => {
    console.log('[physioSignupRoutes] Document upload route triggered');
    console.log('[physioSignupRoutes] Headers:', req.headers);
    console.log('[physioSignupRoutes] Content-Type:', req.get('content-type'));
    
    uploadMultipleDocuments.fields([
      { name: 'governmentId', maxCount: 1 },
      { name: 'educationCertificate', maxCount: 1 },
      { name: 'registrationCertificate', maxCount: 1 },
      { name: 'experienceCertificate', maxCount: 1 },
      { name: 'addressProof', maxCount: 1 }
    ])(req, res, (err) => {
      if (err) {
        console.error('[physioSignupRoutes] Multer error:', err.message);
        console.error('[physioSignupRoutes] Error type:', err.name);
        console.error('[physioSignupRoutes] Error code:', err.code);
        console.error('[physioSignupRoutes] Error field:', err.field);
        console.error('[physioSignupRoutes] Full error:', err);
        return res.status(400).json({ 
          success: false, 
          message: 'File upload error: ' + err.message,
          errorType: err.name
        });
      }
      console.log('[physioSignupRoutes] Files uploaded to S3:', req.files ? Object.keys(req.files) : 'No files');
      next();
    });
  },
  physioSignupController.uploadDocuments
);

// Step 5: Generate Consent Form
router.get('/signup/:physioId/consent-form', physioSignupController.generateConsentForm);

// Step 5: Submit Consent Form
router.post('/signup/:physioId/submit-consent',
  (req, res, next) => {
    console.log('[physioSignupRoutes] Submit consent route triggered');
    console.log('[physioSignupRoutes] Headers:', req.headers);
    console.log('[physioSignupRoutes] Content-Type:', req.get('content-type'));
    next();
  },
  uploadConsentForm.single('signedConsentForm'),
  (req, res, next) => {
    console.log('[physioSignupRoutes] Files uploaded in middleware:', !!req.file);
    next();
  },
  physioSignupController.submitConsentForm
);

// Step 6: Generate Service Agreement PDF
router.get('/signup/:physioId/generate-service-agreement', physioSignupController.generateServiceAgreementPDF);

// Step 6: Download Service Agreement PDF (auto-download in browser)
router.get('/signup/:physioId/download-service-agreement', physioSignupController.downloadServiceAgreementPDF);

// Step 6: Update Specialization & Experience
router.put('/signup/:physioId/specialization-details', physioSignupController.updateSpecializationDetails);

// Get Current Step (for resumable flow)
router.get('/signup/:physioId/current-step', physioSignupController.getCurrentStep);

// Check existing signup by phone number
router.get('/signup/check/:phoneNumber', physioSignupController.checkExistingSignup);

// Get signup progress by phone number
router.get('/signup/progress/:phoneNumber', physioSignupController.getSignupProgress);

// Get complete physio details by ID
router.get('/signup/:physioId/details', physioSignupController.getPhysioDetails);

// Health check endpoint
router.get('/health', (req, res) => {
  console.log('[physioSignupRoutes] Health check requested');
  res.json({ success: true, message: 'Physio signup API is running', timestamp: new Date().toISOString() });
});

// Test endpoint to verify routing
router.get('/test', (req, res) => {
  console.log('[physioSignupRoutes] Test endpoint called');
  res.json({ success: true, message: 'Physio signup routes are working' });
});

module.exports = router;
