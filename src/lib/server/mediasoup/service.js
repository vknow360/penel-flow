import * as mediasoup from 'mediasoup';
import { config } from './config.js';

const workers = [];
let nextWorkerIndex = 0;
const routers = new Map(); // panelId -> Router

export async function createWorkers() {
    console.log(`Starting ${config.numWorkers} mediasoup workers...`);
    for (let i = 0; i < config.numWorkers; i++) {
        const worker = await mediasoup.createWorker(config.worker);

        worker.on('died', () => {
            console.error(`mediasoup Worker died [pid:${worker.pid}]`);
            process.exit(1);
        });

        workers.push(worker);
        console.log(`mediasoup Worker created [pid:${worker.pid}]`);
    }
}

export function getNextWorker() {
    const worker = workers[nextWorkerIndex];
    nextWorkerIndex = (nextWorkerIndex + 1) % workers.length;
    return worker;
}

export async function createRouter(panelId) {
    if (routers.has(panelId)) return routers.get(panelId);

    const worker = getNextWorker();
    const router = await worker.createRouter({
        mediaCodecs: config.router.mediaCodecs,
    });

    routers.set(panelId, router);
    console.log(`Router created for panel ${panelId}`);

    router.on('close', () => routers.delete(panelId));

    return router;
}

export async function createWebRtcTransport(router, appData = {}) {
    const transport = await router.createWebRtcTransport({
        ...config.webRtcTransport,
        appData
    });

    return {
        transport,
        params: {
            id: transport.id,
            iceParameters: transport.iceParameters,
            iceCandidates: transport.iceCandidates,
            dtlsParameters: transport.dtlsParameters,
        },
    };
}

export function closeRouter(panelId) {
    const router = routers.get(panelId);
    if (router) {
        router.close();
        routers.delete(panelId);
        console.log(`Router for panel ${panelId} closed.`);
    }
}
