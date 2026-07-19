import winston from 'winston';

const isProduction = process.env.NODE_ENV === 'production';

// Define log level levels and styles
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }), // Include stack trace for errors
    isProduction 
      ? winston.format.json() // Cloud structured logs format
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ level, message, timestamp, stack }) => {
            return `${timestamp} [${level}]: ${stack || message}`;
          })
        )
  ),
  transports: [
    new winston.transports.Console()
  ]
});

export default logger;
