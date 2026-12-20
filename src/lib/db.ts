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

export const PER_PAGE = 10;

export interface GuestbookPage {
  messages: Message[];
  total: number;
  today: number;
  thisWeek: number;
}

/** One page of posts plus the stats row. All rows show, regardless of `approved` (PHP parity). */
export async function guestbookPage(page: number): Promise<GuestbookPage> {
  const empty = { messages: [], total: 0, today: 0, thisWeek: 0 };
  try {
    const [[s]] = await db().query<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(DATE(created_at) = CURDATE()), 0) AS today,
              COALESCE(SUM(created_at > DATE_SUB(NOW(), INTERVAL 168 HOUR)), 0) AS thisWeek
         FROM guestbook`,
    );
    const [messages] = await db().query<(Message & mysql.RowDataPacket)[]>(
      'SELECT id, name, message, created_at FROM guestbook ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [PER_PAGE, (page - 1) * PER_PAGE],
    );
    return { messages, total: Number(s.total), today: Number(s.today), thisWeek: Number(s.thisWeek) };
  } catch (e) {
    console.error('guestbookPage failed:', (e as Error).message);
    return empty;
  }
}

export interface NewMessage { name: string; email: string; message: string; ip: string; userAgent: string }

export async function insertMessage(m: NewMessage): Promise<void> {
  await db().execute(
    'INSERT INTO guestbook (name, email, message, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)',
    // Column widths: ip_address VARCHAR(45), user_agent VARCHAR(512).
    [m.name, m.email, m.message, m.ip.slice(0, 45), m.userAgent.slice(0, 512)],
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM-DD hh:mm:ss' to PHP's date('M j, Y'). */
export function shortDate(s: string): string {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** 'YYYY-MM-DD hh:mm:ss' to PHP's date('M j, Y \a\t g:i A'), wall clock as stored. */
export function longDate(s: string): string {
  const [hh, mm] = s.slice(11, 16).split(':').map(Number);
  const h12 = hh % 12 || 12;
  return `${shortDate(s)} at ${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}
