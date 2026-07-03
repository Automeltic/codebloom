export const configSchema = {
  type: 'object',
  properties: {
    lm: {
      type: 'object',
      properties: {
        provider: {
          type: 'string',
          enum: ['openai', 'anthropic', 'ollama']
        },
        openai: {
          type: 'object',
          properties: {
            apiKey: { type: 'string' },
            model: { type: 'string' },
            baseUrl: { type: 'string' },
            temperature: { type: 'number', minimum: 0, maximum: 2 },
            maxTokens: { type: 'number', minimum: 1 }
          }
        },
        anthropic: {
          type: 'object',
          properties: {
            apiKey: { type: 'string' },
            model: { type: 'string' },
            temperature: { type: 'number', minimum: 0, maximum: 2 },
            maxTokens: { type: 'number', minimum: 1 }
          }
        },
        ollama: {
          type: 'object',
          properties: {
            baseUrl: { type: 'string' },
            model: { type: 'string' },
            temperature: { type: 'number', minimum: 0, maximum: 2 }
          }
        }
      }
    },
    output: {
      type: 'object',
      properties: {
        directory: { type: 'string' },
        defaultLanguage: {
          type: 'string',
          enum: ['typescript', 'javascript', 'python', 'go']
        },
        dryRun: { type: 'boolean' },
        clipboard: { type: 'boolean' },
        format: {
          type: 'string',
          enum: ['typescript', 'javascript', 'python', 'go']
        }
      }
    },
    lint: {
      type: 'object',
      properties: {
        autoFix: { type: 'boolean' },
        eslintConfig: { type: 'string' },
        prettierConfig: { type: 'string' }
      }
    },
    plugins: {
      type: 'object',
      properties: {
        directory: { type: 'string' },
        enabled: { type: 'array', items: { type: 'string' } }
      }
    },
    logging: {
      type: 'object',
      properties: {
        level: {
          type: 'string',
          enum: ['trace', 'debug', 'info', 'warn', 'error', 'fatal']
        },
        pretty: { type: 'boolean' }
      }
    },
    cache: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        ttl: { type: 'number' }
      }
    },
    telemetry: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' }
      }
    }
  }
};
