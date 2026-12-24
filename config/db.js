const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
const env = require('./env');
const { createSeedData, createCleanSeedData } = require('../data/seed');

const COLLECTION_NAMES = [
  'users',
  'refreshTokens',
  'passwordResetOtps',
  'idempotencyKeys',
  'bankAccounts',
  'contacts',
  'transactions',
  'paymentRequests',
  'notifications',
  'rewards',
  'giftCardVouchers',
  'insurancePolicies',
  'supportTickets',
  'disputes',
  'auditLogs',
  'appSettings',
];

let memoryStore = null;
let mongoClient = null;
let mongoDb = null;
let syncQueue = Promise.resolve();
const lastHashes = {};

function ensureDirExists(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function hydrateCollections(store = {}) {
  for (const key of COLLECTION_NAMES) {
    if (!Array.isArray(store[key])) {
      store[key] = [];
    }
  }
  return store;
}

function stripMongoIds(docs = []) {
  return docs.map((doc) => {
    const clean = { ...doc };
    delete clean._id;
    return clean;
  });
}

async function syncCollectionsToMongo(forceAll = false) {
  if (!mongoDb || !memoryStore) return;

  await Promise.all(
    COLLECTION_NAMES.map(async (colName) => {
      const docs = stripMongoIds(memoryStore[colName] || []);
      const snapshot = JSON.stringify(docs);
      if (!forceAll && lastHashes[colName] === snapshot) {
        return;
      }
      const collection = mongoDb.collection(colName);
      await collection.deleteMany({});
      if (docs.length > 0) {
        await collection.insertMany(docs.map((d) => ({ ...d })));
      }
      lastHashes[colName] = snapshot;
    })
  );
}

function enqueueMongoSync(forceAll = false) {
  if (!mongoDb || !memoryStore) return Promise.resolve();
  syncQueue = syncQueue
    .then(() => syncCollectionsToMongo(forceAll))
    .catch((err) => {
      console.error('[OnePay DB] MongoDB sync error:', err.message);
    });
  return syncQueue;
}

async function buildInitialDataset() {
  return env.seedDemoData ? createSeedData() : createCleanSeedData();
}

async function initDatabase() {
  const useLocalOnly = env.useLocalStoreOnly;

  if (env.mongoUri && !useLocalOnly) {
    try {
      mongoClient = new MongoClient(env.mongoUri, {
        serverSelectionTimeoutMS: 8000,
      });
      await mongoClient.connect();
      mongoDb = mongoClient.db(env.mongoDbName);
      await mongoDb.command({ ping: 1 });

      const userCount = await mongoDb.collection('users').countDocuments();
      if (userCount === 0) {
        memoryStore = hydrateCollections(await buildInitialDataset());
        await syncCollectionsToMongo(true);
        console.log(`[OnePay DB] Connected to MongoDB (${env.mongoDbName}) & initialized clean store.`);
      } else {
        const loaded = {};
        await Promise.all(
          COLLECTION_NAMES.map(async (colName) => {
            const rows = await mongoDb
              .collection(colName)
              .find({}, { projection: { _id: 0 } })
              .toArray();
            loaded[colName] = rows;
            lastHashes[colName] = JSON.stringify(rows);
          })
        );
        memoryStore = hydrateCollections(loaded);
        console.log(
          `[OnePay DB] Connected to MongoDB Atlas database "${env.mongoDbName}" (${memoryStore.users.length} users loaded).`
        );
      }
      return memoryStore;
    } catch (err) {
      console.warn(
        `[OnePay DB] MongoDB connection unavailable (${err.message}). Falling back to local store.`
      );
      mongoDb = null;
      if (mongoClient) {
        await mongoClient.close().catch(() => {});
        mongoClient = null;
      }
    }
  }

  ensureDirExists(env.dataFile);
  if (fs.existsSync(env.dataFile)) {
    const raw = fs.readFileSync(env.dataFile, 'utf-8');
    memoryStore = hydrateCollections(JSON.parse(raw));
    return memoryStore;
  }

  memoryStore = hydrateCollections(await buildInitialDataset());
  saveDatabase();
  return memoryStore;
}

function getDatabase() {
  if (!memoryStore) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return memoryStore;
}

function saveDatabase() {
  if (!memoryStore) return;
  if (mongoDb) {
    enqueueMongoSync(false);
    return;
  }
  ensureDirExists(env.dataFile);
  fs.writeFileSync(env.dataFile, JSON.stringify(memoryStore, null, 2), 'utf-8');
}

async function flushDatabase() {
  await syncQueue;
}

async function closeDatabase() {
  await flushDatabase();
  if (mongoClient) {
    await mongoClient.close().catch(() => {});
    mongoClient = null;
    mongoDb = null;
  }
}

async function resetDatabase() {
  memoryStore = hydrateCollections(await buildInitialDataset());
  if (mongoDb) {
    await enqueueMongoSync(true);
    return memoryStore;
  }
  saveDatabase();
  return memoryStore;
}

function getDbStatus() {
  return {
    engine: mongoDb ? 'MongoDB Atlas' : 'Local JSON Store',
    database: env.mongoDbName,
    connectedToMongo: Boolean(mongoDb),
  };
}

module.exports = {
  initDatabase,
  getDatabase,
  saveDatabase,
  flushDatabase,
  closeDatabase,
  resetDatabase,
  getDbStatus,
};
