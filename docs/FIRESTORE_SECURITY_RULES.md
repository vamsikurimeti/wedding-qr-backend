# Firestore Security Rules

This document provides example Firestore security rules for the Wedding QR Photo & Video Platform.

**IMPORTANT**: These rules are examples. All permission logic should be enforced server-side. These rules provide an additional layer of defense but should not be the primary security mechanism.

---

## Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper function to check if user is authenticated
    function isAuthenticated() {
      return request.auth != null;
    }
    
    // Helper function to get user document
    function getUserData() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }
    
    // Helper function to check user role
    function hasRole(role) {
      return isAuthenticated() && 
             getUserData().role == role &&
             getUserData().isActive == true;
    }
    
    // Helper function to check if user is super admin
    function isSuperAdmin() {
      return hasRole('super_admin');
    }
    
    // Helper function to check if user is platform admin
    function isPlatformAdmin() {
      return hasRole('platform_admin') || isSuperAdmin();
    }
    
    // Helper function to check if user is event admin
    function isEventAdmin() {
      return hasRole('event_admin') || isPlatformAdmin();
    }
    
    // Helper function to check if user can access an event
    function canAccessEvent(eventId) {
      return isPlatformAdmin() || 
             (isEventAdmin() && 
              eventId in get(/databases/$(database)/documents/events/$(eventId)).data.adminIds);
    }

    // ============================================
    // users collection
    // ============================================
    match /users/{userId} {
      // Users can read their own document
      allow read: if isAuthenticated() && request.auth.uid == userId;
      
      // Only super admin can create/update/delete users
      allow create, update, delete: if isSuperAdmin();
    }

    // ============================================
    // platform_settings collection
    // ============================================
    match /platform_settings/{settingId} {
      // All authenticated users can read
      allow read: if isAuthenticated();
      
      // Only super admin can write
      allow write: if isSuperAdmin();
    }

    // ============================================
    // pricing_plans collection
    // ============================================
    match /pricing_plans/{planId} {
      // All authenticated users can read active plans
      allow read: if isAuthenticated() && 
                     (!resource.exists || resource.data.isActive == true);
      
      // Only super admin can create/update/delete
      allow create, update, delete: if isSuperAdmin();
    }

    // ============================================
    // events collection
    // ============================================
    match /events/{eventId} {
      // Users can read events they have access to
      allow read: if isAuthenticated() && 
                     (isPlatformAdmin() || 
                      eventId in resource.data.adminIds);
      
      // Platform admin and super admin can create events
      allow create: if isPlatformAdmin();
      
      // Event admins can update their events, platform admins can update any
      allow update: if isPlatformAdmin() || 
                       (isEventAdmin() && 
                        eventId in resource.data.adminIds);
      
      // Only super admin can delete events
      allow delete: if isSuperAdmin();
    }

    // ============================================
    // qrs collection
    // ============================================
    match /qrs/{qrId} {
      // Users can read QRs for events they have access to
      allow read: if isAuthenticated() && 
                     canAccessEvent(resource.data.eventId);
      
      // Event admins can create QRs for their events
      allow create: if isEventAdmin() && 
                       canAccessEvent(request.resource.data.eventId);
      
      // Event admins can update QRs for their events
      allow update: if isEventAdmin() && 
                       canAccessEvent(resource.data.eventId);
      
      // Event admins can delete QRs for their events
      allow delete: if isEventAdmin() && 
                       canAccessEvent(resource.data.eventId);
    }

    // ============================================
    // guest_sessions collection
    // ============================================
    match /guest_sessions/{sessionId} {
      // No direct client access - all access through backend API
      // Backend uses Admin SDK which bypasses these rules
      allow read, write: if false;
    }

    // ============================================
    // media collection
    // ============================================
    match /media/{mediaId} {
      // Users can read media for events they have access to
      allow read: if isAuthenticated() && 
                     canAccessEvent(resource.data.eventId);
      
      // Only backend can create media (via Admin SDK)
      // Clients should use API endpoints
      allow create: if false;
      
      // Event admins can update media for their events
      allow update: if isEventAdmin() && 
                       canAccessEvent(resource.data.eventId);
      
      // Event admins can delete media for their events
      allow delete: if isEventAdmin() && 
                       canAccessEvent(resource.data.eventId);
    }

    // ============================================
    // Default deny
    // ============================================
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## Firebase Storage Security Rules

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    
    // Helper function to check if user is authenticated
    function isAuthenticated() {
      return request.auth != null;
    }
    
    // Events media folder structure: events/{eventId}/media/{fileName}
    match /events/{eventId}/media/{fileName} {
      // No direct public access - all access through signed URLs
      // Backend generates signed URLs with appropriate permissions
      allow read, write: if false;
    }
    
    // Thumbnails folder (if used)
    match /events/{eventId}/thumbnails/{fileName} {
      allow read, write: if false;
    }
    
    // Default deny all
    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

---

## Important Notes

1. **Backend Enforcement**: These rules are a secondary defense. All permission checks must be implemented in the backend API.

2. **Admin SDK**: The backend uses Firebase Admin SDK which bypasses these security rules. This is intentional - the backend is the source of truth for permissions.

3. **Guest Sessions**: Guest sessions are not authenticated via Firebase Auth, so they cannot directly access Firestore. All guest operations go through the backend API.

4. **Signed URLs**: Media files are accessed via signed URLs generated by the backend, not through direct Storage rules.

5. **Testing**: Test these rules thoroughly in the Firebase Console Rules Playground before deploying to production.

6. **Indexes**: Ensure all required indexes are created before deploying these rules, as queries in rules require indexes.

---

## Deployment

1. Copy the Firestore rules to Firebase Console → Firestore Database → Rules
2. Copy the Storage rules to Firebase Console → Storage → Rules
3. Test using the Rules Playground
4. Deploy to production

---

## Custom Claims

For better performance, consider using Firebase Auth custom claims to store user roles:

```javascript
// Set custom claims (done via Admin SDK in backend)
admin.auth().setCustomUserClaims(uid, {
  role: 'platform_admin',
  isActive: true
});

// Then in security rules:
function hasRole(role) {
  return request.auth != null && 
         request.auth.token.role == role &&
         request.auth.token.isActive == true;
}
```

This reduces Firestore reads for role checks.
