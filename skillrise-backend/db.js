// Firebase connection + document IDs (used by server.js and migrate.js)
require('dotenv').config();
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const keyFile = path.resolve(__dirname, process.env.FIREBASE_KEY_PATH || 'serviceAccountKey.json');
initializeApp({ credential: cert(require(keyFile)) });

const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

// Firestore IDs cannot contain "/"
const safeId = (...parts) => parts.map(p => encodeURIComponent(String(p)).replace(/\./g, '%2E').replace(/_/g, '%5F')).join('__');

// mentor chats and other AI calls are kept apart, so no composite index is needed
const chatRef = (email, mentor) => db.collection('chats').doc(safeId(email)).collection(mentor ? 'mentor' : 'other');

module.exports = { db, safeId, chatRef };