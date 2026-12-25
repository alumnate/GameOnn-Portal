/* ==========================================================================
   GameOnn!! portals: settings. Edit this one file before going live.
   ========================================================================== */
window.GOP_CONFIG = {
  /* 1. DATABASE. Paste your Firebase web-app config here (see README.md, step 1).
        Leave as null to run in DEMO MODE: data lives only in the current browser,
        which is perfect for trying everything out. Players on other phones will
        NOT see anything until Firebase is connected. */
  firebase: {
    apiKey: "AIzaSyADV3PcZ7ischcveBP0ItRRAi6UFhDkjkc",
    authDomain: "gameonn-portal.firebaseapp.com",
    projectId: "gameonn-portal",
    appId: "1:290703282783:web:b3bcc8c32a872df2f141ea"
  },
  /* Example:
  firebase: { apiKey: "AIza...", authDomain: "yourproject.firebaseapp.com", projectId: "yourproject", appId: "1:123:web:abc" },
  */

  /* 2. ADMIN LOGIN. The admin types a short ID (for example "alumnate"). Behind the scenes it is
        the Firebase email  alumnate@<adminDomain>. Create that user in Firebase > Authentication. */
  adminDomain: "gameonn-admin.local",

  /* 3. Full address of the player portal. Leave empty to use the portal folder next to the admin folder. */
  portalUrl: "",

  /* 4. Event details shown across both portals. */
  event: {
    name: "GameOnn!! REMATCH",
    dates: "26–27 December 2026",
    venue: "YOLO Gaming Arena · Harmony Park, Lucknow",
    gateNote: "Carry your phone with the pass QR open, plus a photo ID or college ID."
  },
  contacts: [
    { name: "Saumitra Saran", phone: "+91 95659 33777" },
    { name: "Navye Saxena", phone: "+91 75718 50850" }
  ]
};
