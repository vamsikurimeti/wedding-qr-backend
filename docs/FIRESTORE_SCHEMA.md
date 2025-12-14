# Firestore Database Schema

This document describes the Firestore collections and their structure for the Wedding QR Photo & Video Platform.

## Collections Overview

1. `users` - Platform users (admins)
2. `platform_settings` - Global platform configuration
3. `pricing_plans` - Subscription/pricing tiers
4. `events` - Wedding events
5. `qrs` - QR code configurations
6. `guest_sessions` - Guest session tokens and metadata
7. `media` - Media file metadata

---

## 1. users

Stores platform administrators and their roles.

### Document Structure

```typescript
{
  uid: string,                    // Firebase Auth UID (document ID)
  email: string,
  role: 'super_admin' | 'platform_admin' | 'event_admin',
  displayName?: string,
  isActive: boolean,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  lastLoginAt?: Timestamp,
  metadata?: {
    // Additional user metadata
  }
}
```

### Indexes Required

- `role` (ascending)
- `isActive` (ascending)
- `createdAt` (descending)

### Example

```json
{
  "uid": "user123",
  "email": "admin@example.com",
  "role": "platform_admin",
  "displayName": "John Doe",
  "isActive": true,
  "createdAt": "2024-01-15T10:00:00Z",
  "updatedAt": "2024-01-15T10:00:00Z"
}
```

---

## 2. platform_settings

Global platform configuration (single document).

### Document Structure

```typescript
{
  maintenanceMode: boolean,
  maxStoragePerEventGB: number,
  defaultPricingPlanId: string,
  features: {
    guestUploads: boolean,
    approvalWorkflow: boolean,
    // ... other feature flags
  },
  updatedAt: Timestamp,
  updatedBy: string  // user UID
}
```

### Example

```json
{
  "maintenanceMode": false,
  "maxStoragePerEventGB": 100,
  "defaultPricingPlanId": "plan_basic",
  "features": {
    "guestUploads": true,
    "approvalWorkflow": true
  },
  "updatedAt": "2024-01-15T10:00:00Z",
  "updatedBy": "super_admin_uid"
}
```

---

## 3. pricing_plans

Subscription/pricing tiers with storage limits.

### Document Structure

```typescript
{
  name: string,                   // e.g., "Basic", "Premium", "Enterprise"
  storageLimitGB: number,         // Storage limit in GB
  price?: number,                  // Optional price (null for free tier)
  currency?: string,              // e.g., "USD"
  features: string[],             // Array of feature names
  isActive: boolean,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

### Indexes Required

- `isActive` (ascending)
- `storageLimitGB` (ascending)

### Example

```json
{
  "name": "Premium",
  "storageLimitGB": 50,
  "price": 99.99,
  "currency": "USD",
  "features": ["unlimited_guests", "priority_support", "custom_branding"],
  "isActive": true,
  "createdAt": "2024-01-15T10:00:00Z",
  "updatedAt": "2024-01-15T10:00:00Z"
}
```

---

## 4. events

Wedding events managed by admins.

### Document Structure

```typescript
{
  name: string,
  description?: string,
  pricingPlanId: string,          // Reference to pricing_plans
  adminIds: string[],              // Array of user UIDs (event admins)
  expiresAt?: Timestamp,           // Event expiry date (null = no expiry)
  metadata?: {
    venue?: string,
    date?: string,
    // ... custom event metadata
  },
  createdAt: Timestamp,
  updatedAt: Timestamp,
  createdBy: string                // user UID
}
```

### Indexes Required

- `pricingPlanId` (ascending)
- `adminIds` (array-contains)
- `expiresAt` (ascending)
- `createdAt` (descending)

### Example

```json
{
  "name": "Smith Wedding 2024",
  "description": "John and Jane's wedding celebration",
  "pricingPlanId": "plan_premium",
  "adminIds": ["user123", "user456"],
  "expiresAt": "2024-12-31T23:59:59Z",
  "metadata": {
    "venue": "Grand Ballroom",
    "date": "2024-06-15"
  },
  "createdAt": "2024-01-15T10:00:00Z",
  "updatedAt": "2024-01-15T10:00:00Z",
  "createdBy": "user123"
}
```

---

## 5. qrs

QR code configurations with permission rules.

### Document Structure

```typescript
{
  eventId: string,                // Reference to events
  name: string,                   // QR code name/identifier
  canView: boolean,               // Can guests view media?
  canUpload: boolean,             // Can guests upload media?
  uploadRequiresApproval: boolean, // Do uploads need admin approval?
  nameRequired: boolean,          // Is name required for guest session?
  phoneRequired: boolean,         // Is phone required for guest session?
  canDownload: boolean,          // Can guests download media?
  isActive: boolean,              // Is QR code active?
  metadata?: {
    // Additional QR metadata
  },
  createdAt: Timestamp,
  updatedAt: Timestamp,
  createdBy: string               // user UID
}
```

### Indexes Required

- `eventId` (ascending)
- `isActive` (ascending)
- `createdAt` (descending)

### Example

```json
{
  "eventId": "event123",
  "name": "Main Reception QR",
  "canView": true,
  "canUpload": true,
  "uploadRequiresApproval": true,
  "nameRequired": true,
  "phoneRequired": false,
  "canDownload": false,
  "isActive": true,
  "createdAt": "2024-01-15T10:00:00Z",
  "updatedAt": "2024-01-15T10:00:00Z",
  "createdBy": "user123"
}
```

---

## 6. guest_sessions

Guest session tokens and metadata (temporary sessions).

### Document Structure

```typescript
{
  qrId: string,                   // Reference to qrs (document ID = sessionToken)
  eventId: string,                // Reference to events
  name?: string,                  // Guest name (if provided)
  phone?: string,                 // Guest phone (if provided)
  permissions: {
    canView: boolean,
    canUpload: boolean,
    canDownload: boolean,
    uploadRequiresApproval: boolean
  },
  isActive: boolean,
  createdAt: Timestamp,
  expiresAt?: Timestamp           // Inherits from event expiry
}
```

### Indexes Required

- `qrId` (ascending)
- `eventId` (ascending)
- `isActive` (ascending)
- `expiresAt` (ascending)
- `createdAt` (descending)

### Example

```json
{
  "qrId": "qr123",
  "eventId": "event123",
  "name": "Alice Johnson",
  "phone": "+1234567890",
  "permissions": {
    "canView": true,
    "canUpload": true,
    "canDownload": false,
    "uploadRequiresApproval": true
  },
  "isActive": true,
  "createdAt": "2024-01-15T10:00:00Z",
  "expiresAt": "2024-12-31T23:59:59Z"
}
```

---

## 7. media

Media file metadata (photos and videos).

### Document Structure

```typescript
{
  eventId: string,                // Reference to events
  qrId: string,                   // Reference to qrs
  sessionId: string,              // Reference to guest_sessions (document ID)
  fileName: string,               // Unique file name in storage
  originalFileName: string,       // Original file name from upload
  fileType: string,               // MIME type (e.g., "image/jpeg", "video/mp4")
  sizeBytes: number,              // File size in bytes
  storagePath: string,            // Path in Firebase Storage
  url: string,                    // Signed URL or public URL
  thumbnailUrl?: string,          // Thumbnail URL (for videos)
  type: 'photo' | 'video',       // Media type
  isApproved: boolean,            // Approval status
  approvedAt?: Timestamp,
  approvedBy?: string,           // user UID
  rejectedAt?: Timestamp,
  rejectedBy?: string,            // user UID
  rejectionReason?: string,
  uploadedBy: string,             // Guest name or user UID
  uploadedAt: Timestamp,
  metadata?: {
    width?: number,               // Image/video width
    height?: number,              // Image/video height
    duration?: number,            // Video duration in seconds
    // ... other media metadata
  }
}
```

### Indexes Required

- `eventId` (ascending)
- `qrId` (ascending)
- `sessionId` (ascending)
- `isApproved` (ascending)
- `uploadedAt` (descending)
- Composite: `eventId` + `isApproved` (ascending + ascending)
- Composite: `eventId` + `uploadedAt` (ascending + descending)

### Example

```json
{
  "eventId": "event123",
  "qrId": "qr123",
  "sessionId": "session_token_abc123",
  "fileName": "550e8400-e29b-41d4-a716-446655440000.jpg",
  "originalFileName": "wedding-photo.jpg",
  "fileType": "image/jpeg",
  "sizeBytes": 2048576,
  "storagePath": "events/event123/media/550e8400-e29b-41d4-a716-446655440000.jpg",
  "url": "https://storage.googleapis.com/...",
  "type": "photo",
  "isApproved": true,
  "approvedAt": "2024-01-15T10:05:00Z",
  "approvedBy": "user123",
  "uploadedBy": "Alice Johnson",
  "uploadedAt": "2024-01-15T10:00:00Z",
  "metadata": {
    "width": 1920,
    "height": 1080
  }
}
```

---

## Data Relationships

```
users (admins)
  └── events (created/managed by)
      ├── qrs (belongs to event)
      │   └── guest_sessions (generated from QR)
      │       └── media (uploaded by guest session)
      └── pricing_plans (assigned to event)
```

---

## Migration Notes

1. **Indexes**: All indexes listed above must be created in Firebase Console before production use.
2. **Timestamps**: Use Firestore `Timestamp` type, not JavaScript `Date` objects.
3. **References**: Store document IDs as strings, not Firestore references (for easier querying).
4. **Soft Deletes**: Consider using `isActive: false` instead of hard deletes for audit trails.
5. **Batch Operations**: Use Firestore transactions for operations that modify multiple documents.

---

## Security Considerations

- Never expose internal document IDs or storage paths to clients
- Use signed URLs for media access instead of public URLs
- Validate all inputs server-side
- Implement rate limiting for guest session creation
- Regularly clean up expired guest sessions
