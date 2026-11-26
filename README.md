# Mercury Enquiry Desk

A responsive React dashboard for Mercury Energy Solutions, with searchable enquiry tracking, editable statuses, service area analytics, and Excel export. It runs in demo mode without credentials and can connect to Firebase Authentication, Firestore, Storage, and a secure Gemini Cloud Function.

## Run locally

```sh
npm install
npm run dev
```

The starter dashboard runs with sample records. Excel export works in demo mode. Uploads in demo mode create a review draft based on the filename; real document extraction requires Firebase setup below.

## Connect Firebase and Gemini

1. Create a Firebase project and a Web App. Enable Email/Password under Authentication, create Firestore and Storage, then paste the Web App config into `.env`.
2. Create staff accounts in Firebase Authentication, set `VITE_USE_FIREBASE=true`, and restart Vite. Users sign in with their own email/password. Assign the `role: "admin"` custom claim only to administrator accounts. All other authenticated accounts use the user role.
3. Install the Firebase CLI, run `firebase login` and `firebase init` for the existing project configuration. Deploy rules with `firebase deploy --only firestore:rules,storage`.
4. Set the Gemini API key as a server-side Functions secret and deploy the callable function:

   ```sh
   firebase functions:secrets:set GEMINI_API_KEY
   cd functions && npm install && cd ..
   firebase deploy --only functions
   ```

5. Create admin users through Firebase Authentication, then grant admin custom claims from a trusted server or Admin SDK environment. Example for a trusted one-off Node script using `firebase-admin`:

   ```js
   await getAuth().setCustomUserClaims(uid, { role: 'admin' });
   ```

   Have each user sign out and back in after claims change. Never put Gemini credentials in a `VITE_` variable or client-side code.

## Data and permissions

- Enquiries are stored in the Firestore `enquiries` collection. Signed-in users can review records and update status/owner. Only accounts with the `role: "admin"` Firebase custom claim can create or delete records.
- Uploaded files are stored under `enquiries/{uid}/…` in Firebase Storage. The `analyzeEnquiry` callable validates the caller and upload path, then sends the document to Gemini from the server and returns a structured draft. The browser saves the draft to Firestore as a new enquiry.
- Firestore and Storage rules are included. Review them against your organization's access needs before deployment.
- The AI prompt treats document contents as untrusted source material and asks Gemini to extract fields only. Review generated summaries, service area, and urgency before acting on them.

## Supported uploads

PDF, DOCX, plain text, email (`.eml`), JPEG and PNG are accepted, with a 20 MB limit. Older binary `.doc` files are not currently parsed.

