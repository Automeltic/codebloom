import pino from 'pino';

const level = (process.env.LOG_LEVEL as pino.Level) || 'info';
const pretty = process.env.LOG_PRETTY === 'true';

export const logger = pino({
  level,
  transport: pretty ? {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss',
      ignore: 'pid,hostname'
    }
  } : undefined
});

export function createChildLogger(context: Record<string, unknown>) {
  return logger.child(context);
}
