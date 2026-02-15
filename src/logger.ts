export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

import { appendFileSync } from 'fs';

export class Logger {
  private level: LogLevel;
  private logFile?: string;

  // Logger supports optional file logging when `logFile` is provided.
  constructor(level: LogLevel = LogLevel.INFO, logFile?: string) {
    this.level = level;
    this.logFile = logFile;
  }

  private formatMessage(level: string, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level}] ${message}`;
  }

  private write(message: string, level: LogLevel): void {
    if (level >= this.level) {
      console.log(message);
      if (this.logFile) {
        try {
          appendFileSync(this.logFile, message + '\n');
        } catch {
          // Fail silently for file logging to avoid crashing the app
        }
      }
    }
  }

  debug(message: string): void {
    this.write(this.formatMessage('DEBUG', message), LogLevel.DEBUG);
  }

  info(message: string): void {
    this.write(this.formatMessage('INFO', message), LogLevel.INFO);
  }

  warn(message: string): void {
    this.write(this.formatMessage('WARN', message), LogLevel.WARN);
  }

  error(message: string, error?: Error): void {
    const fullMessage = error ? `${message}\n${error.stack}` : message;
    this.write(this.formatMessage('ERROR', fullMessage), LogLevel.ERROR);
  }
}

export const createLogger = (
  level: LogLevel = LogLevel.INFO,
  logFile?: string
): Logger => {
  return new Logger(level, logFile);
};
