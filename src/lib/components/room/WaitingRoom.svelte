<script>
    import { onMount, onDestroy } from 'svelte';
    import { io } from 'socket.io-client';

    let { panelId, userId, onJoin } = $props();

    let socket = $state(null);
    let position = $state(null);
    let estimatedWait = $state(null);
    let isMyTurn = $state(false);
    let countdown = $state(30);
    let skipped = $state(false);
    let countdownInterval;

    onMount(() => {
        socket = io();

        socket.emit('queue:joinWaiting', { panelId, userId });

        socket.on('queue:update', (queueState) => {
            const myIndex = queueState.queue.indexOf(userId);
            if (myIndex !== -1) {
                position = myIndex + 1;
                if (queueState.estimatedTimePerCandidate) {
                    estimatedWait = myIndex * queueState.estimatedTimePerCandidate;
                }
            } else if (queueState.currentCandidate === userId) {
                // Technically it's their turn if they are the current candidate
                position = 0;
            } else {
                position = null;
            }
        });

        socket.on('queue:yourTurn', () => {
            isMyTurn = true;
            countdown = 30;
            countdownInterval = setInterval(() => {
                countdown--;
                if (countdown <= 0) {
                    clearInterval(countdownInterval);
                }
            }, 1000);
        });

        socket.on('queue:skipped', () => {
            isMyTurn = false;
            skipped = true;
            if (countdownInterval) clearInterval(countdownInterval);
        });
    });

    onDestroy(() => {
        if (countdownInterval) clearInterval(countdownInterval);
        if (socket) socket.disconnect();
    });

    function formatTime(seconds) {
        if (!seconds) return 'calculating...';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return m > 0 ? `~${m} min` : `~${s} sec`;
    }

    function handleJoinClick() {
        if (countdownInterval) clearInterval(countdownInterval);
        if (socket) socket.disconnect();
        onJoin();
    }
</script>

<div class="h-screen w-screen bg-gray-950 flex flex-col items-center justify-center p-4">
    {#if skipped}
        <div class="max-w-md w-full bg-red-900/20 border border-red-500/50 rounded-2xl p-8 text-center shadow-2xl">
            <div class="text-red-400 text-6xl mb-4">⚠️</div>
            <h2 class="text-2xl font-bold text-white mb-2">You missed your turn!</h2>
            <p class="text-red-200">You did not join the room in time and have been skipped.</p>
        </div>
    {:else if isMyTurn}
        <div class="max-w-md w-full bg-indigo-900/20 border border-indigo-500/50 rounded-2xl p-8 text-center shadow-2xl relative overflow-hidden">
            <div class="absolute inset-0 bg-indigo-500/10 animate-pulse"></div>
            <div class="relative z-10">
                <div class="text-indigo-400 text-6xl mb-4">🎉</div>
                <h2 class="text-3xl font-bold text-white mb-6">It's Your Turn!</h2>
                
                <button 
                    onclick={handleJoinClick}
                    class="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xl py-4 rounded-xl shadow-[0_0_20px_rgba(79,70,229,0.4)] hover:shadow-[0_0_30px_rgba(79,70,229,0.6)] transition-all transform hover:scale-[1.02] active:scale-95"
                >
                    JOIN ROOM NOW
                </button>
                
                <div class="mt-6 text-xl font-mono text-white/80">
                    Time remaining: <span class="{countdown <= 10 ? 'text-red-400 animate-bounce inline-block' : 'text-indigo-300'}">{countdown}s</span>
                </div>
            </div>
        </div>
    {:else if position !== null}
        <div class="max-w-md w-full bg-gray-900 rounded-2xl p-8 text-center shadow-2xl border border-gray-800">
            <h2 class="text-xl font-medium text-gray-400 mb-8">Waiting Room</h2>
            
            <div class="mb-8">
                <div class="text-sm text-gray-500 uppercase tracking-widest mb-2">Your Position</div>
                <div class="text-8xl font-black text-white">{position}</div>
            </div>
            
            <div class="bg-gray-800 rounded-xl p-4 mb-6">
                <div class="text-sm text-gray-400 mb-1">Estimated Wait Time</div>
                <div class="text-2xl font-semibold text-indigo-300">{formatTime(estimatedWait)}</div>
            </div>
            
            <p class="text-gray-500 text-sm">
                Please keep this page open. When it's your turn, a "Join" button will appear here and you'll have 30 seconds to enter.
            </p>
        </div>
    {:else}
        <div class="text-white text-xl animate-pulse">Connecting to queue...</div>
    {/if}
</div>
