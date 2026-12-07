import mongoose from 'mongoose';

// Disable Mongoose command buffering so queries do not hang for 10 seconds if MongoDB is offline
mongoose.set('bufferCommands', false);

let isMongoDBConnected = false;

export const isDBConnected = () => isMongoDBConnected && mongoose.connection.readyState === 1;

/**
 * Connect to MongoDB database
 */
const connectDB = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/agricycle';
  const isPlaceholder = uri.includes('<username>') || uri.includes('<password>');

  if (isPlaceholder) {
    isMongoDBConnected = false;
    console.error('❌ MONGO_URI contains placeholder credentials. Update server/.env with a valid MongoDB connection string.');
    console.warn('⚠️ Falling back to non-persistent in-memory database. Data WILL NOT persist to MongoDB after server restart.');
    return;
  }

  const isRemoteUri =
    uri.startsWith('mongodb+srv://') ||
    (!uri.includes('127.0.0.1') && !uri.includes('localhost'));
  const timeoutMs = isRemoteUri ? 15000 : 3000;

  try {
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: timeoutMs });
    isMongoDBConnected = true;
    console.log(`✅ MongoDB Connected: ${conn.connection.host} (persistent storage active)`);
  } catch (error) {
    isMongoDBConnected = false;
    console.error(`❌ MongoDB Unavailable (${error.message}).`);
    console.warn('⚠️ Falling back to non-persistent in-memory database. Data WILL NOT persist to MongoDB after server restart.');
  }
};

export default connectDB;

