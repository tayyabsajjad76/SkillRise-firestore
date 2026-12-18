// Run ONCE: node migrate.js  (copies MongoDB data into Firebase)
const { MongoClient } = require('mongodb');
const { db, safeId, chatRef } = require('./db');

// collection -> Firestore document ID
const IDS = {
  users:       d => safeId(d.email),
  userdata:    d => safeId(d.email, d.key),
  courses:     d => safeId(d.title),
  enrollments: d => safeId(d.email, d.course),
  progress:    d => safeId(d.email),
  quizresults: d => safeId(d.email, d.date),
  roadmaps:    d => safeId(d.email, d.field),
  resumes:     d => safeId(d.email),
  badges:      d => safeId(d.email, d.badge)
};

(async () => {
  const client = new MongoClient(process.env.MONGO_URI);
  await client.connect();
  const mongo = client.db('skillrise');
  const writer = db.bulkWriter();
  let failed = 0;
  const put = (ref, data) => writer.set(ref, data).catch(err => { failed++; console.error(ref.path, err.message); });

  for (const name of [...Object.keys(IDS), 'chats']) {
    const docs = await mongo.collection(name).find().toArray();
    for (const { _id, ...d } of docs) {
      if (name === 'chats') { put(chatRef(d.email, d.mentor).doc(String(_id)), d); continue; }
      if (name === 'users') d.xp = d.progress?.xp || 0;
      if (name === 'userdata') { d.json = JSON.stringify(d.value ?? null); delete d.value; }
      put(db.collection(name).doc(IDS[name](d)), d);
    }
    console.log(`${name}: ${docs.length}`);
  }

  await writer.close();
  await client.close();
  console.log(failed ? `Done with ${failed} errors` : '✅ Migration complete');
})().catch(err => { console.error(err); process.exit(1); });