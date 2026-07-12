import "dotenv/config";

const config = {
    port: process.env.PORT || 8080,
    node_env: process.env.NODE_ENV || "development",

    db: {
        url: process.env.DATABASE_URL,
    },

    redis: {
        url: process.env.REDIS_URL,
    },

    jwt: {
        secret: process.env.JWT_SECRET,
        expiresIn: process.env.JWT_EXPIRES_IN,
    },

    cors: {
        origin: process.env.CLIENT_URL,
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
        exposedHeaders: [
            "Content-Length",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset",
        ],
        credentials: true,
        maxAge: 600,
        optionsSuccessStatus: 204,
    },
};

export default config;