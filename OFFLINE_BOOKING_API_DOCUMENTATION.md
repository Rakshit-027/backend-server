# Offline Booking Backend API Documentation

## Overview
Complete backend implementation for the offline appointment booking system with centers, time slots, and appointment management.

---

## Base URL
```
http://localhost:5000/api
```

---

## Endpoints

### 1. PUBLIC ENDPOINTS (No Authentication Required)

#### Get All Offline Centers
```
GET /offline-centers
```

**Response (200):**
```json
[
  {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k1",
    "name": "Dhantoli Center",
    "address": "Plot No. 100, Dhantoli Road",
    "city": "Nagpur",
    "state": "Maharashtra",
    "phone": "9999999999",
    "email": "dhantoli@physiophy.com",
    "latitude": 21.1344,
    "longitude": 79.0881,
    "services": ["Physiotherapy", "Rehabilitation", "Sports Medicine"],
    "capacity": 20,
    "status": "active",
    "operatingHours": {
      "monday": { "open": "09:00 AM", "close": "06:00 PM" },
      ...
    }
  }
]
```

---

#### Get Center by ID
```
GET /offline-centers/:centerId
```

**Response (200):**
```json
{
  "_id": "64a1b2c3d4e5f6g7h8i9j0k1",
  "name": "Dhantoli Center",
  ...
}
```

---

#### Get Available Slots for a Center
```
GET /offline-slots/:centerId
```

**Response (200):**
```json
[
  {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k2",
    "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
    "date": "2025-10-28",
    "time": "09:00 AM",
    "duration": 30,
    "capacity": 2,
    "booked": 1,
    "status": "available",
    "createdAt": "2025-10-26T10:00:00Z"
  },
  {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k3",
    "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
    "date": "2025-10-28",
    "time": "09:30 AM",
    "duration": 30,
    "capacity": 2,
    "booked": 0,
    "status": "available",
    "createdAt": "2025-10-26T10:00:00Z"
  }
]
```

---

### 2. PATIENT ENDPOINTS (Requires Authentication)

#### Create Offline Appointment
```
POST /offline-appointments
Authorization: Bearer <userToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "patientName": "John Doe",
  "patientPhone": "9876543210",
  "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
  "centerName": "Dhantoli Center",
  "slotId": "64a1b2c3d4e5f6g7h8i9j0k2",
  "date": "2025-10-28",
  "time": "09:00 AM",
  "appointmentNotes": "Back pain treatment needed"
}
```

**Response (201):**
```json
{
  "message": "Appointment created successfully",
  "bookingId": "64a1b2c3d4e5f6g7h8i9j0k4",
  "appointment": {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "patientPhoneNumber": "9876543210",
    "patientName": "John Doe",
    "patientPhone": "9876543210",
    "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
    "centerName": "Dhantoli Center",
    "slotId": "64a1b2c3d4e5f6g7h8i9j0k2",
    "date": "2025-10-28",
    "time": "09:00 AM",
    "status": "pending",
    "appointmentNotes": "Back pain treatment needed",
    "createdAt": "2025-10-26T12:00:00Z"
  }
}
```

---

#### Get Patient's Appointments
```
GET /patient/:patientPhone/appointments
Authorization: Bearer <userToken>
```

**Response (200):**
```json
[
  {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "patientPhoneNumber": "9876543210",
    "patientName": "John Doe",
    "centerId": {
      "_id": "64a1b2c3d4e5f6g7h8i9j0k1",
      "name": "Dhantoli Center",
      "address": "Plot No. 100, Dhantoli Road"
    },
    "date": "2025-10-28",
    "time": "09:00 AM",
    "status": "pending",
    "createdAt": "2025-10-26T12:00:00Z"
  }
]
```

---

#### Get Appointment Details
```
GET /appointments/:appointmentId
Authorization: Bearer <userToken>
```

**Response (200):**
```json
{
  "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
  "patientPhoneNumber": "9876543210",
  "patientName": "John Doe",
  "centerId": { ... },
  "slotId": { ... },
  "date": "2025-10-28",
  "time": "09:00 AM",
  "status": "pending",
  "createdAt": "2025-10-26T12:00:00Z"
}
```

---

#### Cancel Appointment
```
PUT /appointments/:appointmentId/cancel
Authorization: Bearer <userToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "cancellationReason": "Need to reschedule"
}
```

**Response (200):**
```json
{
  "message": "Appointment cancelled successfully",
  "appointment": {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "status": "cancelled",
    "adminNotes": "Need to reschedule"
  }
}
```

---

### 3. ADMIN ENDPOINTS (Requires Authentication)

#### Create Offline Center
```
POST /offline-centers
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "New Center",
  "address": "Plot No. 200, New Road",
  "city": "Nagpur",
  "state": "Maharashtra",
  "phone": "9111111111",
  "email": "new@physiophy.com",
  "latitude": 21.1500,
  "longitude": 79.0900,
  "services": ["Physiotherapy", "Rehabilitation"],
  "capacity": 15
}
```

**Response (201):**
```json
{
  "message": "Center created successfully",
  "center": { ... }
}
```

---

#### Update Center
```
PUT /offline-centers/:centerId
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Updated Center Name",
  "capacity": 25,
  "status": "active"
}
```

**Response (200):**
```json
{
  "message": "Center updated successfully",
  "center": { ... }
}
```

---

#### Create Time Slot
```
POST /offline-slots
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
  "date": "2025-10-28",
  "time": "10:00 AM",
  "duration": 30,
  "capacity": 2
}
```

**Response (201):**
```json
{
  "message": "Slot created successfully",
  "slot": { ... }
}
```

---

#### Create Bulk Time Slots
```
POST /offline-slots/bulk/create
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "centerId": "64a1b2c3d4e5f6g7h8i9j0k1",
  "dateRange": ["2025-10-28", "2025-11-04"],
  "timeSlots": ["09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM"],
  "capacity": 2
}
```

**Response (201):**
```json
{
  "message": "48 slots created successfully",
  "slots": [ ... ]
}
```

---

#### Get All Appointments
```
GET /admin/appointments?status=pending&centerId=64a1b2c3d4e5f6g7h8i9j0k1&startDate=2025-10-25&endDate=2025-10-31
Authorization: Bearer <adminToken>
```

**Query Parameters:**
- `status`: pending, confirmed, rejected, completed, cancelled
- `centerId`: Filter by center
- `startDate`: YYYY-MM-DD
- `endDate`: YYYY-MM-DD

**Response (200):**
```json
[
  {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "patientName": "John Doe",
    "patientPhoneNumber": "9876543210",
    "centerId": { ... },
    "date": "2025-10-28",
    "time": "09:00 AM",
    "status": "pending",
    "createdAt": "2025-10-26T12:00:00Z"
  }
]
```

---

#### Confirm Appointment
```
PUT /admin/appointments/:appointmentId/confirm
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "adminNotes": "Appointment confirmed by admin"
}
```

**Response (200):**
```json
{
  "message": "Appointment confirmed successfully",
  "appointment": {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "status": "confirmed",
    "confirmedAt": "2025-10-26T14:30:00Z"
  }
}
```

---

#### Reject Appointment
```
PUT /admin/appointments/:appointmentId/reject
Authorization: Bearer <adminToken>
Content-Type: application/json
```

**Request Body:**
```json
{
  "rejectionReason": "Center at full capacity",
  "adminNotes": "No availability"
}
```

**Response (200):**
```json
{
  "message": "Appointment rejected successfully",
  "appointment": {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "status": "rejected",
    "rejectionReason": "Center at full capacity"
  }
}
```

---

#### Mark Appointment as Completed
```
PUT /admin/appointments/:appointmentId/complete
Authorization: Bearer <adminToken>
```

**Response (200):**
```json
{
  "message": "Appointment marked as completed",
  "appointment": {
    "_id": "64a1b2c3d4e5f6g7h8i9j0k4",
    "status": "completed",
    "completedAt": "2025-10-28T10:00:00Z"
  }
}
```

---

#### Get Statistics
```
GET /admin/statistics?centerId=64a1b2c3d4e5f6g7h8i9j0k1&startDate=2025-10-01&endDate=2025-10-31
Authorization: Bearer <adminToken>
```

**Response (200):**
```json
{
  "totalAppointments": 45,
  "confirmedAppointments": 35,
  "pendingAppointments": 5,
  "rejectedAppointments": 3,
  "completedAppointments": 2
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "error": "Missing required fields"
}
```

### 404 Not Found
```json
{
  "error": "Center not found"
}
```

### 500 Internal Server Error
```json
{
  "error": "Failed to create appointment",
  "details": "Error message details"
}
```

---

## Database Models

### OfflineCenter
- `name`: String (required)
- `address`: String (required)
- `city`: String (required)
- `state`: String (required)
- `phone`: String (required)
- `email`: String
- `latitude`: Number
- `longitude`: Number
- `operatingHours`: Object
- `services`: [String]
- `capacity`: Number
- `status`: String (active/inactive/maintenance)
- `createdAt`: Date
- `updatedAt`: Date

### TimeSlot
- `centerId`: ObjectId (ref: OfflineCenter)
- `date`: String (YYYY-MM-DD)
- `time`: String (HH:MM AM/PM)
- `duration`: Number (minutes)
- `capacity`: Number
- `booked`: Number
- `physiotherapists`: [ObjectId]
- `status`: String (available/full/closed)
- `createdAt`: Date

### OfflineAppointment
- `patientPhoneNumber`: String
- `patientName`: String
- `patientPhone`: String
- `centerId`: ObjectId (ref: OfflineCenter)
- `centerName`: String
- `slotId`: ObjectId (ref: TimeSlot)
- `date`: String (YYYY-MM-DD)
- `time`: String (HH:MM AM/PM)
- `status`: String (pending/confirmed/rejected/completed/cancelled)
- `appointmentNotes`: String
- `adminNotes`: String
- `rejectionReason`: String
- `createdAt`: Date
- `confirmedAt`: Date
- `completedAt`: Date
- `updatedAt`: Date

---

## Setup Instructions

### 1. Run Seed Script (Populate Initial Data)
```bash
cd backend
node scripts/seedOfflineBooking.js
```

This creates:
- 3 sample centers (Dhantoli, Srikrishna Nagar, Medical Square)
- 14 days of time slots for each center
- Multiple slot times per day (9:00 AM - 4:30 PM, 30-minute duration)

### 2. Start Backend Server
```bash
npm start
```

The server will start on `http://localhost:5000`

### 3. Test Endpoints
Use Postman or any REST client to test:
- Public endpoints (no auth required)
- Patient endpoints (with auth token)
- Admin endpoints (with admin auth token)

---

## Frontend Integration (Already Done)

The frontend `OfflineBookingScreen.js` is pre-configured to use these endpoints:
- `GET /api/offline-centers` - Fetch centers
- `GET /api/offline-slots/:centerId` - Fetch slots
- `POST /api/offline-appointments` - Create appointment

The app automatically passes patient details and authorization token in requests.

---

## Notifications

When an appointment status changes, automatic notifications are sent:
- **Appointment Created**: "Your offline appointment request... has been submitted"
- **Appointment Confirmed**: "Your offline appointment... has been confirmed"
- **Appointment Rejected**: "Your offline appointment request... has been rejected. Reason: ..."

---

## Features

✅ **Center Management**: Create, update, view offline physiotherapy centers
✅ **Time Slot Management**: Create individual or bulk time slots
✅ **Appointment Booking**: Patients can book offline appointments
✅ **Status Tracking**: pending → confirmed → completed
✅ **Admin Controls**: Approve, reject, complete appointments
✅ **Statistics**: View appointment statistics by date range and center
✅ **Notifications**: Automatic notifications for appointment status changes
✅ **Validation**: Phone number, date, capacity, duplicate booking checks
✅ **Error Handling**: Comprehensive error messages and logging

