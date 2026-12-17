import dotenv from 'dotenv';

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 5000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/tripmate',
  jwtSecret: requireEnv('JWT_SECRET'),
  adminUsername: process.env.ADMIN_USERNAME ?? 'admin',
  adminPassword: requireEnv('ADMIN_PASSWORD'),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV ?? 'development',
};