import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const statusCode = err.statusCode || 500;
  const rawMessage = err.message || 'Internal Server Error';
  const isInternalError =
    !err.isOperational &&
    (statusCode >= 500 || rawMessage.includes('prisma.') || rawMessage.includes('Transaction API error'));
  const message = isInternalError ? 'Internal server error. Please try again.' : rawMessage;

  if (process.env.NODE_ENV === 'development' || isInternalError) {
    console.error('Error:', {
      message: err.message,
      stack: err.stack,
      url: req.url,
      method: req.method,
    });
  }

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && !isInternalError && {
      details: {
        stack: err.stack,
      },
    }),
  });
};

export const createError = (message: string, statusCode: number = 500): AppError => {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.isOperational = true;
  return error;
};
