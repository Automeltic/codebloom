import Database from 'better-sqlite3';
import { logger } from '../utils/logger.js';
import { CacheEntry, PluginEntry, PromptTemplateEntry } from '../types/index.js';

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    const dbPath = process.env.CODEBLOOM_DB || './.codebloom.db';
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    initializeTables(db);
  }
  return db;
}

function initializeTables(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS generation_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description_hash TEXT UNIQUE NOT NULL,
      language TEXT NOT NULL,
      context_hash TEXT,
      result TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      ttl_seconds INTEGER DEFAULT 3600
    );

    CREATE TABLE IF NOT EXISTS plugin_registry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      version TEXT NOT NULL,
      path TEXT NOT NULL,
      hooks TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      installed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS prompt_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plugin_id INTEGER REFERENCES plugin_registry(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      template TEXT NOT NULL,
      language TEXT,
      unique_name TEXT,
      UNIQUE(plugin_id, name)
    );
  `);

  logger.debug('Database tables initialized');
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function getCachedGeneration(descriptionHash: string, language: string): CacheEntry | null {
  const database = getDatabase();
  const stmt = database.prepare(`
    SELECT * FROM generation_cache
    WHERE description_hash = ? AND language = ?
    AND (strftime('%s', 'now') - strftime('%s', created_at)) < ttl_seconds
  `);

  const row = stmt.get(descriptionHash, language) as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    id: row.id as number,
    descriptionHash: row.description_hash as string,
    language: row.language as string,
    contextHash: row.context_hash as string,
    result: row.result as string,
    createdAt: row.created_at as string,
    ttlSeconds: row.ttl_seconds as number
  };
}

export function setCachedGeneration(
  descriptionHash: string,
  language: string,
  contextHash: string | null,
  result: string,
  ttlSeconds: number = 3600
): void {
  const database = getDatabase();
  const stmt = database.prepare(`
    INSERT OR REPLACE INTO generation_cache (description_hash, language, context_hash, result, ttl_seconds)
    VALUES (?, ?, ?, ?, ?)
  `);

  stmt.run(descriptionHash, language, contextHash, result, ttlSeconds);
}

export function clearCache(): void {
  const database = getDatabase();
  database.exec('DELETE FROM generation_cache');
  logger.info('Generation cache cleared');
}

export function getInstalledPlugins(): PluginEntry[] {
  const database = getDatabase();
  const stmt = database.prepare('SELECT * FROM plugin_registry WHERE enabled = 1');
  const rows = stmt.all() as Record<string, unknown>[];

  return rows.map(row => ({
    id: row.id as number,
    name: row.name as string,
    version: row.version as string,
    path: row.path as string,
    hooks: row.hooks as string,
    enabled: row.enabled as number,
    installedAt: row.installed_at as string
  }));
}

export function registerPlugin(
  name: string,
  version: string,
  path: string,
  hooks: string[]
): void {
  const database = getDatabase();
  const stmt = database.prepare(`
    INSERT OR REPLACE INTO plugin_registry (name, version, path, hooks, enabled)
    VALUES (?, ?, ?, ?, 1)
  `);

  stmt.run(name, version, path, JSON.stringify(hooks));
  logger.info(`Plugin registered: ${name}@${version}`);
}

export function unregisterPlugin(name: string): void {
  const database = getDatabase();
  const stmt = database.prepare('DELETE FROM plugin_registry WHERE name = ?');
  stmt.run(name);
  logger.info(`Plugin unregistered: ${name}`);
}

export function getPromptTemplates(pluginId?: number): PromptTemplateEntry[] {
  const database = getDatabase();
  let stmt;

  if (pluginId) {
    stmt = database.prepare('SELECT * FROM prompt_templates WHERE plugin_id = ?');
    return (stmt.all(pluginId) as Record<string, unknown>[]).map(mapPromptTemplate);
  }

  stmt = database.prepare('SELECT * FROM prompt_templates');
  return (stmt.all() as Record<string, unknown>[]).map(mapPromptTemplate);
}

export function savePromptTemplate(
  pluginId: number,
  name: string,
  description: string,
  template: string,
  language: string
): void {
  const database = getDatabase();
  const uniqueName = `${name}-${language}`;
  const stmt = database.prepare(`
    INSERT OR REPLACE INTO prompt_templates (plugin_id, name, description, template, language, unique_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  stmt.run(pluginId, name, description, template, language, uniqueName);
}

function mapPromptTemplate(row: Record<string, unknown>): PromptTemplateEntry {
  return {
    id: row.id as number,
    pluginId: row.plugin_id as number,
    name: row.name as string,
    description: row.description as string,
    template: row.template as string,
    language: row.language as string,
    uniqueName: row.unique_name as string
  };
}
