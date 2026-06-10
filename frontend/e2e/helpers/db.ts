import { Pool } from 'pg';

const pool = new Pool({
  connectionString: 'postgresql://kms_user:kms_password@localhost:5432/kms_test',
});

// 按依赖顺序排列，CASCADE 会处理外键约束
const TABLES = [
  'comments',
  'document_shares',
  'ai_messages',
  'ai_conversations',
  'ai_provider_models',
  'ai_providers',
  'document_tags',
  'document_versions',
  'favorites',
  'knowledge_edges',
  'documents',
  'tags',
  'users',
];

export async function cleanDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const table of TABLES) {
      await client.query(`TRUNCATE TABLE "${table}" CASCADE`);
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
