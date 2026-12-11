<script>
    import { onMount, onDestroy } from 'svelte';
    
    let { panelId, room, onClose, joinedAt } = $props();

    let messages = $state([]);
    let input = $state('');
    let bottomRef = $state();

    $effect(() => {
        if (room && room.socket) {
            room.socket.emit('chat:history', { panelId, since: joinedAt }, (response) => {
                if (response.success && response.messages) {
                    messages = response.messages;
                }
            });

            const handleReceive = (message) => {
                messages = [...messages, message];
            };

            room.socket.on('chat:receive', handleReceive);

            return () => {
                room.socket.off('chat:receive', handleReceive);
            };
        }
    });

    $effect(() => {
        if (messages.length > 0 && bottomRef) {
            bottomRef.scrollIntoView({ behavior: 'smooth' });
        }
    });

    function sendMessage(e) {
        e.preventDefault();
        if (!input.trim()) return;
        
        room.socket.emit('chat:send', { 
            panelId, 
            userId: room.user.id,
            content: input.trim() 
        });
        
        input = '';
    }

    function formatTime(isoString) {
        const d = new Date(isoString);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
</script>

<div class="w-80 h-full bg-gray-900 border-l border-gray-800 flex flex-col shadow-2xl z-20">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-gray-800">
        <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            Room Chat
        </h2>
        <button onclick={onClose} class="text-gray-400 hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
    </div>

    <!-- Messages -->
    <div class="flex-1 overflow-y-auto p-4 space-y-4">
        <div class="flex items-center justify-center my-4">
            <div class="bg-gray-800 text-gray-400 text-xs px-3 py-1 rounded-full">
                You joined the room
            </div>
        </div>

        {#each messages as msg (msg.id)}
            {@const isMe = msg.senderId === room.user.id}
            <div class="flex flex-col {isMe ? 'items-end' : 'items-start'}">
                <div class="flex items-baseline gap-2 mb-1">
                    <span class="text-xs font-medium {isMe ? 'text-indigo-300' : 'text-gray-400'}">
                        {isMe ? 'You' : msg.senderName}
                    </span>
                    <span class="text-[10px] text-gray-500">{formatTime(msg.sentAt)}</span>
                </div>
                <div class="max-w-[90%] rounded-2xl px-4 py-2 text-sm {isMe ? 'bg-indigo-600 text-white rounded-tr-sm' : 'bg-gray-800 text-gray-200 rounded-tl-sm'}">
                    {msg.content}
                </div>
            </div>
        {/each}
        <div bind:this={bottomRef}></div>
    </div>

    <!-- Input -->
    <form onsubmit={sendMessage} class="p-4 border-t border-gray-800 bg-gray-900">
        <div class="relative">
            <input 
                type="text" 
                bind:value={input} 
                placeholder="Type a message..." 
                class="w-full bg-gray-800 border border-gray-700 rounded-full py-2.5 pl-4 pr-10 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm"
            >
            <button 
                type="submit" 
                disabled={!input.trim()}
                class="absolute right-1 top-1 bottom-1 w-8 flex items-center justify-center bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 text-white rounded-full transition-colors"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            </button>
        </div>
    </form>
</div>
