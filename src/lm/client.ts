import { LMConfig, GenerationRequest } from '../types/index.js';
import { countTokensForModel } from '../utils/tokenCounter.js';
import { logger } from '../utils/logger.js';
import OpenAI from 'openai';

export interface LMResponse {
  content: string;
  reasoning?: string;
  tokensUsed: number;
  finishReason: string;
}

export interface StreamingCallback {
  (token: string): void;
}

export abstract class BaseLMClient {
  protected config: LMConfig;
  protected model: string;

  constructor(config: LMConfig) {
    this.config = config;
    this.model = this.getModel();
  }

  protected abstract getModel(): string;

  abstract generate(prompt: string, request?: Partial<GenerationRequest>): Promise<LMResponse>;
  abstract generateStream(prompt: string, request?: Partial<GenerationRequest>, callback?: StreamingCallback): Promise<void>;

  protected createMetadata(tokensUsed: number, cached: boolean, startTime: number): { model: string; tokensUsed: number; generationTimeMs: number; cached: boolean } {
    return {
      model: this.model,
      tokensUsed,
      generationTimeMs: Date.now() - startTime,
      cached
    };
  }
}

export class OpenAIClient extends BaseLMClient {
  private client: OpenAI;

  constructor(config: LMConfig) {
    super(config);
    const openaiConfig = config.openai!;
    this.client = new OpenAI({
      apiKey: openaiConfig.apiKey || process.env.OPENAI_API_KEY,
      baseURL: openaiConfig.baseUrl || process.env.OPENAI_BASE_URL
    });
  }

  protected getModel(): string {
    return this.config.openai?.model || 'gpt-4-turbo';
  }

  async generate(prompt: string, _request?: Partial<GenerationRequest>): Promise<LMResponse> {
    const startTime = Date.now();
    logger.debug('Calling OpenAI API...');

    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'You are an expert code generation assistant. Generate clean, lint-compliant code based on the user\'s description. Always format your response with proper code blocks.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: this.config.openai?.temperature || 0.3,
        max_tokens: this.config.openai?.maxTokens || 4000
      });

      const content = response.choices[0]?.message?.content || '';
      const tokensUsed = response.usage?.total_tokens || countTokensForModel(prompt + content, this.model);
      const finishReason = response.choices[0]?.finish_reason || 'stop';

      logger.debug(`OpenAI response: ${tokensUsed} tokens, finish_reason: ${finishReason}`);

      return {
        content,
        tokensUsed,
        finishReason
      };
    } catch (error) {
      logger.error(`OpenAI API error: ${error}`);
      throw error;
    }
  }

  async generateStream(
    prompt: string,
    _request?: Partial<GenerationRequest>,
    callback?: StreamingCallback
  ): Promise<void> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: 'You are an expert code generation assistant. Generate clean, lint-compliant code based on the user\'s description.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: this.config.openai?.temperature || 0.3,
      max_tokens: this.config.openai?.maxTokens || 4000,
      stream: true
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content || '';
      if (token && callback) {
        callback(token);
      }
    }
  }
}

export class AnthropicClient extends BaseLMClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: LMConfig) {
    super(config);
    this.apiKey = config.anthropic?.apiKey || process.env.ANTHROPIC_API_KEY || '';
    this.baseUrl = 'https://api.anthropic.com/v1';
  }

  protected getModel(): string {
    return this.config.anthropic?.model || 'claude-3-5-sonnet-20240620';
  }

  async generate(prompt: string, _request?: Partial<GenerationRequest>): Promise<LMResponse> {
    const startTime = Date.now();
    logger.debug('Calling Anthropic API...');

    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: this.config.anthropic?.maxTokens || 4000,
          temperature: this.config.anthropic?.temperature || 0.3,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }

      const data = await response.json() as {
        content: Array<{ type: string; text: string }>;
        usage: { input_tokens: number; output_tokens: number };
        stop_reason: string;
      };

      const content = data.content.find(c => c.type === 'text')?.text || '';
      const tokensUsed = data.usage.input_tokens + data.usage.output_tokens;

      return {
        content,
        tokensUsed,
        finishReason: data.stop_reason
      };
    } catch (error) {
      logger.error(`Anthropic API error: ${error}`);
      throw error;
    }
  }

  async generateStream(
    prompt: string,
    _request?: Partial<GenerationRequest>,
    callback?: StreamingCallback
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.config.anthropic?.maxTokens || 4000,
        temperature: this.config.anthropic?.temperature || 0.3,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        stream: true
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API error: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') return;

          try {
            const chunk = JSON.parse(data) as { type: string; delta?: { text?: string } };
            if (chunk.type === 'content_block_delta' && chunk.delta?.text && callback) {
              callback(chunk.delta.text);
            }
          } catch {}
        }
      }
    }
  }
}

export class OllamaClient extends BaseLMClient {
  private baseUrl: string;

  constructor(config: LMConfig) {
    super(config);
    this.baseUrl = config.ollama?.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  }

  protected getModel(): string {
    return this.config.ollama?.model || 'codellama';
  }

  async generate(prompt: string, _request?: Partial<GenerationRequest>): Promise<LMResponse> {
    const startTime = Date.now();
    logger.debug(`Calling Ollama API at ${this.baseUrl}...`);

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt,
          stream: false,
          temperature: this.config.ollama?.temperature || 0.3
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }

      const data = await response.json() as {
        response: string;
        context?: number[];
      };

      const tokensUsed = data.context ? data.context.length : countTokensForModel(prompt + data.response, this.model);

      return {
        content: data.response,
        tokensUsed,
        finishReason: 'stop'
      };
    } catch (error) {
      logger.error(`Ollama API error: ${error}`);
      throw error;
    }
  }

  async generateStream(
    prompt: string,
    _request?: Partial<GenerationRequest>,
    callback?: StreamingCallback
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        prompt,
        stream: true,
        temperature: this.config.ollama?.temperature || 0.3
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value, { stream: true });
      const lines = text.split('\n');

      for (const line of lines) {
        if (line) {
          try {
            const chunk = JSON.parse(line) as { response?: string };
            if (chunk.response && callback) {
              callback(chunk.response);
            }
          } catch {}
        }
      }
    }
  }
}

export function createLMClient(config: LMConfig): BaseLMClient {
  switch (config.provider) {
    case 'anthropic':
      return new AnthropicClient(config);
    case 'ollama':
      return new OllamaClient(config);
    case 'openai':
    default:
      return new OpenAIClient(config);
  }
}
