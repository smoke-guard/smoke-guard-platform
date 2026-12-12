import { readFile } from 'fs/promises';
import pool from './db.js';

const SCHEMA_PATH = new URL('../../db/schema.sql', import.meta.url);

export const initDatabase = async () => {
  try {
    await pool.query('SELECT NOW()');
    const schemaSql = await readFile(SCHEMA_PATH, 'utf8');
    await pool.query(schemaSql);
    console.log('Đã khởi tạo đủ các bảng và index cho SmokeGuard');
  } catch (error) {
    console.error('Lỗi khởi tạo bảng CSDL:', error);
    throw error;
  }
};
