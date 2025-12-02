const express = require('express');
const router = express.Router();
const Patient = require('../models/Patient');
const { protect: auth } = require('../middleware/authMiddleware');
const mongoose = require('mongoose');

// Import S3 upload configuration for medical reports (replaces local multer storage)
const { uploadMedicalReport } = require('../config/s3Upload');

// ============ NOTE: Local file storage has been replaced with AWS S3 ============
// The old multer.diskStorage configuration has been removed.
// All medical reports now upload directly to S3 bucket.
// File URLs returned are now S3 URLs instead of local paths.
// ================================================================================

// Upload a medical report
router.post('/patients/:phoneNumber/reports', auth, uploadMedicalReport.single('report'), async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }
    
    console.log('File uploaded to S3:', req.file);
    
    // Get patient
    const patient = await Patient.findOne({ phoneNumber });
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }
    
    // Create report object with S3 URL
    const newReport = {
      id: new mongoose.Types.ObjectId().toString(),
      name: req.file.originalname,
      url: req.file.location, // S3 URL
      date: new Date().toISOString(),
      type: req.file.mimetype,
    };
    
    // Add report to patient's reports array
    if (!patient.medicalReports) {
      patient.medicalReports = [];
    }
    
    patient.medicalReports.push(newReport);
    await patient.save();
    
    res.status(201).json({
      message: 'Report uploaded successfully to S3',
      reportId: newReport.id,
      reportUrl: newReport.url
    });
    
  } catch (error) {
    console.error('Error uploading medical report:', error);
    res.status(500).json({ message: 'Failed to upload report', error: error.message });
  }
});

// Get all reports for a patient
router.get('/patients/:phoneNumber/reports', async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    console.log(`Fetching reports for patient with phone: ${phoneNumber}`);
    
    const patient = await Patient.findOne({ phoneNumber });
    if (!patient) {
      console.log(`Patient with phone ${phoneNumber} not found`);
      return res.status(404).json({ message: 'Patient not found' });
    }
    
    console.log(`Found ${patient.medicalReports?.length || 0} reports for patient ${patient.fullName}`);
    res.json(patient.medicalReports || []);
    
  } catch (error) {
    console.error('Error fetching medical reports:', error);
    res.status(500).json({ message: 'Failed to fetch reports', error: error.message });
  }
});

// Delete a report
router.delete('/patients/:phoneNumber/reports/:reportId', auth, async (req, res) => {
  try {
    const { phoneNumber, reportId } = req.params;
    
    const patient = await Patient.findOne({ phoneNumber });
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }
    
    const reportIndex = patient.medicalReports?.findIndex(r => r.id === reportId);
    if (reportIndex === -1 || reportIndex === undefined) {
      return res.status(404).json({ message: 'Report not found' });
    }
    
    // Get the report to delete the file
    const report = patient.medicalReports[reportIndex];
    
    // Remove the report from the array
    patient.medicalReports.splice(reportIndex, 1);
    await patient.save();
    
    // Delete the file if it exists
    if (report.url) {
      const filePath = path.join(__dirname, '..', report.url);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    res.json({ message: 'Report deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting medical report:', error);
    res.status(500).json({ message: 'Failed to delete report', error: error.message });
  }
});

module.exports = router;