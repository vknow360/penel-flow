import { setupSocketIo } from './index.js';

export const webSocketServer = {
    name: 'webSocketServer',
    configureServer(server) {
        setupSocketIo(server.httpServer);
    }
};
