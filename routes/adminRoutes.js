const express = require('express');
const router = express.Router();
console.log('[adminRoutes] Loading models...');
const Admin = require('../models/Admin');
console.log('[adminRoutes] Admin model loaded');
const Physiotherapist = require('../models/Physiotherapist');
console.log('[adminRoutes] Physiotherapist model loaded');
const Patient = require('../models/Patient');
console.log('[adminRoutes] Patient model loaded');
const Doctor = require('../models/Doctor');
console.log('[adminRoutes] Doctor model loaded');
const Booking = require('../models/Booking');
console.log('[adminRoutes] Booking model loaded');
const HomeVisitBooking = require('../models/HomeVisitBooking');
console.log('[adminRoutes] HomeVisitBooking model loaded');
const OfflineBooking = require('../models/OfflineBooking');
console.log('[adminRoutes] OfflineBooking model loaded');
const OnlineBooking = require('../models/OnlineBooking');
console.log('[adminRoutes] OnlineBooking model loaded');
const { PackagePrice, getPackagePrice } = require('../models/PhysiotherapyPackages');
console.log('[adminRoutes] PackagePrice utilities loaded');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

console.log('[adminRoutes] All dependencies loaded, defining routes...');

// Generate JWT
const generateToken = (id, role, email) => {
  return jwt.sign({ id, role, email }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// Admin: Get All Doctors
router.get('/admin/doctors', async (req, res) => {
  try {
    const doctors = await Doctor.find({});
    console.log(`Fetched ${doctors.length} doctors for admin`);
    res.json(doctors);
  } catch (error) {
    console.error(`Error fetching doctors for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch doctors: ${error.message}` });
  }
});

// Admin: Get Pending Doctors
router.get('/admin/doctors/pending', async (req, res) => {
  try {
    const doctors = await Doctor.find({ status: 'pending' });
    console.log(`Fetched ${doctors.length} pending doctors for admin`);
    res.json(doctors);
  } catch (error) {
    console.error(`Error fetching pending doctors for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch pending doctors: ${error.message}` });
  }
});

// Admin: Get Approved Doctors
router.get('/admin/doctors/approved', async (req, res) => {
  try {
    const doctors = await Doctor.find({ status: 'active' });
    console.log(`Fetched ${doctors.length} approved doctors for admin`);
    res.json(doctors);
  } catch (error) {
    console.error(`Error fetching approved doctors for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch approved doctors: ${error.message}` });
  }
});

// Admin: Verify/Reject Doctor
router.post('/admin/verify-doctor', async (req, res) => {
  const { phoneNumber, status } = req.body;
  if (!phoneNumber || !status) {
    console.log(`Missing fields in verify-doctor: ${JSON.stringify(req.body)}`);
    return res.status(400).json({ success: false, error: 'Phone number and status are required' });
  }
  if (!['active', 'inactive', 'pending'].includes(status)) {
    console.log(`Invalid status: ${status}`);
    return res.status(400).json({ success: false, error: 'Status must be "active", "inactive", or "pending"' });
  }
  try {
    await Doctor.updateOne(
      { phoneNumber },
      { $set: { status } }
    );
    console.log(`Doctor ${phoneNumber} status updated to ${status}`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error updating doctor ${phoneNumber} status:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update doctor status: ${error.message}` });
  }
});

// Admin: Update Doctor
router.put('/admin/doctors/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  const updateData = req.body;
  try {
    const doctor = await Doctor.findOneAndUpdate(
      { phoneNumber },
      { $set: updateData },
      { new: true }
    );
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }
    console.log(`Doctor ${phoneNumber} updated`);
    res.json(doctor);
  } catch (error) {
    console.error(`Error updating doctor ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update doctor: ${error.message}` });
  }
});

// Admin: Get All Physiotherapists
router.get('/admin/physiotherapists', async (req, res) => {
  try {
    console.log('[Admin API - Route Hit] Fetching all physiotherapists...');
    console.log('[Admin API - Route Hit] Physiotherapist model:', typeof Physiotherapist);
    const physios = await Physiotherapist.find({});
    console.log(`[Admin API - Route Hit] Fetched ${physios.length} physiotherapists for admin`);
    // Map to include legacy `status` field for backward compatibility with frontend
    const mapped = physios.map(p => {
      const obj = p.toObject ? p.toObject() : { ...p };
      obj.status = obj.status || obj.applicationStatus || 'in_progress';
      return obj;
    });
    res.json(mapped);
  } catch (error) {
    console.error(`[Admin API - Route Hit] Error fetching physiotherapists for admin:`, error.message);
    console.error('[Admin API - Route Hit] Full error:', error);
    res.status(500).json({ success: false, error: `Failed to fetch physiotherapists: ${error.message}` });
  }
});

// Admin: Get Approved Physiotherapists (handles both new and legacy status fields)
router.get('/admin/physiotherapists/approved', async (req, res) => {
  try {
    // Support both new `applicationStatus` and legacy `status` fields
    const physios = await Physiotherapist.find({
      $or: [
        { applicationStatus: 'verified' },
        { status: 'verified' },
        { status: 'active' }
      ]
    });
    console.log(`Fetched ${physios.length} approved physiotherapists for admin`);
    const mapped = physios.map(p => {
      const obj = p.toObject ? p.toObject() : { ...p };
      obj.status = obj.status || obj.applicationStatus || 'in_progress';
      return obj;
    });
    res.json(mapped);
  } catch (error) {
    console.error(`Error fetching approved physiotherapists for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch approved physiotherapists: ${error.message}` });
  }
});

// Admin: Get All Patients
router.get('/admin/patients', async (req, res) => {
  try {
    console.log('[Admin API] Fetching all patients...');
    const patients = await Patient.find({});
    console.log(`[Admin API] Fetched ${patients.length} patients for admin`);
    res.json(patients);
  } catch (error) {
    console.error(`[Admin API] Error fetching patients for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch patients: ${error.message}` });
  }
});

// Admin: Update Patient
router.put('/admin/patients/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  const updateData = req.body;
  try {
    // Handle referredBy update
    if (updateData.referredBy !== undefined) {
      const patient = await Patient.findOne({ phoneNumber });
      if (patient) {
        const oldReferredBy = patient.referredBy;
        if (oldReferredBy && oldReferredBy.toString() !== updateData.referredBy) {
          // Remove from old doctor's referredPatients
          await Doctor.updateOne(
            { _id: oldReferredBy },
            { $pull: { referredPatients: patient._id } }
          );
        }
        if (updateData.referredBy) {
          // Add to new doctor's referredPatients
          const doctor = await Doctor.findById(updateData.referredBy);
          if (doctor) {
            updateData.referredDoctorName = doctor.fullName;
            if (!doctor.referredPatients.includes(patient._id)) {
              doctor.referredPatients.push(patient._id);
              await doctor.save();
            }
          }
        } else {
          updateData.referredDoctorName = undefined;
        }
      }
    }
    const patient = await Patient.findOneAndUpdate(
      { phoneNumber },
      { $set: updateData },
      { new: true }
    );
    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }
    console.log(`Patient ${phoneNumber} updated`);
    res.json(patient);
  } catch (error) {
    console.error(`Error updating patient ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update patient: ${error.message}` });
  }
});

// Admin: Get All Bookings
router.get('/admin/bookings', async (req, res) => {
  try {
    console.log('[Admin API] Fetching all bookings across models...');

    // Fetch all booking types in parallel
    const [regular, homeVisits, offline, online] = await Promise.all([
      Booking.find({}),
      HomeVisitBooking.find({}),
      OfflineBooking.find({}),
      OnlineBooking.find({}),
    ]);

    console.log(`[Admin API] Fetched counts - regular: ${regular.length}, homeVisit: ${homeVisits.length}, offline: ${offline.length}, online: ${online.length}`);

    // Normalize each booking to include an `id` and `bookingType` field so frontend can render uniformly
    const norm = [];

    regular.forEach(b => norm.push({ id: b._id.toString(), bookingType: b.serviceType || 'regular', model: 'regular', ...b.toObject() }));
    homeVisits.forEach(b => norm.push({ id: b._id.toString(), bookingType: b.bookingType || 'home_visit', model: 'home_visit', ...b.toObject() }));
    offline.forEach(b => norm.push({ id: b._id.toString(), bookingType: b.bookingType || 'offline_appointment', model: 'offline', ...b.toObject() }));
    online.forEach(b => norm.push({ id: b._id.toString(), bookingType: b.bookingType || 'online_consultation', model: 'online', ...b.toObject() }));

    // Sort by createdAt (newest first) if present
    norm.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });

    res.json(norm);
  } catch (error) {
    console.error(`[Admin API] Error fetching bookings for admin:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch bookings: ${error.message}` });
  }
});

// Admin: Get Home Visit Bookings (separate endpoint for frontend compatibility)
router.get('/admin/home-visit-bookings', async (req, res) => {
  try {
    const homeVisits = await HomeVisitBooking.find({});
    const mapped = homeVisits.map(b => ({ id: b._id.toString(), bookingType: b.bookingType || 'home_visit', ...b.toObject() }));
    res.json(mapped);
  } catch (error) {
    console.error('Error fetching home visit bookings:', error.message);
    res.status(500).json({ success: false, error: `Failed to fetch home visit bookings: ${error.message}` });
  }
});

// Admin: Get Offline Bookings
router.get('/admin/offline-bookings', async (req, res) => {
  try {
    const offline = await OfflineBooking.find({});
    const mapped = offline.map(b => ({ id: b._id.toString(), bookingType: b.bookingType || 'offline_appointment', ...b.toObject() }));
    res.json(mapped);
  } catch (error) {
    console.error('Error fetching offline bookings:', error.message);
    res.status(500).json({ success: false, error: `Failed to fetch offline bookings: ${error.message}` });
  }
});

// Admin: Get Online Bookings
router.get('/admin/online-bookings', async (req, res) => {
  try {
    const online = await OnlineBooking.find({});
    const mapped = online.map(b => ({ id: b._id.toString(), bookingType: b.bookingType || 'online_consultation', ...b.toObject() }));
    res.json(mapped);
  } catch (error) {
    console.error('Error fetching online bookings:', error.message);
    res.status(500).json({ success: false, error: `Failed to fetch online bookings: ${error.message}` });
  }
});

// Admin: Approve/Reject Physiotherapist
router.post('/admin/verify-physio', async (req, res) => {
  const { phoneNumber, status } = req.body;
  if (!phoneNumber || !status) {
    console.log(`Missing fields in verify-physio: ${JSON.stringify(req.body)}`);
    return res.status(400).json({ success: false, error: 'Phone number and status are required' });
  }
  if (!['verified', 'rejected'].includes(status)) {
    console.log(`Invalid status: ${status}`);
    return res.status(400).json({ success: false, error: 'Status must be "verified" or "rejected"' });
  }
  try {
    // Update the new applicationStatus field while keeping a legacy `status` field in documents
    await Physiotherapist.updateOne(
      { phoneNumber },
      { $set: { applicationStatus: status, status } }
    );
    console.log(`Physiotherapist ${phoneNumber} applicationStatus updated to ${status}`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error updating physiotherapist ${phoneNumber} status:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update physiotherapist status: ${error.message}` });
  }
});

// Admin: Update Physiotherapist
router.put('/admin/physiotherapists/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  const updateData = { ...req.body };
  // If yearsOfExperience is provided, compute designation to persist
  try {
    if (typeof updateData.yearsOfExperience !== 'undefined' && updateData.yearsOfExperience !== null) {
      const expNum = parseInt(updateData.yearsOfExperience || 0, 10) || 0;
      updateData.designation = expNum >= 3 ? 'Senior' : 'Junior';
      console.log('[adminRoutes] Computed designation for admin update:', updateData.designation);
    }
  } catch (e) {
    console.warn('[adminRoutes] Could not compute designation from yearsOfExperience:', e.message || e);
  }
  try {
    const physio = await Physiotherapist.findOneAndUpdate(
      { phoneNumber },
      { $set: updateData },
      { new: true }
    );
    if (!physio) {
      return res.status(404).json({ success: false, error: 'Physiotherapist not found' });
    }
    console.log(`Physiotherapist ${phoneNumber} updated`);
    const obj = physio.toObject ? physio.toObject() : { ...physio };
    obj.status = obj.status || obj.applicationStatus || 'in_progress';
    res.json(obj);
  } catch (error) {
    console.error(`Error updating physiotherapist ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update physiotherapist: ${error.message}` });
  }
});

// Admin: Get packages for a physiotherapist by phone
router.get('/admin/physio-packages/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    const physio = await Physiotherapist.findOne({ phoneNumber });
    if (!physio) {
      // Return an empty-but-valid package response instead of 404 so frontend
      // does not fail with an AxiosError when a physio record isn't present.
      const emptyPackages = { perConsultation: 0, sevenDays: 0, fourteenDays: 0, twentyFiveDays: 0 };
      const emptySessionCounts = { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
      console.warn(`[adminRoutes] Physio not found for ${phoneNumber} — returning empty packages`);
      return res.json({ success: true, packages: emptyPackages, sessionCounts: emptySessionCounts, source: 'not_found' });
    }

    // If physio has custom packages set, return them
    if (physio.packages && physio.packages.perConsultation) {
      const packages = {
        perConsultation: physio.packages.perConsultation || 0,
        sevenDays: physio.packages.sevenDays || 0,
        fourteenDays: physio.packages.fourteenDays || 0,
        twentyFiveDays: physio.packages.twentyFiveDays || 0,
      };
      const sessionCounts = physio.sessionCounts || { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
      return res.json({ success: true, packages, sessionCounts, source: 'physio' });
    }

    // Otherwise, try to fetch default pricing from PackagePrice / physiotherapyPackages helpers
    // Determine designation and specialization
    let designation = physio.designation;
    if (!designation) {
      const exp = parseInt(physio.yearsOfExperience || physio.experience || 0, 10) || 0;
      designation = exp >= 3 ? 'Senior' : 'Junior';
    }

    let specialization = physio.specialization || physio.specializations || '';
    if (Array.isArray(specialization)) specialization = specialization[0];
    if (typeof specialization === 'string') specialization = specialization.split(',')[0].trim();
    if (!specialization) specialization = 'Orthopedic';

    // First try in-memory helper
    const defaultPrice = getPackagePrice(designation, specialization);
    if (defaultPrice) {
      const packages = {
        perConsultation: defaultPrice.perConsultation || 0,
        sevenDays: defaultPrice.packages?.sevenDays || 0,
        fourteenDays: defaultPrice.packages?.fourteenDays || 0,
        twentyFiveDays: defaultPrice.packages?.twentyFiveDays || 0,
      };
      const sessionCounts = physio.sessionCounts || { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
      return res.json({ success: true, packages, sessionCounts, source: 'defaults' });
    }

    // Fallback: check database collection packagePrices
    try {
      const dbPrice = await PackagePrice.findOne({ designation, specialization });
      if (dbPrice) {
        const packages = {
          perConsultation: dbPrice.perConsultation || 0,
          sevenDays: dbPrice.packages?.sevenDays || 0,
          fourteenDays: dbPrice.packages?.fourteenDays || 0,
          twentyFiveDays: dbPrice.packages?.twentyFiveDays || 0,
        };
        const sessionCounts = physio.sessionCounts || { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
        return res.json({ success: true, packages, sessionCounts, source: 'db' });
      }
    } catch (dbErr) {
      console.error('Error querying PackagePrice collection:', dbErr.message);
    }

    // Final fallback: empty packages
    const emptyPackages = { perConsultation: 0, sevenDays: 0, fourteenDays: 0, twentyFiveDays: 0 };
    const sessionCounts = physio.sessionCounts || { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
    res.json({ success: true, packages: emptyPackages, sessionCounts, source: 'none' });
  } catch (error) {
    console.error(`Error fetching physio packages for ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch packages: ${error.message}` });
  }
});

  // Admin: Get all package defaults (merge code defaults and DB entries)
  router.get('/admin/packages', async (req, res) => {
    try {
      // Fetch DB entries
      const dbPackages = await PackagePrice.find({}).lean();

      // Build code defaults list from in-memory physiotherapyPackages
      const codeDefaults = [];
      const pkgModule = require('../models/PhysiotherapyPackages');
      const designations = Object.keys(pkgModule.physiotherapyPackages || {});
      designations.forEach((des) => {
        const specs = pkgModule.physiotherapyPackages[des];
        Object.keys(specs || {}).forEach((spec) => {
          const p = specs[spec];
          codeDefaults.push({
            designation: des,
            specialization: spec,
            perConsultation: p.perConsultation,
            packages: p.packages,
            isFromCode: true
          });
        });
      });

      // Mark DB entries as not-from-code
      const formattedDb = dbPackages.map(d => ({ ...d, isFromCode: false }));

      // Merge: prefer DB entries when specialization+designation matches
      const merged = [...formattedDb];
      codeDefaults.forEach(cd => {
        const exists = formattedDb.find(d => d.designation === cd.designation && d.specialization === cd.specialization);
        if (!exists) merged.push(cd);
      });

      res.json(merged);
    } catch (error) {
      console.error('Error fetching admin packages list:', error.message);
      res.status(500).json({ success: false, error: `Failed to fetch packages list: ${error.message}` });
    }
  });

  // Admin: Create a PackagePrice (used when creating DB override for a default)
  router.post('/admin/packages', async (req, res) => {
    try {
      const { designation, specialization, perConsultation, packages } = req.body;
      if (!designation || !specialization || perConsultation == null || !packages) {
        return res.status(400).json({ success: false, message: 'designation, specialization, perConsultation and packages are required' });
      }

      const existing = await PackagePrice.findOne({ designation, specialization });
      if (existing) {
        return res.status(400).json({ success: false, message: 'Package for this designation and specialization already exists' });
      }

      const newPkg = new PackagePrice({ designation, specialization, perConsultation, packages });
      await newPkg.save();
      res.json({ success: true, message: 'Package created', data: newPkg });
    } catch (error) {
      console.error('Error creating package:', error.message);
      res.status(500).json({ success: false, error: `Failed to create package: ${error.message}` });
    }
  });

  // Admin: Update a PackagePrice by id
  router.put('/admin/packages/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const update = req.body;
      const pkg = await PackagePrice.findByIdAndUpdate(id, { $set: update, $currentDate: { updatedAt: true } }, { new: true });
      if (!pkg) return res.status(404).json({ success: false, message: 'Package not found' });
      res.json({ success: true, message: 'Package updated', data: pkg });
    } catch (error) {
      console.error('Error updating package:', error.message);
      res.status(500).json({ success: false, error: `Failed to update package: ${error.message}` });
    }
  });

// Admin: Get default packages by designation + specialization (no phone number required)
router.get('/admin/physio-packages', async (req, res) => {
  try {
    // Expect query params: ?designation=Senior&specialization=Orthopedic
    let { designation, specialization } = req.query;
    if (!designation || !specialization) {
      return res.status(400).json({ success: false, message: 'designation and specialization query parameters are required' });
    }

    designation = String(designation).trim();
    specialization = String(specialization).trim();

    // Try in-memory helper first
    const defaultPrice = getPackagePrice(designation, specialization);
    if (defaultPrice) {
      const packages = {
        perConsultation: defaultPrice.perConsultation || 0,
        sevenDays: defaultPrice.packages?.sevenDays || 0,
        fourteenDays: defaultPrice.packages?.fourteenDays || 0,
        twentyFiveDays: defaultPrice.packages?.twentyFiveDays || 0,
      };
      const sessionCounts = { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
      return res.json({ success: true, packages, sessionCounts, source: 'defaults' });
    }

    // Fallback to DB lookup
    try {
      const dbPrice = await PackagePrice.findOne({ designation, specialization });
      if (dbPrice) {
        const packages = {
          perConsultation: dbPrice.perConsultation || 0,
          sevenDays: dbPrice.packages?.sevenDays || 0,
          fourteenDays: dbPrice.packages?.fourteenDays || 0,
          twentyFiveDays: dbPrice.packages?.twentyFiveDays || 0,
        };
        const sessionCounts = { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
        return res.json({ success: true, packages, sessionCounts, source: 'db' });
      }
    } catch (dbErr) {
      console.error('Error querying PackagePrice collection for defaults:', dbErr.message);
    }

    // Final fallback
    const emptyPackages = { perConsultation: 0, sevenDays: 0, fourteenDays: 0, twentyFiveDays: 0 };
    const sessionCounts = { sevenDays: 7, fourteenDays: 14, twentyFiveDays: 25 };
    res.json({ success: true, packages: emptyPackages, sessionCounts, source: 'none' });
  } catch (error) {
    console.error('Error fetching default physio packages:', error.message);
    res.status(500).json({ success: false, error: `Failed to fetch default packages: ${error.message}` });
  }
});

// Admin: Update physiotherapist packages
router.put('/admin/update-physio-packages', async (req, res) => {
  try {
    const { physioPhone, packages, sessionCounts } = req.body;
    if (!physioPhone || !packages) return res.status(400).json({ success: false, message: 'physioPhone and packages are required' });

    const physio = await Physiotherapist.findOne({ phoneNumber: physioPhone });
    if (!physio) return res.status(404).json({ success: false, message: 'Physiotherapist not found' });

    // Update fields
    physio.packages = {
      perConsultation: packages.perConsultation || physio.packages?.perConsultation || 0,
      sevenDays: packages.sevenDays || physio.packages?.sevenDays || 0,
      fourteenDays: packages.fourteenDays || physio.packages?.fourteenDays || 0,
      twentyFiveDays: packages.twentyFiveDays || physio.packages?.twentyFiveDays || 0,
    };

    if (sessionCounts) {
      physio.sessionCounts = {
        sevenDays: sessionCounts.sevenDays || physio.sessionCounts?.sevenDays || 7,
        fourteenDays: sessionCounts.fourteenDays || physio.sessionCounts?.fourteenDays || 14,
        twentyFiveDays: sessionCounts.twentyFiveDays || physio.sessionCounts?.twentyFiveDays || 25,
      };
    }

    await physio.save();
    res.json({ success: true, message: 'Packages updated successfully' });
  } catch (error) {
    console.error('Error updating physio packages:', error.message);
    res.status(500).json({ success: false, error: `Failed to update packages: ${error.message}` });
  }
});

// ===== Document Verification Routes =====

// Admin: Get Physiotherapists with Pending Documents
router.get('/admin/physiotherapists/documents/pending', async (req, res) => {
  try {
    // Query by applicationStatus which is the authoritative field in the model
    const physios = await Physiotherapist.find({ applicationStatus: 'pending_verification' });
    console.log(`Fetched ${physios.length} physiotherapists with pending documents`);
    const mapped = physios.map(p => {
      const obj = p.toObject ? p.toObject() : { ...p };
      obj.status = obj.status || obj.applicationStatus || 'in_progress';
      return obj;
    });
    res.json(mapped);
  } catch (error) {
    console.error(`Error fetching physiotherapists with pending documents:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch physiotherapists with pending documents: ${error.message}` });
  }
});

// Admin: Get Physiotherapist Documents
router.get('/admin/physiotherapist/:phoneNumber/documents', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    const physio = await Physiotherapist.findOne({ phoneNumber });
    if (!physio) {
      return res.status(404).json({ success: false, error: 'Physiotherapist not found' });
    }
    // Return full physiotherapist object (but include legacy `status' and normalize documents for frontend)
    const obj = physio.toObject ? physio.toObject() : { ...physio };
    obj.status = obj.status || obj.applicationStatus || 'in_progress';

    // Normalize documents: frontend expects objects like { url, status, rejectionReason?, idType? }
    const docTypes = ['governmentId', 'educationCertificate', 'registrationCertificate', 'experienceCertificate', 'addressProof'];
    obj.documents = obj.documents || {};

    docTypes.forEach((type) => {
      const nested = obj.documents[type];
      const topLevelUrl = obj[type];

      if (nested && (nested.url || nested.status || nested.rejectionReason)) {
        // already structured, ensure url exists if possible
        if (!nested.url && typeof topLevelUrl === 'string' && topLevelUrl) nested.url = topLevelUrl;
        obj.documents[type] = nested;
      } else if (typeof topLevelUrl === 'string' && topLevelUrl) {
        // build structured object from legacy top-level URL
        obj.documents[type] = { url: topLevelUrl, status: obj.applicationStatus === 'verified' ? 'approved' : 'pending' };
      } else {
        // missing
        obj.documents[type] = { url: '', status: 'missing' };
      }
    });

    // Profile picture verification normalization
    if (!obj.profilePictureVerification || !obj.profilePictureVerification.url) {
      obj.profilePictureVerification = obj.profilePictureVerification || {};
      obj.profilePictureVerification.url = obj.profilePictureVerification.url || obj.profilePicture || '';
      if (!obj.profilePictureVerification.status) {
        obj.profilePictureVerification.status = obj.applicationStatus === 'verified' ? 'approved' : (obj.profilePictureVerification.url ? 'pending' : 'missing');
      }
    }

    res.json(obj);
  } catch (error) {
    console.error(`Error fetching documents for physiotherapist ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch documents: ${error.message}` });
  }
});

// Admin: Verify Document
router.post('/admin/verify-document', async (req, res) => {
  const { phoneNumber, documentType, status, rejectionReason } = req.body;
  if (!phoneNumber || !documentType || !status) {
    return res.status(400).json({ success: false, error: 'Phone number, document type, and status are required' });
  }
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Status must be "approved" or "rejected"' });
  }
  try {
    // Update the specific document status in the physiotherapist's documents array
    const updateQuery = {};
    updateQuery[`documents.${documentType}.status`] = status;
    if (rejectionReason) {
      updateQuery[`documents.${documentType}.rejectionReason`] = rejectionReason;
    }
    
    await Physiotherapist.updateOne(
      { phoneNumber },
      { $set: updateQuery }
    );
    console.log(`Document ${documentType} for physiotherapist ${phoneNumber} updated to ${status}`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error updating document status:`, error.message);
    res.status(500).json({ success: false, error: `Failed to update document status: ${error.message}` });
  }
});

// Admin: Approve Physiotherapist
router.post('/admin/approve-physiotherapist', async (req, res) => {
  const { phoneNumber } = req.body;
  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: 'Phone number is required' });
  }
  try {
    await Physiotherapist.updateOne(
      { phoneNumber },
      { $set: { applicationStatus: 'verified', status: 'verified' } }
    );
    console.log(`Physiotherapist ${phoneNumber} approved (applicationStatus set to verified)`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error approving physiotherapist ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to approve physiotherapist: ${error.message}` });
  }
});

// Admin: Reject Physiotherapist
router.post('/admin/reject-physiotherapist', async (req, res) => {
  const { phoneNumber, rejectionReason } = req.body;
  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: 'Phone number is required' });
  }
  try {
    await Physiotherapist.updateOne(
      { phoneNumber },
      { $set: { applicationStatus: 'rejected', status: 'rejected', rejectionReason } }
    );
    console.log(`Physiotherapist ${phoneNumber} rejected (applicationStatus set to rejected)`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error rejecting physiotherapist ${phoneNumber}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to reject physiotherapist: ${error.message}` });
  }
});

// ===== User Details Routes =====

// Admin: Get User Details
router.get('/admin/user-details/:userType/:phoneNumber', async (req, res) => {
  const { userType, phoneNumber } = req.params;
  try {
    let user;
    if (userType === 'doctor') {
      user = await Doctor.findOne({ phoneNumber });
    } else if (userType === 'physiotherapist') {
      user = await Physiotherapist.findOne({ phoneNumber });
    } else if (userType === 'patient') {
      user = await Patient.findOne({ phoneNumber });
    } else {
      return res.status(400).json({ success: false, error: 'Invalid user type' });
    }
    
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    
    res.json(user);
  } catch (error) {
    console.error(`Error fetching user details:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch user details: ${error.message}` });
  }
});

// Admin Registration
router.post('/admin/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required' });
  }
  try {
    const hashedPassword = await bcrypt.hash(password, 10); // Hash with salt rounds = 10
    const newAdmin = new Admin({ email, password: hashedPassword, role: 'admin' });
    await newAdmin.save();
    res.json({ success: true, message: 'Admin registered successfully' });
  } catch (error) {
    console.error('Error registering admin:', error.message);
    res.status(500).json({ success: false, error: `Failed to register admin: ${error.message}` });
  }
});

// Admin Login
router.post('/admin/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required' });
  }
  try {
    const adminUser = await Admin.findOne({ email, role: 'admin' });
    if (!adminUser) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }
    const isPasswordValid = await bcrypt.compare(password, adminUser.password);
    if (isPasswordValid) {
      const token = generateToken(adminUser._id, adminUser.role, adminUser.email);
      console.log('Backend generated token:', token);
      console.log('Backend type of token:', typeof token);
      const responsePayload = { success: true, token, user: { id: adminUser._id, email: adminUser.email, role: adminUser.role } };
      console.log('Backend sending response:', responsePayload);
      res.json(responsePayload);
    } else {
      res.status(401).json({ success: false, error: 'Invalid credentials' });
    }
  } catch (error) {
    console.error('Error during admin login:', error.message);
    res.status(500).json({ success: false, error: `Failed to login: ${error.message}` });
  }
});

console.log('[adminRoutes] Route definitions complete, exporting router...');
module.exports = router;
