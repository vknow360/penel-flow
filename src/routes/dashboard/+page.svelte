<script>
    import Badge from '$lib/components/Badge.svelte';
    import Button from '$lib/components/Button.svelte';

    let { data } = $props();
</script>

<svelte:head>
    <title>Dashboard - Convgo</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 flex flex-col">
    <nav class="bg-indigo-600 border-b border-indigo-700 shadow-sm">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex items-center justify-between h-16">
                <div class="flex items-center gap-3">
                    <span class="text-white font-bold text-xl tracking-tight">Convgo</span>
                    <span class="text-indigo-200 text-sm font-medium">Dashboard</span>
                </div>
                <div class="flex items-center gap-4">
                    <div class="text-right">
                        <p class="text-white text-sm font-medium">{data.user?.name || data.user?.email}</p>
                        <p class="text-indigo-200 text-xs uppercase font-semibold">{data.user?.role}</p>
                    </div>
                    <form method="POST" action="?/logout">
                        <button type="submit" class="bg-indigo-700 hover:bg-indigo-800 text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors">
                            Logout
                        </button>
                    </form>
                </div>
            </div>
        </div>
    </nav>

    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        <div class="mb-8">
            <h1 class="text-2xl font-bold text-gray-900">Your Assigned Panels</h1>
            <p class="text-sm text-gray-500 mt-1">Select a panel to join your video interview session.</p>
        </div>

        {#if data.assignedPanels.length === 0}
            <div class="bg-white shadow rounded-lg p-12 text-center border border-gray-200">
                <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto text-2xl mb-4">
                    📋
                </div>
                <h3 class="text-lg font-medium text-gray-900">No active panels assigned</h3>
                <p class="text-sm text-gray-500 mt-1">You currently have no interview panels assigned to your account.</p>
            </div>
        {:else}
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {#each data.assignedPanels as panel (panel.id)}
                    <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div>
                            <div class="flex items-center justify-between mb-3">
                                <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                                    {panel.drive?.name || 'Drive'}
                                </span>
                                <Badge variant={panel.status} />
                            </div>
                            
                            <h3 class="text-lg font-bold text-gray-900 mb-1">{panel.name}</h3>
                            
                            {#if panel.queueOrder}
                                <div class="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-700 flex justify-between items-center">
                                    <span>Queue Position:</span>
                                    <span class="font-bold text-indigo-600 text-base">#{panel.queueOrder}</span>
                                </div>
                            {/if}
                        </div>

                        <div class="mt-6 pt-4 border-t border-gray-100">
                            <a 
                                href="/panel/{panel.id}" 
                                class="w-full inline-flex items-center justify-center px-4 py-2.5 border border-transparent text-sm font-medium rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
                            >
                                🎥 Join Room
                            </a>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
    </main>
</div>
