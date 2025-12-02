# Home Visit Confirmation WhatsApp API Implementation

## Overview
This document describes the implementation of the WhatsApp API for home visit confirmation notifications using Fast2SMS.

## API Details

### Fast2SMS Endpoint
```
https://www.fast2sms.com/dev/whatsapp?authorization=<YOUR_API_KEY>&message_id=8466&phone_number_id=922699880916790&numbers=<MOBILE_NUMBER>&variables_values=Var1|Var2|Var3|Var4|Var5|Var6
```

### Template ID
- **Message ID**: `8466`
- **Phone Number ID**: `922699880916790`

### Template Message
```
HEADER: Home visit confirmed

BODY: Hello {Var1},

Your physiotherapy home-visit session has been confirmed.

Appointment Details:
• Visiting Physiotherapist: {Var2}
• Physiotherapist Contact: {Var3}
• Date: {Var4}
• Time Slot: {Var5}
• Home Address: {Var6}

Please ensure availability at the scheduled time.
If you need any assistance or wish to reschedule, kindly reply to this message.
```

## Variables Mapping

| Variable | Description | Example |
|----------|-------------|---------|
| Var1 | Patient Name | "Rajesh Kumar" |
| Var2 | Physiotherapist Name | "Dr. Priya Sharma" |
| Var3 | Physiotherapist Contact | "+91-9876543210" |
| Var4 | Appointment Date | "2025-12-05" |
| Var5 | Time Slot | "10:00 AM" |
| Var6 | Home Address | "123 Main Street, Apt 4B, Mumbai 400001" |

## Implementation Details

### 1. Configuration File Updates
**File**: `backend/config/fast2smsTemplates.js`

The template is already configured:
```javascript
home_visit_confirmed: {
  id: process.env.FAST2SMS_HOME_VISIT_CONFIRMED_MESSAGE_ID || '8466',
  vars: ['patientName', 'physioName', 'physioContact', 'date', 'time', 'address'],
}
```

### 2. Environment Variables
**File**: `backend/.env`

Added:
```
FAST2SMS_HOME_VISIT_CONFIRMED_MESSAGE_ID=8466
```

### 3. Model Updates
**File**: `backend/models/HomeVisitBooking.js`

Added field to track WhatsApp notifications:
```javascript
lastWhatsAppSend: {
  success: Boolean,
  providerResponse: mongoose.Schema.Types.Mixed,
  attemptedAt: Date,
  type: String, // e.g., 'home_visit_confirmed'
}
```

### 4. Controller Updates
**File**: `backend/controllers/bookingTypeController.js`

Updated `updateBookingStatus` function to:
- Detect when a home visit booking status changes to "confirmed"
- Extract appointment details (date, time, patient name, physio name, contact, address)
- Format the phone number to international format (91 + mobile number)
- Call `fast2smsService.sendWhatsAppTemplate()` with the template ID and variables
- Log the response and update the booking record with WhatsApp send details
- Handle errors gracefully without failing the status update

## Usage Flow

1. **Physio Confirms Booking**: When a physiotherapist confirms a home visit booking via the app/admin panel
2. **Status Update API Call**: 
   ```javascript
   POST /api/booking/status
   {
     "bookingId": "booking_id_here",
     "bookingType": "home_visit",
     "status": "confirmed"
   }
   ```
3. **Automatic WhatsApp Send**: The system automatically:
   - Retrieves the booking details
   - Formats the variables in the correct order
   - Calls Fast2SMS API with template ID 8466
   - Updates the booking record with the send status
4. **Patient Receives Message**: WhatsApp message is delivered to the patient's phone

## Error Handling

- If phone number is invalid/missing, the WhatsApp send is skipped
- If Fast2SMS API fails, the error is logged but doesn't fail the status update
- All responses are tracked in the `lastWhatsAppSend` field for auditing

## Testing

### Manual Testing Steps
1. Create a home visit booking
2. Use the API to update status to "confirmed":
   ```bash
   curl -X PUT http://localhost:3000/api/booking/status \
     -H "Content-Type: application/json" \
     -d '{
       "bookingId": "your_booking_id",
       "bookingType": "home_visit",
       "status": "confirmed"
     }'
   ```
3. Check logs for WhatsApp send confirmation
4. Verify patient receives WhatsApp message

### Log Output Example
```
[updateBookingStatus] Sending home visit confirmation WhatsApp for booking: 65abc123def456ghi789
[fast2smsService] Sending WhatsApp template { message_id: '8466', phone_number_id: '922699880916790', numbersSample: '1234', variables_values: 'Rajesh Kumar|Dr. Priya Sharma|+91-9876543210|2025-12-05|10:00 AM|123 Main Street' }
[fast2smsService] Fast2SMS response: { success: true, status: 'OK' }
[updateBookingStatus] Home visit confirmation WhatsApp sent: { success: true, status: 'OK' }
```

## Database Updates

The `HomeVisitBooking` document will now track WhatsApp sends:
```javascript
{
  _id: ObjectId,
  patientPhone: "919876543210",
  patientName: "Rajesh Kumar",
  physioName: "Dr. Priya Sharma",
  physioPhone: "918765432109",
  bookingDate: Date,
  timeSlot: "10:00 AM",
  patientAddress: "123 Main Street, Apt 4B, Mumbai 400001",
  status: "confirmed",
  lastWhatsAppSend: {
    success: true,
    providerResponse: { success: true, status: 'OK' },
    attemptedAt: ISODate("2025-12-01T10:30:00Z"),
    type: "home_visit_confirmed"
  }
}
```

## Troubleshooting

### Issue: WhatsApp message not sent
- Check if `FAST2SMS_API_KEY` is set in `.env`
- Check if phone number is in correct format (10 digits or with country code)
- Check fast2smsService logs for error details
- Verify Fast2SMS account is active and has sufficient credits

### Issue: Phone number formatting errors
- The system automatically formats phone numbers
- Supports both 10-digit and international format
- Automatically prepends "91" for India if only 10 digits provided

### Issue: Template variable mismatch
- Ensure variables are in correct order: `[patientName, physioName, physioContact, date, time, address]`
- All variables should be strings
- Empty strings are acceptable if data is missing

## Future Enhancements

1. **Appointment Reminders**: Send reminders 24 hours before appointment
2. **Rescheduling Notifications**: Notify patients of reschedule requests
3. **Completion Confirmations**: Send message after session completion
4. **Multi-language Support**: Support messages in patient's preferred language
5. **Tracking Analytics**: Track delivery rates and response metrics

## Related Files

- `backend/services/fast2smsService.js` - Core WhatsApp sending logic
- `backend/services/notificationService.js` - Unified notification service
- `backend/config/fast2smsTemplates.js` - Template configurations
- `backend/models/HomeVisitBooking.js` - Booking model with WhatsApp tracking
- `backend/controllers/bookingTypeController.js` - Booking status update logic
