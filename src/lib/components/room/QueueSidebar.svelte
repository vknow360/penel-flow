<script>
    let { panelId, room, onClose } = $props();

    let queueState = $state({ queue: [], currentCandidate: null, estimatedTimePerCandidate: null });

    $effect(() => {
        if (room && room.socket) {
            const handleUpdate = (state) => {
                queueState = state;
            };
            room.socket.on('queue:update', handleUpdate);
            
            // Ask for initial state if not emitted automatically
            // Actually, server doesn't have a specific get state event for room yet, 
            // but it broadcasts on changes. We can emit joinWaiting here just to get the update,
            // or we add a specific 'queue:getState' event. 
            // A simple emit to 'queue:joinWaiting' with no userId just gets the update.
            room.socket.emit('queue:joinWaiting', { panelId, userId: room.user.id });

            return () => {
                room.socket.off('queue:update', handleUpdate);
            };
        }
    });

    function handleNext() {
        room.socket.emit('queue:next', { panelId });
    }

    function handlePrev() {
        room.socket.emit('queue:prev', { panelId });
    }

    function handleKick() {
        if (confirm("Are you sure you want to skip the current candidate?")) {
            room.socket.emit('queue:kick', { panelId });
        }
    }
</script>

<div class="w-80 h-full bg-gray-900 border-l border-gray-800 flex flex-col shadow-2xl z-20">
    <div class="flex items-center justify-between p-4 border-b border-gray-800">
        <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="19" y1="8" x2="19" y2="14"></line><line x1="22" y1="11" x2="16" y2="11"></line></svg>
            Candidate Queue
        </h2>
        <button onclick={onClose} class="text-gray-400 hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
    </div>

    <div class="flex-1 overflow-y-auto p-4">
        <!-- Current Candidate Section -->
        <div class="mb-6">
            <div class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">In Room</div>
            {#if queueState.currentCandidate}
                <div class="bg-indigo-900/30 border border-indigo-500/50 rounded-lg p-3">
                    <div class="flex items-center gap-2 mb-3">
                        <div class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                        <span class="text-indigo-100 font-medium truncate" title={queueState.currentCandidate}>
                            ID: {queueState.currentCandidate.substring(0,8)}...
                        </span>
                    </div>
                    <div class="flex gap-2">
                        <button onclick={handlePrev} class="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs py-1.5 rounded transition-colors" title="Return to previous candidate">
                            ◀ Prev
                        </button>
                        <button onclick={handleKick} class="flex-1 bg-red-900/50 hover:bg-red-800/80 text-red-300 text-xs py-1.5 rounded transition-colors" title="Skip this candidate">
                            Skip
                        </button>
                    </div>
                </div>
            {:else}
                <div class="text-gray-500 text-sm italic py-2">No candidate currently in room</div>
            {/if}
        </div>

        <!-- Up Next Section -->
        <div>
            <div class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 flex justify-between">
                <span>Up Next ({queueState.queue.length})</span>
            </div>
            
            {#if queueState.queue.length > 0}
                <div class="space-y-2 mb-4">
                    {#each queueState.queue as candidateId, i}
                        <div class="bg-gray-800 rounded-lg p-3 flex items-center gap-3">
                            <div class="text-gray-500 font-mono text-sm">{i + 1}.</div>
                            <div class="text-gray-300 truncate text-sm" title={candidateId}>{candidateId.substring(0,12)}...</div>
                        </div>
                    {/each}
                </div>
            {:else}
                <div class="text-gray-500 text-sm italic py-2 mb-4">Queue is empty</div>
            {/if}

            <button 
                onclick={handleNext}
                disabled={queueState.queue.length === 0 && !queueState.currentCandidate}
                class="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-medium py-3 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-lg"
            >
                {queueState.currentCandidate ? 'End & Next Candidate' : 'Admit Next Candidate'} ▶
            </button>
        </div>
    </div>
</div>
