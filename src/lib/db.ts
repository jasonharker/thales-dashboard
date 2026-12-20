import mysql from 'mysql2/promise';

let pool: mysql.Pool | undefined;

/** The shared pool, created on first use. Same env contract as the PHP app. */
export function db(): mysql.Pool {
  pool ??= mysql.createPool({
    host: process.env.DB_HOST || 'mariadb',
    database: process.env.DB_NAME || 'lemp_db',
    user: process.env.DB_USER || 'lemp_user',
    password: process.env.DB_PASS,
    charset: 'utf8mb4',
    // Return DATETIME/TIMESTAMP as the server's string: PHP printed the stored date as-is.
    dateStrings: true,
    connectTimeout: 2000,
    connectionLimit: 5,
  });
  return pool;
}

/** True when a trivial query succeeds; drives the nav DB pill. */
export async function dbOnline(): Promise<boolean> {
  try {
    await db().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export interface Message { id: number; name: string; message: string; created_at: string }

/** Newest guestbook posts, or [] when the database is unreachable. */
export async function recentMessages(limit = 3): Promise<Message[]> {
  try {
    const [rows] = await db().query<(Message & mysql.RowDataPacket)[]>(
      'SELECT id, name, message, created_at FROM guestbook ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
    return rows;
  } catch (e) {
    console.error('recentMessages failed:', (e as Error).message);
    return [];
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM-DD hh:mm:ss' to PHP's date('M j, Y'). */
export function shortDate(s: string): string {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
