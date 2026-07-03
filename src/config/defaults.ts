import { ProjectConfig } from '../types/index.js';

export const defaultConfig: ProjectConfig = {
  lm: {
    provider: 'openai',
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      model: 'gpt-4-turbo',
      baseUrl: 'https://api.openai.com/v1',
      temperature: 0.3,
      maxTokens: 4000
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY || '',
      model: 'claude-3-5-sonnet-20240620',
      temperature: 0.3,
      maxTokens: 4000
    },
    ollama: {
      baseUrl: 'http://localhost:11434',
      model: 'codellama',
      temperature: 0.3
    }
  },
  output: {
    directory: 'generated',
    defaultLanguage: 'typescript',
    dryRun: false,
    clipboard: false,
    format: 'typescript'
  },
  lint: {
    autoFix: true,
    eslintConfig: 'eslint.config.js',
    prettierConfig: '.prettierrc'
  },
  plugins: {
    directory: './plugins',
    enabled: []
  },
  logging: {
    level: 'info',
    pretty: true
  },
  cache: {
    enabled: true,
    ttl: 3600
  },
  telemetry: {
    enabled: false
  }
};

export function getDefaultOutputDirectory(): string {
  return defaultConfig.output.directory;
}

export function getDefaultLanguage() {
  return defaultConfig.output.defaultLanguage;
}
