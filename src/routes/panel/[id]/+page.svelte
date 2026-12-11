<script>
    import { onMount } from 'svelte';
    import { browser } from '$app/environment';
    import { MediasoupRoom } from '$lib/client/mediasoup.svelte.js';
    import PreJoinScreen from '$lib/components/video/PreJoinScreen.svelte';
    import VideoGrid from '$lib/components/video/VideoGrid.svelte';
    import MediaControls from '$lib/components/video/MediaControls.svelte';
    import WaitingRoom from '$lib/components/room/WaitingRoom.svelte';
    import QueueSidebar from '$lib/components/room/QueueSidebar.svelte';
    import ChatPanel from '$lib/components/chat/ChatPanel.svelte';

    let { data } = $props();
    
    let mounted = $state(false);
    let room = $state();
    let hasJoined = $state(false);
    let joining = $state(false);
    let errorMsg = $state(null);
    let isWaitingRoom = $state(data.user.role === 'CANDIDATE');

    let showQueue = $state(false);
    let showChat = $state(false);
    let joinedAt = $state(null);

    onMount(() => {
        mounted = true;
    });

    async function handleJoin(options) {
        joining = true;
        errorMsg = null;
        try {
            room = new MediasoupRoom(data.panel.id, data.user);
            await room.joinRoom(options);
            
            // Set initial state from prejoin
            if (!options.initialAudio) room.toggleAudio();
            if (!options.initialVideo) room.toggleVideo();

            joinedAt = new Date().toISOString();
            hasJoined = true;
        } catch (err) {
            console.error('Failed to join:', err);
            errorMsg = err.message || 'Failed to connect to the panel room. Please try again.';
        } finally {
            joining = false;
        }
    }

    function handleLeave() {
        if (room) {
            room.leaveRoom();
        }
        hasJoined = false;
        room = null;
        // Redirect to dashboard
        window.location.href = '/dashboard';
    }

    function handleWaitingRoomJoin() {
        isWaitingRoom = false; // Transition to PreJoinScreen
    }
</script>

<svelte:head>
    <title>{data.panel.name} | Panel Room</title>
</svelte:head>

<div class="h-screen w-screen bg-gray-950 flex flex-col overflow-hidden">
    {#if mounted}
        {#if isWaitingRoom}
            <WaitingRoom 
                panelId={data.panel.id} 
                userId={data.user.userId} 
                onJoin={handleWaitingRoomJoin} 
            />
        {:else if !hasJoined}
            <PreJoinScreen onJoin={handleJoin} />
            {#if joining}
                <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div class="text-white text-xl animate-pulse">Connecting to room...</div>
                </div>
            {/if}
            {#if errorMsg}
                <div class="fixed top-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg z-50">
                    {errorMsg}
                </div>
            {/if}
        {:else if room}
            <!-- Main Room Area -->
            <div class="flex-1 overflow-hidden relative flex">
                <div class="flex-1 relative">
                    <VideoGrid {room} />

                    <!-- Floating Sidebar Toggles for Interviewer/Admin -->
                    {#if data.user.role !== 'CANDIDATE'}
                        <div class="absolute top-4 right-4 flex gap-2 z-10">
                            <button 
                                onclick={() => { showChat = false; showQueue = !showQueue; }}
                                class="bg-gray-900/80 hover:bg-gray-800 backdrop-blur-sm border border-gray-700 text-white p-2 rounded-lg shadow-lg transition-colors {showQueue ? 'ring-2 ring-indigo-500' : ''}"
                                title="Toggle Queue"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="19" y1="8" x2="19" y2="14"></line><line x1="22" y1="11" x2="16" y2="11"></line></svg>
                            </button>
                            <button 
                                onclick={() => { showQueue = false; showChat = !showChat; }}
                                class="bg-gray-900/80 hover:bg-gray-800 backdrop-blur-sm border border-gray-700 text-white p-2 rounded-lg shadow-lg transition-colors {showChat ? 'ring-2 ring-indigo-500' : ''}"
                                title="Toggle Chat"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                            </button>
                        </div>
                    {/if}
                    
                    <!-- Candidate can still access Chat -->
                    {#if data.user.role === 'CANDIDATE'}
                        <div class="absolute top-4 right-4 flex gap-2 z-10">
                            <button 
                                onclick={() => { showChat = !showChat; }}
                                class="bg-gray-900/80 hover:bg-gray-800 backdrop-blur-sm border border-gray-700 text-white p-2 rounded-lg shadow-lg transition-colors {showChat ? 'ring-2 ring-indigo-500' : ''}"
                                title="Toggle Chat"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                            </button>
                        </div>
                    {/if}
                </div>

                <!-- Sidebars -->
                {#if showQueue && data.user.role !== 'CANDIDATE'}
                    <QueueSidebar panelId={data.panel.id} {room} onClose={() => showQueue = false} />
                {/if}
                {#if showChat}
                    <ChatPanel panelId={data.panel.id} {room} {joinedAt} onClose={() => showChat = false} />
                {/if}
            </div>
            
            <div class="h-auto">
                <MediaControls {room} onLeave={handleLeave} />
            </div>
        {/if}
    {/if}
</div>
