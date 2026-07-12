import { Server } from "socket.io"
import { createAdapter } from "@socket.io/redis-adapter"
import config from "../config/env.js"
import logger from "../utils/logger.js"

function initializeSocket(httpServer, redisClient) {
    const io = new Server(httpServer, {
        cors: { origin: config.cors.origin, credentials: true }
    })

    const pubClient = redisClient.duplicate()
    const subClient = redisClient.duplicate()

    // Attach error handlers to prevent unhandled errors crashing the process
    pubClient.on('error', (err) => logger.error('Socket.IO Redis pub error', err.message))
    subClient.on('error', (err) => logger.error('Socket.IO Redis sub error', err.message))

    io.adapter(createAdapter(pubClient, subClient))

    io.on('connection', (socket) => {
        logger.info(`Socket connected ${socket.id}`)

        socket.on('disconnect', () => {
            logger.info(`Socket disconnected ${socket.id}`)
        })
    })

    return io
}

export default initializeSocket