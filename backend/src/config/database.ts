import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from './env.js';
import { Admin } from '../models/Admin.js';

export async function connectDatabase(uri: string = env.mongodbUri): Promise<void> {
  await mongoose.connect(uri);
  await ensureDefaultAdmin();
}

export async function dropDatabase(): Promise<void> {
  await mongoose.connection.dropDatabase();
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export async function ensureDefaultAdmin(): Promise<void> {
  const existing = await Admin.findOne({});
  if (!existing) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 10);
    await Admin.create({
      username: env.adminUsername.trim().toLowerCase(),
      passwordHash,
      status: 'ACTIVE',
    });
  }
}
