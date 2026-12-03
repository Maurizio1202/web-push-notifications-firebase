# Web Push Notification System (Firebase)

Proof-of-concept **web push notification system**: visitors who give their consent receive browser notifications, and an admin panel lets the site owner send immediate or scheduled notifications (with an optional image and link) and monitor basic statistics.

Developed during my internship at **Evolution Group** (July–September 2024).

---

## Features

- **Consent management** – the site asks visitors for permission and stores each device's consent.
- **Token registration** – Firebase Cloud Messaging (FCM) tokens are registered per device and kept up to date when they refresh.
- **Send notifications** – admin page to send a notification with title, body, link and optional image to all subscribed devices (FCM multicast).
- **Scheduled notifications** – notifications can be scheduled for a future date and time.
- **Cleanup** – invalid or expired tokens are removed automatically after a failed delivery.
- **Dashboard** – statistics on consents and notifications sent.

## Architecture

```text
public/                       # Front end, deployed on Firebase Hosting
├── index.html, main.js       # Demo site: consent request and FCM token registration
├── firebase-messaging-sw.js  # Service worker that displays push notifications
├── send-notification/        # Admin page to compose and schedule notifications
└── dashboard/                # Statistics dashboard
serv.js                       # Node.js/Express back end (Firebase Admin SDK)
database.rules.json           # Firebase Realtime Database rules
storage.rules                 # Firebase Storage rules (notification images)
```

Back-end endpoints (`serv.js`): `GET /check-consent`, `POST /store-consent`, `POST /register-token`, `POST /send-notification`, `GET /get-stats`.

## Tech stack

JavaScript · Node.js · Express · Firebase Cloud Messaging · Firebase Realtime Database · Firebase Storage · Firebase Hosting · Service Workers · Multer · HTML/CSS

## Running it

The original Firebase project and its credentials are **not** included in this repository. To run your own instance:

1. Create a Firebase project and enable Cloud Messaging, Realtime Database and Storage.
2. In `public/main.js`, replace the `YOUR_…` placeholders in `firebaseConfig` with those of your web app and set `YOUR_VAPID_PUBLIC_KEY` (Project settings → Cloud Messaging → Web Push certificates).
3. Download a service-account key (Project settings → Service accounts) and either save it as `serviceAccountKey.json` in the project root (it is git-ignored) or point the `GOOGLE_APPLICATION_CREDENTIALS` environment variable to it. Set `databaseURL`, `storageBucket` and the allowed CORS origins in `serv.js`.
4. Install the dependencies and start the server:
   ```bash
   npm install
   npm start
   ```
5. Deploy the front end with `firebase deploy --only hosting` and replace `YOUR_BACKEND_URL` in the `public/` scripts with the address of your back end.

> ⚠️ `database.rules.json` and `storage.rules` allow public read and write, which was fine for a short-lived demo. Restrict them before using the system with real users.

> Code comments and UI strings are in Italian. The detailed technical documentation written during the internship is not included, because it contains screenshots of the original Firebase project's configuration.

## License

GPL-3.0 (see [LICENSE](LICENSE)).

Original repository: [tonygraziosi13/simple-web-notifications](https://github.com/tonygraziosi13/simple-web-notifications) (private).
