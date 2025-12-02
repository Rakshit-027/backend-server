# Offline Booking Backend - Quick Start Guide

## 📋 What's Implemented

A complete, production-ready backend for the offline appointment booking system with:

### ✅ Models (Database)
1. **OfflineCenter.js** - Stores physiotherapy centers information
2. **TimeSlot.js** - Manages available appointment time slots
3. **OfflineAppointment.js** - Records patient appointment bookings

### ✅ Controller (Business Logic)
**offlineBookingController.js** with 15 functions:
- Centers: `getAllCenters`, `getCenterById`, `createCenter`, `updateCenter`
- Slots: `getSlotsByCenter`, `createSlot`, `createBulkSlots`
- Appointments: `createAppointment`, `getPatientAppointments`, `getAppointmentById`, `cancelAppointment`
- Admin: `getAllAppointments`, `confirmAppointment`, `rejectAppointment`, `completeAppointment`, `getStatistics`

### ✅ Routes (API Endpoints)
**offlineBookingRoutes.js** with 20 endpoints:
- 3 Public endpoints (no auth)
- 5 Patient endpoints (requires auth)
- 12 Admin endpoints (requires auth)

### ✅ Integration
- Routes registered in `backend/app.js`
- Uses existing auth middleware
- Integrates with notification system
- All endpoints documented

---

## 🚀 Getting Started

### Step 1: Navigate to Backend Directory
```bash
cd backend
```

### Step 2: Verify Dependencies
Ensure `package.json` has mongoose (it should already):
```bash
npm list mongoose
```

If not installed:
```bash
npm install mongoose
```

### Step 3: Seed Initial Data (Optional but Recommended)
This creates 3 sample centers and 14 days of time slots:
```bash
node scripts/seedOfflineBooking.js
```

**Output:**
```
Connected to MongoDB
Cleared existing data
Created 3 centers
Created 504 time slots
Seed data inserted successfully!
```

### Step 4: Start Backend Server
```bash
npm start
```

**Expected Output:**
```
Server running on port 5000
Database connected
```

---

## 📱 Testing the API

### Using Postman or Insomnia

#### 1. Get All Centers (No Auth Required)
```
GET http://localhost:5000/api/offline-centers
```

**Expected Response:**
```json
[
  {
    "_id": "...",
    "name": "Dhantoli Center",
    "address": "Plot No. 100, Dhantoli Road",
    "city": "Nagpur",
    "phone": "9999999999",
    ...
  }
]
```

#### 2. Get Slots for a Center (No Auth Required)
```
GET http://localhost:5000/api/offline-slots/{centerId}
```

Replace `{centerId}` with the ID from step 1 response.

**Expected Response:**
```json
[
  {
    "_id": "...",
    "date": "2025-10-27",
    "time": "09:00 AM",
    "capacity": 2,
    "booked": 0,
    "status": "available"
  },
  ...
]
```

#### 3. Create Appointment (Auth Required)
```
POST http://localhost:5000/api/offline-appointments
Content-Type: application/json
Authorization: Bearer YOUR_JWT_TOKEN
```

**Body:**
```json
{
  "patientName": "John Doe",
  "patientPhone": "9876543210",
  "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
  "centerName": "Dhantoli Center",
  "slotId": "64a1b2c3d4e5f6g7h8i9j0k2",
  "date": "2025-10-27",
  "time": "09:00 AM"
}
```

**Expected Response:**
```json
{
  "message": "Appointment created successfully",
  "bookingId": "...",
  "appointment": {
    "_id": "...",
    "status": "pending",
    "patientName": "John Doe",
    ...
  }
}
```

---

## 🔗 Frontend Integration

The frontend `OfflineBookingScreen.js` is already configured to use these endpoints:

### Fetches Centers
```javascript
const response = await axios.get(`${API_BASE_URL}/offline-centers`);
```

### Fetches Slots
```javascript
const response = await axios.get(`${API_BASE_URL}/offline-slots/${centerId}`);
```

### Creates Appointment
```javascript
const response = await axios.post(`${API_BASE_URL}/offline-appointments`, bookingData, {
  headers: { Authorization: `Bearer ${userToken}` }
});
```

**No frontend changes needed!** The frontend will automatically work once backend is running.

---

## 📊 Admin Dashboard Features

### View All Appointments
```
GET http://localhost:5000/api/admin/appointments?status=pending
```

### Approve Appointment
```
PUT http://localhost:5000/api/admin/appointments/{appointmentId}/confirm
Authorization: Bearer ADMIN_TOKEN
```

### Reject Appointment
```
PUT http://localhost:5000/api/admin/appointments/{appointmentId}/reject
Authorization: Bearer ADMIN_TOKEN
Body: { "rejectionReason": "Center full" }
```

### View Statistics
```
GET http://localhost:5000/api/admin/statistics
Authorization: Bearer ADMIN_TOKEN
```

---

## 🗂️ File Structure

```
backend/
├── models/
│   ├── OfflineCenter.js          (NEW)
│   ├── TimeSlot.js               (NEW)
│   └── OfflineAppointment.js     (NEW)
├── controllers/
│   └── offlineBookingController.js   (NEW - 15 functions)
├── routes/
│   └── offlineBookingRoutes.js       (NEW - 20 endpoints)
├── scripts/
│   └── seedOfflineBooking.js         (NEW - seed data)
├── app.js                        (UPDATED - registered routes)
└── OFFLINE_BOOKING_API_DOCUMENTATION.md  (NEW - full API docs)
```

---

## 🔐 Authentication

### Public Endpoints (No Token Required)
- `GET /offline-centers`
- `GET /offline-centers/:centerId`
- `GET /offline-slots/:centerId`

### Protected Endpoints (Token Required)
All appointment creation and management requires:
```
Authorization: Bearer <JWT_TOKEN>
```

The token must be obtained after patient login through the auth flow.

---

## ⚙️ Configuration

All configuration is in `backend/db/connection.js`:
- MongoDB URI: `MONGO_URI` environment variable
- Default: `mongodb://localhost:27017/physiophy`

---

## 🐛 Troubleshooting

### Issue: "Center not found" error
**Solution:** Make sure to run the seed script first:
```bash
node scripts/seedOfflineBooking.js
```

### Issue: "Cannot read property 'phoneNumber' of undefined"
**Solution:** Ensure you're using the correct Authorization header with a valid JWT token.

### Issue: Slots not appearing
**Solution:** 
1. Verify seed script ran successfully
2. Check MongoDB is running
3. Ensure date is within next 14 days

### Issue: Connection timeout
**Solution:**
1. Check MongoDB service is running
2. Verify MongoDB URI in `.env` file
3. Check MongoDB port (default: 27017)

---

## 📝 Sample Test Workflow

1. **Fetch Centers:**
   ```bash
   curl http://localhost:5000/api/offline-centers
   ```

2. **Copy center ID from response**

3. **Fetch Slots:**
   ```bash
   curl http://localhost:5000/api/offline-slots/{centerId}
   ```

4. **Copy slot ID from response**

5. **Create Appointment** (with JWT token):
   ```bash
   curl -X POST http://localhost:5000/api/offline-appointments \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer YOUR_TOKEN" \
     -d '{
       "patientName": "Test User",
       "patientPhone": "9999999999",
       "centerId": "{centerId}",
       "centerName": "Dhantoli Center",
       "slotId": "{slotId}",
       "date": "2025-10-27",
       "time": "09:00 AM"
     }'
   ```

---

## ✨ Features Overview

| Feature | Status | Details |
|---------|--------|---------|
| Centers Management | ✅ Complete | Create, read, update centers |
| Time Slots | ✅ Complete | Individual or bulk slot creation |
| Appointments | ✅ Complete | Book, cancel, view appointments |
| Status Tracking | ✅ Complete | pending → confirmed → completed |
| Admin Controls | ✅ Complete | Approve/reject appointments |
| Statistics | ✅ Complete | View appointment analytics |
| Notifications | ✅ Complete | Auto-notify on status changes |
| Validation | ✅ Complete | All inputs validated |
| Error Handling | ✅ Complete | Comprehensive error messages |
| Documentation | ✅ Complete | Full API docs included |

---

## 🎯 Next Steps

1. ✅ **Backend running** - You've got it!
2. ✅ **Database seeded** - Run seed script
3. ✅ **Frontend working** - Already configured
4. 🔄 **Test flow** - Use Postman or app
5. 📊 **Monitor** - Check admin dashboard

---

## 📞 Support

For issues or questions:
1. Check `OFFLINE_BOOKING_API_DOCUMENTATION.md` for detailed API reference
2. Verify MongoDB connection
3. Check server logs for detailed error messages
4. Ensure all required fields are provided in requests

---

**Everything is ready to go! Start the backend and test the offline booking flow.** 🚀
