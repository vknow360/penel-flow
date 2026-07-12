import { format as _format, createLogger, transports as _transports } from 'winston';
const { combine, timestamp, printf, colorize, json } = _format;

const activeLogLevel = process.env.LOG_LEVEL || 'info';

const localConsoleFormat = combine(
    colorize({ all: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    printf((info) => `[${info.timestamp}] ${info.level}: ${info.message}`)
);

const logger = createLogger({
    level: activeLogLevel,
    format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        json()
    ),
    transports: []
});

if (process.env.NODE_ENV === 'production') {
    logger.add(new _transports.File({
        filename: 'logs/combined.log'
    }));

    logger.add(new _transports.File({
        filename: 'logs/error.log',
        level: 'error'
    }));
} else {
    logger.add(new _transports.Console({
        format: localConsoleFormat
    }));
}

export default logger;