// require('dotenv').config();
// const Groq = require('groq-sdk');
// const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
// const http = require('http');
// const { MongoClient } = require('mongodb');
// const bcrypt = require('bcryptjs');
// const jwt = require('jsonwebtoken');

// const client = new MongoClient(process.env.MONGO_URI);
// let usersCollection;
// let dataCollection;
// let chatsCollection;

// async function connectDB() {
//   await client.connect();
//   const db = client.db('skillrise');
//   usersCollection = db.collection('users');
//   dataCollection = db.collection('userdata');
//   chatsCollection = db.collection('chats');
//   console.log('✅ MongoDB connected');
// }

// function getInitials(name) {
//   return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2);
// }

// function sendJSON(res, statusCode, data) {
//   res.writeHead(statusCode, {
//     'Content-Type': 'application/json',
//     'Access-Control-Allow-Origin': '*',
//     'Access-Control-Allow-Headers': 'Content-Type, Authorization',
//     'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
//   });
//   res.end(JSON.stringify(data));
// }

// function getBody(req) {
//   return new Promise((resolve, reject) => {
//     let body = '';
//     req.on('data', chunk => body += chunk.toString());
//     req.on('end', () => {
//       try { resolve(JSON.parse(body)); }
//       catch { reject(new Error('Invalid JSON')); }
//     });
//   });
// }

// async function handleSignup(req, res) {
//   const { name, email, password } = await getBody(req);

//   if (!name || name.trim().length < 2)
//     return sendJSON(res, 400, { field: 'su-name', message: 'Name must be at least 2 characters' });
//   if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
//     return sendJSON(res, 400, { field: 'su-email', message: 'Enter a valid email address' });
//   if (!password || password.length < 6)
//     return sendJSON(res, 400, { field: 'su-password', message: 'Password must be at least 6 characters' });

//   const exists = await usersCollection.findOne({ email: email.toLowerCase() });
//   if (exists)
//     return sendJSON(res, 409, { field: 'su-email', message: 'Email already registered. Please login.' });

//   const hashed = await bcrypt.hash(password, 10);
//   const initials = getInitials(name);
//   const user = {
//     name: name.trim(),
//     email: email.toLowerCase(),
//     password: hashed,
//     initials,
//     joinedAt: new Date()
//   };
//   await usersCollection.insertOne(user);

//   const token = jwt.sign(
//     { name: user.name, email: user.email, initials },
//     process.env.JWT_SECRET,
//     { expiresIn: '7d' }
//   );

//   sendJSON(res, 201, {
//     message: 'Account created!',
//     token,
//     user: { name: user.name, email: user.email, initials }
//   });
// }

// async function handleLogin(req, res) {
//   const { email, password } = await getBody(req);

//   if (!email) return sendJSON(res, 400, { field: 'li-email', message: 'Enter your email' });
//   if (!password) return sendJSON(res, 400, { field: 'li-password', message: 'Enter your password' });

//   const user = await usersCollection.findOne({ email: email.toLowerCase() });
//   if (!user) return sendJSON(res, 401, { field: 'li-email', message: 'Invalid email or password' });

//   const match = await bcrypt.compare(password, user.password);
//   if (!match) return sendJSON(res, 401, { field: 'li-password', message: 'Invalid email or password' });

//   const token = jwt.sign(
//     { name: user.name, email: user.email, initials: user.initials },
//     process.env.JWT_SECRET,
//     { expiresIn: '7d' }
//   );

//   sendJSON(res, 200, {
//     message: 'Login successful!',
//     token,
//     user: { name: user.name, email: user.email, initials: user.initials }
//   });
// }

// // Returns the logged-in user's email from the token, or null
// function getAuthEmail(req) {
//   const token = (req.headers.authorization || '').replace('Bearer ', '');
//   try { return jwt.verify(token, process.env.JWT_SECRET).email; }
//   catch { return null; }
// }

// // ── PROGRESS NUMBERS (calculated on the server, stored in users.progress) ──
// const LEVELS = [0,1000,2000,3500,5000,7000,9500,12500,16000,20000,25000];
// const LEVEL_NAMES = ['Newcomer','Curious Learner','Rising Star','Skill Builder','Achiever','Expert','Pro','Master','Legend','Elite','Grandmaster'];
// const average = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;

// function calcProgress(profile = {}) {
//   const list = v => Array.isArray(v) ? v : [];
//   const quizzes  = list(profile.quizHistory);
//   const steps    = list(profile.roadmapSteps);
//   const done     = list(profile.completedSkills);
//   const doneNow  = done.filter(s => steps.includes(s));
//   const courses  = Object.values(profile.courseProgress || {});
//   const sessions = list(profile.interviewHistory);

//   const quizAvg     = Math.round(average(quizzes.map(q => q.pct)));
//   const roadmapPct  = steps.length ? Math.round(doneNow.length / steps.length * 100) : 0;
//   const coursesDone = courses.filter(v => v >= 100).length;
//   const readiness   = Math.round(quizAvg * 0.3 + roadmapPct * 0.4 + Math.min(coursesDone * 20, 100) * 0.3);
//   const skillScore  = Math.round(average([...doneNow.map(() => 100), ...courses]));

//   const scores = key => sessions.map(s => s[key]).filter(v => typeof v === 'number');
//   const tech = scores('tech'), comm = scores('comm'), conf = scores('conf');
//   let confidenceTrend = '—';
//   if (conf.length === 1) confidenceTrend = '→ 1 session';
//   if (conf.length >= 2) {
//     const diff = average(conf.slice(Math.floor(conf.length / 2))) - average(conf.slice(0, Math.ceil(conf.length / 2)));
//     confidenceTrend = diff > 0.5 ? '↑ Improving' : diff < -0.5 ? '↓ Declining' : '→ Stable';
//   }
//   const rated = [...tech, ...comm];

//   const xp = quizzes.length * 50 + done.length * 100 + coursesDone * 150;
//   let level = 1;
//   LEVELS.forEach((min, i) => { if (xp >= min) level = i + 1; });
//   const floor = LEVELS[level - 1];

//   return {
//     readiness, roadmapPct, skillScore, quizAvg, coursesDone,
//     quizzesPassedPct: quizzes.length ? Math.round(quizzes.filter(q => q.pct >= 70).length / quizzes.length * 100) : 0,
//     projectsDone: list(profile.completedProjects).length,
//     interview: {
//       sessions: sessions.length, target: 8,
//       avgTechnical: tech.length ? +average(tech).toFixed(1) : null,
//       avgCommunication: comm.length ? +average(comm).toFixed(1) : null,
//       confidenceTrend,
//       readyPct: Math.round(average(rated) * 10)
//     },
//     xp, level, levelName: LEVEL_NAMES[level - 1],
//     xpInLevel: xp - floor, xpNeeded: (LEVELS[level] || floor + 5000) - floor,
//     updatedAt: new Date()
//   };
// }

// const DATA_KEYS = ['coursesList', 'aiWelcome', 'roadmap', 'plan', 'resources'];

// const server = http.createServer(async (req, res) => {

//   if (req.method === 'OPTIONS') {
//     res.writeHead(204, {
//       'Access-Control-Allow-Origin': '*',
//       'Access-Control-Allow-Headers': 'Content-Type, Authorization',
//       'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
//     });
//     return res.end();
//   }

//   try {
//     if (req.method === 'POST' && req.url === '/api/signup') return await handleSignup(req, res);
//     if (req.method === 'POST' && req.url === '/api/login')  return await handleLogin(req, res);

//     // Everything below needs a valid login token
//     const email = getAuthEmail(req);
//     const url = new URL(req.url, 'http://localhost');
//     const protectedRoutes = ['/api/chat', '/api/saveProfile', '/api/getProfile', '/api/saveStats', '/api/data', '/api/leaderboard', '/api/chats'];
//     if (!protectedRoutes.includes(url.pathname))
//       return sendJSON(res, 404, { message: 'Route not found' });
//     if (!email) return sendJSON(res, 401, { message: 'Please login again' });

//     if (req.method === 'POST' && url.pathname === '/api/chat') {
//       const { message, mentor } = await getBody(req);
//       const messages = [{ role: 'user', content: message }];
//       if (mentor) {
//         const user = await usersCollection.findOne({ email }, { projection: { profile: 1, progress: 1 } });
//         const p = user?.profile || {}, g = user?.progress || {};
//         messages.unshift({ role: 'system', content:
//           `You are a study mentor. Student: field ${p.field}, level ${p.level}, goal ${p.goal}, ` +
//           `roadmap steps: ${(p.roadmapSteps || []).join('; ')}. Completed: ${(p.completedSkills || []).join('; ') || 'none'}. ` +
//           `Job readiness ${g.readiness || 0}%. Answer in 3 to 5 short bullet points starting with "•", ` +
//           `under 80 words total. No intro, no headings, no tables, no markdown.` });
//       }
//       const completion = await groq.chat.completions.create({ model: 'openai/gpt-oss-120b', messages });
//       const reply = completion.choices[0].message.content;
//       await chatsCollection.insertOne({ email, message, reply, mentor: !!mentor, createdAt: new Date() });
//       return sendJSON(res, 200, { reply });
//     }

//     // ── MENTOR CHAT HISTORY (last 20, oldest first) ──
//     if (req.method === 'GET' && url.pathname === '/api/chats') {
//       const chats = await chatsCollection.find({ email, mentor: true }, { projection: { _id: 0, message: 1, reply: 1 } })
//         .sort({ createdAt: -1 }).limit(20).toArray();
//       return sendJSON(res, 200, { chats: chats.reverse() });
//     }

//     // ── LEADERBOARD (names and XP only, never emails) ──
//     if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
//       const users = await usersCollection.find({}, { projection: { name: 1, email: 1, profile: 1 } }).toArray();
//       const ranked = users
//         .map(u => ({ name: u.name, xp: calcProgress(u.profile || {}).xp, you: u.email === email }))
//         .sort((a, b) => b.xp - a.xp)
//         .map((u, i) => ({ ...u, rank: i + 1 }));
//       return sendJSON(res, 200, { top: ranked.slice(0, 3), me: ranked.find(u => u.you) || null });
//     }

//     // ── SAVE PROFILE ──
//     if (req.method === 'POST' && url.pathname === '/api/saveProfile') {
//       const { profile } = await getBody(req);
//       if (!profile) return sendJSON(res, 400, { message: 'Missing profile' });
//       delete profile.progress;   // never trust numbers sent by the browser
//       const progress = calcProgress(profile);
//       await usersCollection.updateOne({ email }, { $set: { profile, progress, profileSetAt: new Date() } });
//       return sendJSON(res, 200, { message: 'Profile saved!', progress });
//     }

//     // ── GET PROFILE ──
//     if (req.method === 'GET' && url.pathname === '/api/getProfile') {
//       const user = await usersCollection.findOne({ email }, { projection: { password: 0 } });
//       if (!user) return sendJSON(res, 404, { message: 'User not found' });
//       let progress = null;
//       if (user.profile) {
//         progress = calcProgress(user.profile);
//         await usersCollection.updateOne({ email }, { $set: { progress } });
//       }
//       return sendJSON(res, 200, { profile: user.profile || null, stats: user.stats || null, progress });
//     }

//     // ── SAVE STATS ──
//     if (req.method === 'POST' && url.pathname === '/api/saveStats') {
//       const { stats } = await getBody(req);
//       if (!stats) return sendJSON(res, 400, { message: 'Missing data' });
//       await usersCollection.updateOne({ email }, { $set: { stats } });
//       return sendJSON(res, 200, { message: 'Stats saved!' });
//     }

//     // ── OTHER USER DATA (courses list, welcome message) ──
//     if (url.pathname === '/api/data' && req.method === 'GET') {
//       const key = url.searchParams.get('key');
//       if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
//       const doc = await dataCollection.findOne({ email, key });
//       return sendJSON(res, 200, { value: doc ? doc.value : null });
//     }
//     if (url.pathname === '/api/data' && req.method === 'POST') {
//       const { key, value } = await getBody(req);
//       if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
//       await dataCollection.updateOne({ email, key }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
//       return sendJSON(res, 200, { message: 'Saved' });
//     }

//     sendJSON(res, 404, { message: 'Route not found' });
//   } catch (err) {
//     console.error(err);
//     sendJSON(res, 500, { message: err.message });
//   }
// });

// connectDB().then(() => {
//   const PORT = process.env.PORT || 3001;
//   server.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
// }).catch(err => {
//   console.error('❌ MongoDB connection failed:', err.message);
// });




require('dotenv').config();
const Groq = require('groq-sdk');
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const http = require('http');
const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const client = new MongoClient(process.env.MONGO_URI);
let db;
let usersCollection;
let dataCollection;
let chatsCollection;

const COLLECTIONS = ['users', 'userdata', 'chats', 'courses', 'enrollments', 'progress', 'quizresults', 'roadmaps', 'resumes', 'badges'];

async function connectDB() {
  await client.connect();
  db = client.db('skillrise');
  // create all collections at start, so they show in Compass
  const existing = (await db.listCollections().toArray()).map(c => c.name);
  for (const name of COLLECTIONS)
    if (!existing.includes(name)) await db.createCollection(name);
  usersCollection = db.collection('users');
  dataCollection = db.collection('userdata');
  chatsCollection = db.collection('chats');
  console.log('✅ MongoDB connected');
}

function getInitials(name) {
  return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

function getBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error('Invalid JSON')); }
    });
  });
}

async function handleSignup(req, res) {
  const { name, email, password } = await getBody(req);

  if (!name || name.trim().length < 2)
    return sendJSON(res, 400, { field: 'su-name', message: 'Name must be at least 2 characters' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return sendJSON(res, 400, { field: 'su-email', message: 'Enter a valid email address' });
  if (!password || password.length < 6)
    return sendJSON(res, 400, { field: 'su-password', message: 'Password must be at least 6 characters' });

  const exists = await usersCollection.findOne({ email: email.toLowerCase() });
  if (exists)
    return sendJSON(res, 409, { field: 'su-email', message: 'Email already registered. Please login.' });

  const hashed = await bcrypt.hash(password, 10);
  const initials = getInitials(name);
  const user = {
    name: name.trim(),
    email: email.toLowerCase(),
    password: hashed,
    initials,
    joinedAt: new Date()
  };
  await usersCollection.insertOne(user);

  const token = jwt.sign(
    { name: user.name, email: user.email, initials },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  sendJSON(res, 201, {
    message: 'Account created!',
    token,
    user: { name: user.name, email: user.email, initials }
  });
}

async function handleLogin(req, res) {
  const { email, password } = await getBody(req);

  if (!email) return sendJSON(res, 400, { field: 'li-email', message: 'Enter your email' });
  if (!password) return sendJSON(res, 400, { field: 'li-password', message: 'Enter your password' });

  const user = await usersCollection.findOne({ email: email.toLowerCase() });
  if (!user) return sendJSON(res, 401, { field: 'li-email', message: 'Invalid email or password' });

  const match = await bcrypt.compare(password, user.password);
  if (!match) return sendJSON(res, 401, { field: 'li-password', message: 'Invalid email or password' });

  const token = jwt.sign(
    { name: user.name, email: user.email, initials: user.initials },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  sendJSON(res, 200, {
    message: 'Login successful!',
    token,
    user: { name: user.name, email: user.email, initials: user.initials }
  });
}

// Returns the logged-in user's email from the token, or null
function getAuthEmail(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try { return jwt.verify(token, process.env.JWT_SECRET).email; }
  catch { return null; }
}

// ── PROGRESS NUMBERS (calculated on the server, stored in users.progress) ──
const LEVELS = [0,1000,2000,3500,5000,7000,9500,12500,16000,20000,25000];
const LEVEL_NAMES = ['Newcomer','Curious Learner','Rising Star','Skill Builder','Achiever','Expert','Pro','Master','Legend','Elite','Grandmaster'];
const average = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;

function calcProgress(profile = {}) {
  const list = v => Array.isArray(v) ? v : [];
  const quizzes  = list(profile.quizHistory);
  const steps    = list(profile.roadmapSteps);
  const done     = list(profile.completedSkills);
  const doneNow  = done.filter(s => steps.includes(s));
  const courses  = Object.values(profile.courseProgress || {});
  const sessions = list(profile.interviewHistory);

  const quizAvg     = Math.round(average(quizzes.map(q => q.pct)));
  const roadmapPct  = steps.length ? Math.round(doneNow.length / steps.length * 100) : 0;
  const coursesDone = courses.filter(v => v >= 100).length;
  const readiness   = Math.round(quizAvg * 0.3 + roadmapPct * 0.4 + Math.min(coursesDone * 20, 100) * 0.3);
  const skillScore  = Math.round(average([...doneNow.map(() => 100), ...courses]));

  const scores = key => sessions.map(s => s[key]).filter(v => typeof v === 'number');
  const tech = scores('tech'), comm = scores('comm'), conf = scores('conf');
  let confidenceTrend = '—';
  if (conf.length === 1) confidenceTrend = '→ 1 session';
  if (conf.length >= 2) {
    const diff = average(conf.slice(Math.floor(conf.length / 2))) - average(conf.slice(0, Math.ceil(conf.length / 2)));
    confidenceTrend = diff > 0.5 ? '↑ Improving' : diff < -0.5 ? '↓ Declining' : '→ Stable';
  }
  const rated = [...tech, ...comm];

  const xp = quizzes.length * 50 + done.length * 100 + coursesDone * 150;
  let level = 1;
  LEVELS.forEach((min, i) => { if (xp >= min) level = i + 1; });
  const floor = LEVELS[level - 1];

  return {
    readiness, roadmapPct, skillScore, quizAvg, coursesDone,
    quizzesPassedPct: quizzes.length ? Math.round(quizzes.filter(q => q.pct >= 70).length / quizzes.length * 100) : 0,
    projectsDone: list(profile.completedProjects).length,
    interview: {
      sessions: sessions.length, target: 8,
      avgTechnical: tech.length ? +average(tech).toFixed(1) : null,
      avgCommunication: comm.length ? +average(comm).toFixed(1) : null,
      confidenceTrend,
      readyPct: Math.round(average(rated) * 10)
    },
    xp, level, levelName: LEVEL_NAMES[level - 1],
    xpInLevel: xp - floor, xpNeeded: (LEVELS[level] || floor + 5000) - floor,
    updatedAt: new Date()
  };
}

// ── COPY DATA INTO SEPARATE COLLECTIONS ──
const save = (name, filter, data) =>
  db.collection(name).updateOne(filter, { $set: { ...data, updatedAt: new Date() } }, { upsert: true });

async function syncProfile(email, profile, progress) {
  const quizzes = profile.quizHistory || [];
  const steps = profile.completedSkills || [];
  const courses = profile.courseProgress || {};

  await save('progress', { email }, {
    completedSteps: steps, courseProgress: courses,
    readiness: progress.readiness, roadmapPct: progress.roadmapPct, xp: progress.xp, level: progress.level
  });

  for (const q of quizzes)
    await save('quizresults', { email, date: q.date }, { topic: q.topic, score: q.pct });

  for (const [course, pct] of Object.entries(courses))
    await save('enrollments', { email, course }, { progress: pct, completed: pct >= 100 });

  if (profile.resume) await save('resumes', { email }, { resume: profile.resume });

  // same rules as the badges page
  const earned = [
    ['Quiz Starter', quizzes.length >= 1],
    ['Quiz Master', quizzes.some(q => q.pct >= 90)],
    ['First Step', steps.length >= 1],
    ['Halfway There', steps.length >= 3],
    ['Course Complete', progress.coursesDone >= 1],
    ['Career Ready', progress.readiness >= 50]
  ];
  for (const [badge, ok] of earned)
    if (ok) await db.collection('badges').updateOne({ email, badge }, { $setOnInsert: { earnedAt: new Date() } }, { upsert: true });
}

async function syncData(email, key, value) {
  if (key === 'coursesList' && Array.isArray(value))
    for (const c of value)
      await save('courses', { title: c.title }, { meta: c.meta, tag: c.tag, url: c.url });
  if (key === 'roadmap' && value)
    await save('roadmaps', { email, field: value.field }, { text: value.text });
}

const DATA_KEYS = ['coursesList', 'aiWelcome', 'roadmap', 'plan', 'resources'];

const server = http.createServer(async (req, res) => {

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    });
    return res.end();
  }

  try {
    if (req.method === 'POST' && req.url === '/api/signup') return await handleSignup(req, res);
    if (req.method === 'POST' && req.url === '/api/login')  return await handleLogin(req, res);

    // Everything below needs a valid login token
    const email = getAuthEmail(req);
    const url = new URL(req.url, 'http://localhost');
    const protectedRoutes = ['/api/chat', '/api/saveProfile', '/api/getProfile', '/api/saveStats', '/api/data', '/api/leaderboard', '/api/chats'];
    if (!protectedRoutes.includes(url.pathname))
      return sendJSON(res, 404, { message: 'Route not found' });
    if (!email) return sendJSON(res, 401, { message: 'Please login again' });

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const { message, mentor } = await getBody(req);
      const messages = [{ role: 'user', content: message }];
      if (mentor) {
        const user = await usersCollection.findOne({ email }, { projection: { profile: 1, progress: 1 } });
        const p = user?.profile || {}, g = user?.progress || {};
        messages.unshift({ role: 'system', content:
          `You are a study mentor. Student: field ${p.field}, level ${p.level}, goal ${p.goal}, ` +
          `roadmap steps: ${(p.roadmapSteps || []).join('; ')}. Completed: ${(p.completedSkills || []).join('; ') || 'none'}. ` +
          `Job readiness ${g.readiness || 0}%. Answer in 3 to 5 short bullet points starting with "•", ` +
          `under 80 words total. No intro, no headings, no tables, no markdown.` });
      }
      const completion = await groq.chat.completions.create({ model: 'openai/gpt-oss-120b', messages });
      const reply = completion.choices[0].message.content;
      await chatsCollection.insertOne({ email, message, reply, mentor: !!mentor, createdAt: new Date() });
      return sendJSON(res, 200, { reply });
    }

    // ── MENTOR CHAT HISTORY (last 20, oldest first) ──
    if (req.method === 'GET' && url.pathname === '/api/chats') {
      const chats = await chatsCollection.find({ email, mentor: true }, { projection: { _id: 0, message: 1, reply: 1 } })
        .sort({ createdAt: -1 }).limit(20).toArray();
      return sendJSON(res, 200, { chats: chats.reverse() });
    }

    // ── LEADERBOARD (names and XP only, never emails) ──
    if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
      const users = await usersCollection.find({}, { projection: { name: 1, email: 1, profile: 1 } }).toArray();
      const ranked = users
        .map(u => ({ name: u.name, xp: calcProgress(u.profile || {}).xp, you: u.email === email }))
        .sort((a, b) => b.xp - a.xp)
        .map((u, i) => ({ ...u, rank: i + 1 }));
      return sendJSON(res, 200, { top: ranked.slice(0, 3), me: ranked.find(u => u.you) || null });
    }

    // ── SAVE PROFILE ──
    if (req.method === 'POST' && url.pathname === '/api/saveProfile') {
      const { profile } = await getBody(req);
      if (!profile) return sendJSON(res, 400, { message: 'Missing profile' });
      delete profile.progress;   // never trust numbers sent by the browser
      const progress = calcProgress(profile);
      await usersCollection.updateOne({ email }, { $set: { profile, progress, profileSetAt: new Date() } });
      await syncProfile(email, profile, progress);
      return sendJSON(res, 200, { message: 'Profile saved!', progress });
    }

    // ── GET PROFILE ──
    if (req.method === 'GET' && url.pathname === '/api/getProfile') {
      const user = await usersCollection.findOne({ email }, { projection: { password: 0 } });
      if (!user) return sendJSON(res, 404, { message: 'User not found' });
      let progress = null;
      if (user.profile) {
        progress = calcProgress(user.profile);
        await usersCollection.updateOne({ email }, { $set: { progress } });
        await syncProfile(email, user.profile, progress);   // also copies old data
      }
      return sendJSON(res, 200, { profile: user.profile || null, stats: user.stats || null, progress });
    }

    // ── SAVE STATS ──
    if (req.method === 'POST' && url.pathname === '/api/saveStats') {
      const { stats } = await getBody(req);
      if (!stats) return sendJSON(res, 400, { message: 'Missing data' });
      await usersCollection.updateOne({ email }, { $set: { stats } });
      return sendJSON(res, 200, { message: 'Stats saved!' });
    }

    // ── OTHER USER DATA (courses list, welcome message) ──
    if (url.pathname === '/api/data' && req.method === 'GET') {
      const key = url.searchParams.get('key');
      if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
      const doc = await dataCollection.findOne({ email, key });
      if (doc) await syncData(email, key, doc.value);       // also copies old data
      return sendJSON(res, 200, { value: doc ? doc.value : null });
    }
    if (url.pathname === '/api/data' && req.method === 'POST') {
      const { key, value } = await getBody(req);
      if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
      await dataCollection.updateOne({ email, key }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
      await syncData(email, key, value);
      return sendJSON(res, 200, { message: 'Saved' });
    }

    sendJSON(res, 404, { message: 'Route not found' });
  } catch (err) {
    console.error(err);
    sendJSON(res, 500, { message: err.message });
  }
});

connectDB().then(() => {
  const PORT = process.env.PORT || 3001;
  server.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
}).catch(err => {
  console.error('❌ MongoDB connection failed:', err.message);
});