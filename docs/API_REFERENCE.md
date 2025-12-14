# API Reference

Complete API reference for the Wedding QR Photo & Video Platform backend.

**Base URL**: `http://localhost:3000` (development)

**Authentication**: All admin endpoints require Firebase Auth token in `Authorization: Bearer <token>` header.

---

## Authentication

### Admin Authentication

Admin users authenticate using Firebase Auth ID tokens:

```http
Authorization: Bearer <firebase-id-token>
```

### Guest Authentication

Guests use session tokens generated from QR codes:

```http
Authorization: Bearer <session-token>
```

---

## Super Admin APIs

### Get All Pricing Plans

```http
GET /api/super-admin/pricing-plans
```

**Response**:
```json
{
  "plans": [
    {
      "id": "plan123",
      "name": "Premium",
      "storageLimitGB": 50,
      "price": 99.99,
      "features": ["feature1", "feature2"],
      "isActive": true
    }
  ]
}
```

### Create Pricing Plan

```http
POST /api/super-admin/pricing-plans
Content-Type: application/json

{
  "name": "Premium",
  "storageLimitGB": 50,
  "price": 99.99,
  "features": ["feature1"],
  "isActive": true
}
```

### Update Pricing Plan

```http
PUT /api/super-admin/pricing-plans/:planId
Content-Type: application/json

{
  "storageLimitGB": 100,
  "price": 149.99
}
```

### Deactivate Pricing Plan

```http
DELETE /api/super-admin/pricing-plans/:planId
```

### Get All Users

```http
GET /api/super-admin/users?page=1&limit=20&role=platform_admin&isActive=true
```

### Enable User

```http
PUT /api/super-admin/users/:userId/enable
```

### Disable User

```http
PUT /api/super-admin/users/:userId/disable
```

### Get Platform Usage

```http
GET /api/super-admin/platform-usage
```

**Response**:
```json
{
  "events": { "total": 10 },
  "users": { "total": 25, "active": 20 },
  "media": { "total": 150, "totalStorageGB": "45.2" },
  "qrs": { "total": 30, "active": 25 }
}
```

---

## Event Management APIs

### Get All Events

```http
GET /api/events
```

Returns events filtered by user role (event admins only see assigned events).

### Get Event

```http
GET /api/events/:eventId
```

### Create Event

```http
POST /api/events
Content-Type: application/json

{
  "name": "Smith Wedding 2024",
  "description": "John and Jane's wedding",
  "pricingPlanId": "plan123",
  "adminIds": ["user123"],
  "expiresAt": "2024-12-31T23:59:59Z",
  "metadata": {}
}
```

**Required Role**: Platform Admin or Super Admin

### Update Event

```http
PUT /api/events/:eventId
Content-Type: application/json

{
  "name": "Updated Name",
  "expiresAt": "2024-12-31T23:59:59Z"
}
```

**Required Role**: Event Admin (for assigned events) or higher

### Assign Admins

```http
PUT /api/events/:eventId/admins
Content-Type: application/json

{
  "adminIds": ["user123", "user456"]
}
```

**Required Role**: Platform Admin or Super Admin

### Get Storage Usage

```http
GET /api/events/:eventId/storage-usage
```

**Response**:
```json
{
  "allowed": true,
  "limitGB": 50,
  "usedGB": 25.5,
  "remainingGB": 24.5
}
```

---

## QR Management APIs

### Get All QR Codes

```http
GET /api/qrs?eventId=event123
```

### Get QR Code

```http
GET /api/qrs/:qrId
```

### Create QR Code

```http
POST /api/qrs
Content-Type: application/json

{
  "eventId": "event123",
  "name": "Main Reception QR",
  "canView": true,
  "canUpload": true,
  "uploadRequiresApproval": true,
  "nameRequired": true,
  "phoneRequired": false,
  "canDownload": false
}
```

**Required Role**: Event Admin or higher

### Update QR Code

```http
PUT /api/qrs/:qrId
Content-Type: application/json

{
  "canUpload": false,
  "uploadRequiresApproval": false
}
```

### Activate QR Code

```http
PUT /api/qrs/:qrId/activate
```

### Deactivate QR Code

```http
PUT /api/qrs/:qrId/deactivate
```

---

## Guest APIs

### Generate Session Token

```http
POST /api/guests/session
Content-Type: application/json

{
  "qrId": "qr123",
  "name": "John Doe",
  "phone": "+1234567890"
}
```

**Response**:
```json
{
  "sessionToken": "550e8400-e29b-41d4-a716-446655440000",
  "permissions": {
    "canView": true,
    "canUpload": true,
    "canDownload": false,
    "uploadRequiresApproval": true
  },
  "expiresAt": "2024-12-31T23:59:59Z"
}
```

**Note**: No authentication required for this endpoint.

### Get Current Session

```http
GET /api/guests/session/me
Authorization: Bearer <session-token>
```

### Get Accessible Media

```http
GET /api/guests/media
Authorization: Bearer <session-token>
```

**Response**:
```json
{
  "media": [
    {
      "id": "media123",
      "url": "https://storage.googleapis.com/...",
      "type": "photo",
      "uploadedAt": "2024-01-15T10:00:00Z"
    }
  ]
}
```

### Request Upload Permission

```http
POST /api/guests/media/upload-request
Authorization: Bearer <session-token>
Content-Type: application/json

{
  "fileName": "wedding-photo.jpg",
  "fileType": "image/jpeg",
  "fileSize": 2048576
}
```

**Response**:
```json
{
  "uploadUrl": "https://storage.googleapis.com/...",
  "mediaId": "media123",
  "expiresIn": 900,
  "requiresApproval": true
}
```

**Process**:
1. Client receives signed upload URL
2. Client uploads file directly to Firebase Storage using the URL
3. Client calls `/complete` endpoint to finalize

### Complete Upload

```http
POST /api/guests/media/:mediaId/complete
Authorization: Bearer <session-token>
```

Marks upload as complete and generates access URL.

---

## Media APIs

### Get Media

```http
GET /api/media?eventId=event123&qrId=qr123&isApproved=true&page=1&limit=50
```

### Get Media Item

```http
GET /api/media/:mediaId
```

### Approve Media

```http
PUT /api/media/:mediaId/approve
```

**Required Role**: Event Admin or higher

### Reject Media

```http
PUT /api/media/:mediaId/reject
Content-Type: application/json

{
  "reason": "Inappropriate content"
}
```

**Required Role**: Event Admin or higher

### Delete Media

```http
DELETE /api/media/:mediaId
```

**Required Role**: Event Admin or higher

### Get Download URL

```http
GET /api/media/:mediaId/download-url
```

**Response**:
```json
{
  "downloadUrl": "https://storage.googleapis.com/...",
  "expiresIn": 3600
}
```

Works for both admin users and guests (if guest has download permission).

---

## Error Responses

All errors follow this format:

```json
{
  "error": "Error message"
}
```

### Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request (validation errors)
- `401` - Unauthorized (invalid/missing token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `500` - Internal Server Error

### Validation Errors

```json
{
  "errors": [
    {
      "msg": "Event name is required",
      "param": "name",
      "location": "body"
    }
  ]
}
```

---

## Rate Limiting

Currently not implemented. Consider adding rate limiting for:
- Guest session creation
- Upload requests
- API endpoints in general

---

## Webhooks

Not currently implemented. Consider adding webhooks for:
- Media approval/rejection
- Storage limit warnings
- Event expiry notifications

---

## Pagination

Endpoints that return lists support pagination:

```
GET /api/events?page=1&limit=20
```

- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20)

---

## Filtering

Some endpoints support filtering:

```
GET /api/media?eventId=event123&isApproved=true
```

Filter parameters vary by endpoint.

---

## Notes

1. All timestamps are in ISO 8601 format
2. File sizes are in bytes
3. Storage limits are in GB
4. Signed URLs expire (check `expiresIn` field)
5. Guest sessions inherit event expiry dates
