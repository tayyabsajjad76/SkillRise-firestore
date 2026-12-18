require('dotenv').config();
const Groq = require('groq-sdk');
const http = require('http');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cloudinary = require('cloudinary').v2;   // reads CLOUDINARY_URL from .env
const { db, safeId, chatRef } = require('./db');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const users = db.collection('users');
const userRef = email => users.doc(safeId(email));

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
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) return reject(new Error('Request too large'));
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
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

  const hashed = await bcrypt.hash(password, 10);
  const initials = getInitials(name);
  const user = {
    name: name.trim(),
    email: email.toLowerCase(),
    password: hashed,
    initials,
    xp: 0,
    joinedAt: new Date()
  };
  try {
    await userRef(user.email).create(user);   // fails if email already exists
  } catch (err) {
    if (err.code === 6)
      return sendJSON(res, 409, { field: 'su-email', message: 'Email already registered. Please login.' });
    throw err;
  }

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

  const user = (await userRef(email.toLowerCase()).get()).data();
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
    user: { name: user.name, email: user.email, initials: user.initials, avatarUrl: user.avatarUrl || null }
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
const save = (name, id, data) =>
  db.collection(name).doc(id).set({ ...data, updatedAt: new Date() }, { merge: true });

async function syncProfile(email, profile, progress) {
  const quizzes = profile.quizHistory || [];
  const steps = profile.completedSkills || [];
  const courses = profile.courseProgress || {};

  const jobs = [save('progress', safeId(email), {
    email, completedSteps: steps, courseProgress: courses,
    readiness: progress.readiness, roadmapPct: progress.roadmapPct, xp: progress.xp, level: progress.level
  })];

  for (const q of quizzes)
    jobs.push(save('quizresults', safeId(email, q.date), { email, date: q.date, topic: q.topic, score: q.pct }));

  for (const [course, pct] of Object.entries(courses))
    jobs.push(save('enrollments', safeId(email, course), { email, course, progress: pct, completed: pct >= 100 }));

  if (profile.resume) jobs.push(save('resumes', safeId(email), { email, resume: profile.resume }));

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
    if (ok) jobs.push(db.collection('badges').doc(safeId(email, badge))
      .create({ email, badge, earnedAt: new Date() })
      .catch(err => { if (err.code !== 6) throw err; }));   // 6 = already earned

  await Promise.all(jobs);
}

async function syncData(email, key, value) {
  if (key === 'coursesList' && Array.isArray(value))
    await Promise.all(value.filter(c => c && c.title).map(c =>
      save('courses', safeId(c.title), { title: c.title, meta: c.meta, tag: c.tag, url: c.url })));
  if (key === 'roadmap' && value)
    await save('roadmaps', safeId(email, value.field), { email, field: value.field, text: value.text });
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
    const protectedRoutes = ['/api/chat', '/api/saveProfile', '/api/getProfile', '/api/saveStats', '/api/data', '/api/leaderboard', '/api/chats', '/api/avatar'];
    if (!protectedRoutes.includes(url.pathname))
      return sendJSON(res, 404, { message: 'Route not found' });
    if (!email) return sendJSON(res, 401, { message: 'Please login again' });

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const { message, mentor } = await getBody(req);
      const messages = [{ role: 'user', content: message }];
      if (mentor) {
        const user = (await userRef(email).get()).data();
        const p = user?.profile || {}, g = user?.progress || {};
        messages.unshift({ role: 'system', content:
          `You are a study mentor. Student: field ${p.field}, level ${p.level}, goal ${p.goal}, ` +
          `roadmap steps: ${(p.roadmapSteps || []).join('; ')}. Completed: ${(p.completedSkills || []).join('; ') || 'none'}. ` +
          `Job readiness ${g.readiness || 0}%. Answer in 3 to 5 short bullet points starting with "•", ` +
          `under 80 words total. No intro, no headings, no tables, no markdown.` });
      }
      const completion = await groq.chat.completions.create({ model: 'openai/gpt-oss-120b', messages });
      const reply = completion.choices[0].message.content;
      await chatRef(email, mentor).add({ email, message, reply, mentor: !!mentor, createdAt: new Date() });
      return sendJSON(res, 200, { reply });
    }

    // ── MENTOR CHAT HISTORY (last 20, oldest first) ──
    if (req.method === 'GET' && url.pathname === '/api/chats') {
      const snap = await chatRef(email, true).orderBy('createdAt', 'desc').limit(20).get();
      const chats = snap.docs.map(d => ({ message: d.data().message, reply: d.data().reply }));
      return sendJSON(res, 200, { chats: chats.reverse() });
    }

    // ── LEADERBOARD (names and XP only, never emails) ──
    if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
      const snap = await users.orderBy('xp', 'desc').limit(3).get();
      const top = snap.docs.map((d, i) => ({ name: d.data().name, xp: d.data().xp, you: d.data().email === email, rank: i + 1 }));
      let me = top.find(u => u.you) || null;
      const mine = me ? null : (await userRef(email).get()).data();
      if (mine) {
        const above = await users.where('xp', '>', mine.xp || 0).count().get();
        me = { name: mine.name, xp: mine.xp || 0, you: true, rank: above.data().count + 1 };
      }
      return sendJSON(res, 200, { top, me });
    }

    // ── PROFILE IMAGE → Cloudinary, only the link goes to Firebase ──
    if (req.method === 'POST' && url.pathname === '/api/avatar') {
      const { image } = await getBody(req);
      if (!/^data:image\/(png|jpe?g|webp);base64,/.test(image || ''))
        return sendJSON(res, 400, { message: 'Only PNG, JPG or WEBP images' });
      const result = await cloudinary.uploader.upload(image, {
        folder: 'skillrise/avatars',
        public_id: crypto.createHash('sha256').update(email).digest('hex'),
        overwrite: true,
        invalidate: true,
        transformation: [{ width: 256, height: 256, crop: 'fill', gravity: 'face' }]
      });
      await userRef(email).update({ avatarUrl: result.secure_url });
      return sendJSON(res, 200, { avatarUrl: result.secure_url });
    }

    // ── SAVE PROFILE ──
    if (req.method === 'POST' && url.pathname === '/api/saveProfile') {
      const { profile } = await getBody(req);
      if (!profile) return sendJSON(res, 400, { message: 'Missing profile' });
      delete profile.progress;   // never trust numbers sent by the browser
      const progress = calcProgress(profile);
      await userRef(email).update({ profile, progress, xp: progress.xp, profileSetAt: new Date() });
      await syncProfile(email, profile, progress);
      return sendJSON(res, 200, { message: 'Profile saved!', progress });
    }

    // ── GET PROFILE ──
    if (req.method === 'GET' && url.pathname === '/api/getProfile') {
      const user = (await userRef(email).get()).data();
      if (!user) return sendJSON(res, 404, { message: 'User not found' });
      const progress = user.profile ? calcProgress(user.profile) : null;
      return sendJSON(res, 200, { profile: user.profile || null, stats: user.stats || null, progress, avatarUrl: user.avatarUrl || null });
    }

    // ── SAVE STATS ──
    if (req.method === 'POST' && url.pathname === '/api/saveStats') {
      const { stats } = await getBody(req);
      if (!stats) return sendJSON(res, 400, { message: 'Missing data' });
      await userRef(email).update({ stats });
      return sendJSON(res, 200, { message: 'Stats saved!' });
    }

    // ── OTHER USER DATA (stored as JSON text, so any shape is allowed) ──
    if (url.pathname === '/api/data' && req.method === 'GET') {
      const key = url.searchParams.get('key');
      if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
      const doc = (await db.collection('userdata').doc(safeId(email, key)).get()).data();
      return sendJSON(res, 200, { value: doc ? JSON.parse(doc.json) : null });
    }
    if (url.pathname === '/api/data' && req.method === 'POST') {
      const { key, value } = await getBody(req);
      if (!DATA_KEYS.includes(key)) return sendJSON(res, 400, { message: 'Unknown key' });
      await save('userdata', safeId(email, key), { email, key, json: JSON.stringify(value ?? null) });
      await syncData(email, key, value);
      return sendJSON(res, 200, { message: 'Saved' });
    }

    sendJSON(res, 404, { message: 'Route not found' });
  } catch (err) {
    console.error(err);
    sendJSON(res, 500, { message: err.message });
  }
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));