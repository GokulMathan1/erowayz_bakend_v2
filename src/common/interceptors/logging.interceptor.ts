import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';

// ANSI escape color codes
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
};

function formatMethod(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return `${colors.bold}${colors.green}${method}${colors.reset}`;
    case 'POST':
      return `${colors.bold}${colors.yellow}${method}${colors.reset}`;
    case 'PUT':
      return `${colors.bold}${colors.blue}${method}${colors.reset}`;
    case 'PATCH':
      return `${colors.bold}${colors.cyan}${method}${colors.reset}`;
    case 'DELETE':
      return `${colors.bold}${colors.red}${method}${colors.reset}`;
    default:
      return `${colors.bold}${colors.magenta}${method}${colors.reset}`;
  }
}

function formatStatus(statusCode: number): string {
  if (statusCode >= 500) {
    return `${colors.bold}${colors.red}${statusCode}${colors.reset}`;
  }
  if (statusCode >= 400) {
    return `${colors.bold}${colors.yellow}${statusCode}${colors.reset}`;
  }
  if (statusCode >= 300) {
    return `${colors.bold}${colors.cyan}${statusCode}${colors.reset}`;
  }
  if (statusCode >= 200) {
    return `${colors.bold}${colors.green}${statusCode}${colors.reset}`;
  }
  return `${statusCode}`;
}

function formatDuration(duration: number): string {
  if (duration >= 1000) {
    return `${colors.bold}${colors.red}+${duration}ms${colors.reset}`;
  }
  if (duration >= 300) {
    return `${colors.yellow}+${duration}ms${colors.reset}`;
  }
  return `${colors.dim}+${duration}ms${colors.reset}`;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'otp',
  'token',
  'refreshToken',
  'accessToken',
  'pin',
  'secret',
]);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SENSITIVE_KEYS.has(k) ? '[REDACTED]' : redact(v),
      ]),
    );
  }
  return value;
}

function formatPayload(data: unknown, maxLen = 1500): string {
  if (data === undefined || data === null) return '';
  if (typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 0) {
    return '';
  }
  try {
    const str = JSON.stringify(redact(data));
    if (!str) return '';
    return str.length > maxLen ? `${str.slice(0, maxLen)}... [truncated]` : str;
  } catch {
    return '[unserializable]';
  }
}

function shouldLogPayloads(): boolean {
  if (process.env.ENABLE_PAYLOAD_LOGS === 'false') return false;
  return (
    process.env.ENABLE_PAYLOAD_LOGS === 'true' ||
    process.env.NODE_ENV !== 'production'
  );
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const { method, originalUrl, body, query, params } = req;
    const startTime = Date.now();
    const logPayloads = shouldLogPayloads();

    const reqParts = [
      formatPayload(params) ? `params=${formatPayload(params)}` : '',
      formatPayload(query) ? `query=${formatPayload(query)}` : '',
      formatPayload(body) ? `body=${formatPayload(body)}` : '',
    ].filter(Boolean);

    return next.handle().pipe(
      tap({
        next: (responseBody) => {
          const duration = Date.now() - startTime;
          const statusCode = res.statusCode;

          this.logger.log(
            `${formatMethod(method)} ${originalUrl} ${formatStatus(statusCode)} ${formatDuration(duration)}`,
          );

          if (logPayloads) {
            if (reqParts.length > 0) {
              this.logger.debug(`  Req: ${reqParts.join(' | ')}`);
            }
            const resPreview = formatPayload(responseBody);
            if (resPreview) {
              this.logger.debug(`  Res: ${resPreview}`);
            }
          }
        },
        error: (err) => {
          const duration = Date.now() - startTime;
          const statusCode =
            err?.status || err?.statusCode || res.statusCode || 500;

          this.logger.warn(
            `${formatMethod(method)} ${originalUrl} ${formatStatus(statusCode)} ${formatDuration(duration)}`,
          );

          if (logPayloads) {
            if (reqParts.length > 0) {
              this.logger.debug(`  Req: ${reqParts.join(' | ')}`);
            }
            const errBody = err?.response ?? err?.message;
            const errPreview = formatPayload(errBody);
            if (errPreview) {
              this.logger.warn(`  Err: ${errPreview}`);
            }
          }
        },
      }),
    );
  }
}
