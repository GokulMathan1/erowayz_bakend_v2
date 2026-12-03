import { Response } from 'express';

export interface CapturedServiceResult<T = unknown> {
  statusCode: number;
  data: T;
  meta?: unknown;
}

/**
 * Runs an existing NestJS service method that writes to Express `Response`
 * and captures its JSON payload in memory so multiple services can be
 * aggregated in parallel via `Promise.all`.
 */
export async function captureServiceResponse<T = unknown>(
  executor: (mockRes: Response) => Promise<unknown>,
): Promise<CapturedServiceResult<T>> {
  let capturedStatus = 200;
  let capturedBody: { data?: T; meta?: unknown } = {};

  const mockRes = {
    status(code: number) {
      capturedStatus = code;
      return this;
    },
    json(body: { data?: T; meta?: unknown }) {
      capturedBody = body;
      return this;
    },
  } as unknown as Response;

  await executor(mockRes);

  return {
    statusCode: capturedStatus,
    data: capturedBody?.data as T,
    meta: capturedBody?.meta,
  };
}
