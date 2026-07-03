import { cosmiconfig } from 'cosmiconfig';
import { z } from 'zod';
import { ProjectConfig } from '../types/index.js';
import { defaultConfig } from './defaults.js';
import { logger } from '../utils/logger.js';

const explorer = cosmiconfig('codebloom');

export async function loadConfig(projectRoot?: string): Promise<ProjectConfig> {
  const searchFrom = projectRoot || process.cwd();

  try {
    const result = await explorer.search(searchFrom);

    if (result && result.config) {
      const validated = validateConfig(result.config);
      logger.debug(`Loaded config from ${result.filepath}`);
      return mergeConfigs(defaultConfig, validated);
    }
  } catch (error) {
    logger.warn(`Failed to load config: ${error}`);
  }

  return defaultConfig;
}

export async function loadConfigFromPath(configPath: string): Promise<ProjectConfig> {
  try {
    const result = await explorer.load(configPath);

    if (result && result.config) {
      const validated = validateConfig(result.config);
      return mergeConfigs(defaultConfig, validated);
    }
  } catch (error) {
    logger.warn(`Failed to load config from ${configPath}: ${error}`);
  }

  return defaultConfig;
}

function validateConfig(config: unknown): Partial<ProjectConfig> {
  const ZodSchema = z.object({
    lm: z.object({
      provider: z.enum(['openai', 'anthropic', 'ollama']).optional(),
      openai: z.object({
        apiKey: z.string().optional(),
        model: z.string().optional(),
        baseUrl: z.string().optional(),
        temperature: z.number().min(0).max(2).optional(),
        maxTokens: z.number().positive().optional()
      }).optional(),
      anthropic: z.object({
        apiKey: z.string().optional(),
        model: z.string().optional(),
        temperature: z.number().min(0).max(2).optional(),
        maxTokens: z.number().positive().optional()
      }).optional(),
      ollama: z.object({
        baseUrl: z.string().optional(),
        model: z.string().optional(),
        temperature: z.number().min(0).max(2).optional()
      }).optional()
    }).optional(),
    output: z.object({
      directory: z.string().optional(),
      defaultLanguage: z.enum(['typescript', 'javascript', 'python', 'go']).optional(),
      dryRun: z.boolean().optional(),
      clipboard: z.boolean().optional(),
      format: z.enum(['typescript', 'javascript', 'python', 'go']).optional()
    }).optional(),
    lint: z.object({
      autoFix: z.boolean().optional(),
      eslintConfig: z.string().optional(),
      prettierConfig: z.string().optional()
    }).optional(),
    plugins: z.object({
      directory: z.string().optional(),
      enabled: z.array(z.string()).optional()
    }).optional(),
    logging: z.object({
      level: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).optional(),
      pretty: z.boolean().optional()
    }).optional(),
    cache: z.object({
      enabled: z.boolean().optional(),
      ttl: z.number().optional()
    }).optional(),
    telemetry: z.object({
      enabled: z.boolean().optional()
    }).optional()
  });

  return ZodSchema.parse(config);
}

function mergeConfigs(base: ProjectConfig, override: Partial<ProjectConfig>): ProjectConfig {
  return {
    lm: {
      ...base.lm,
      ...override.lm,
      openai: override.lm?.openai ? { ...base.lm.openai, ...override.lm.openai } : base.lm.openai,
      anthropic: override.lm?.anthropic ? { ...base.lm.anthropic, ...override.lm.anthropic } : base.lm.anthropic,
      ollama: override.lm?.ollama ? { ...base.lm.ollama, ...override.lm.ollama } : base.lm.ollama
    },
    output: { ...base.output, ...override.output },
    lint: { ...base.lint, ...override.lint },
    plugins: { ...base.plugins, ...override.plugins },
    logging: { ...base.logging, ...override.logging },
    cache: { ...base.cache, ...override.cache },
    telemetry: { ...base.telemetry, ...override.telemetry }
  };
}

export function createDefaultConfigFile(projectRoot: string): string {
  const configContent = `export default ${JSON.stringify(defaultConfig, null, 2)};
`;

  return configContent;
}
