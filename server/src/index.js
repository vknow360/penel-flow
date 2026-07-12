import express from "express"
import cors from "cors"
import config from "./config/env.js"
import logger from "./utils/logger.js"
import { redis } from "./config/redis.js"
import { createServer } from "http"
import { errorHandler } from "./middleware/errorHandler.js"
import initializeSocket from "./socket/index.js"

const app = express()
const httpServer = createServer(app)

// Middleware
app.use(express.json())
app.use(cors(config.cors))

// Initialize Socket.IO
const io = initializeSocket(httpServer, redis)

// Routes
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "healthy",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
    })
})

// Error handler (must be last)
app.use(errorHandler)

httpServer.listen(config.port, () => {
    logger.info(`Server is running on port ${config.port}`)
})