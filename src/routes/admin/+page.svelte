<script>
    import { base } from '$app/paths';
    let { data } = $props();
</script>

<svelte:head>
    <title>Admin Dashboard - Convgo</title>
</svelte:head>

<div>
    <div class="sm:flex sm:items-center sm:justify-between mb-8">
        <div>
            <h1 class="text-2xl font-bold text-gray-900">Dashboard Overview</h1>
            <p class="mt-2 text-sm text-gray-700">A quick summary of the platform's current state.</p>
        </div>
        <div class="mt-4 sm:mt-0 flex gap-4">
            <a href="{base}/admin/users" class="inline-flex items-center justify-center border font-medium rounded-md shadow-sm px-4 py-2 text-sm border-gray-300 text-gray-700 bg-white hover:bg-gray-50">
                Manage Users
            </a>
            <a href="{base}/admin/drives" class="inline-flex items-center justify-center border font-medium rounded-md shadow-sm px-4 py-2 text-sm border-transparent text-white bg-indigo-600 hover:bg-indigo-700">
                Manage Drives
            </a>
        </div>
    </div>

    <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <!-- Card 1 -->
        <div class="bg-white overflow-hidden shadow rounded-lg border border-gray-200">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-sm font-medium text-gray-500 truncate">Total Drives</dt>
                <dd class="mt-1 text-3xl font-semibold text-gray-900">{data.stats.totalDrives}</dd>
                <dd class="mt-2 text-sm text-gray-500">{data.stats.activeDrives} active</dd>
            </div>
        </div>

        <!-- Card 2 -->
        <div class="bg-white overflow-hidden shadow rounded-lg border border-gray-200">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-sm font-medium text-gray-500 truncate">Active Panels</dt>
                <dd class="mt-1 text-3xl font-semibold text-gray-900">{data.stats.activePanels}</dd>
                <dd class="mt-2 text-sm text-gray-500">Currently in progress</dd>
            </div>
        </div>

        <!-- Card 3 -->
        <div class="bg-white overflow-hidden shadow rounded-lg border border-gray-200">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-sm font-medium text-gray-500 truncate">Total Users</dt>
                <dd class="mt-1 text-3xl font-semibold text-gray-900">{data.stats.totalUsers}</dd>
                <dd class="mt-2 text-sm text-gray-500">Across all roles</dd>
            </div>
        </div>

        <!-- Card 4 -->
        <div class="bg-white overflow-hidden shadow rounded-lg border border-gray-200">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-sm font-medium text-gray-500 truncate">User Breakdown</dt>
                <dd class="mt-1 flex flex-col gap-1 text-sm">
                    <div class="flex justify-between">
                        <span class="text-gray-500">Admins:</span>
                        <span class="font-medium text-gray-900">{data.stats.adminUsers}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-gray-500">Interviewers:</span>
                        <span class="font-medium text-gray-900">{data.stats.interviewerUsers}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-gray-500">Candidates:</span>
                        <span class="font-medium text-gray-900">{data.stats.candidateUsers}</span>
                    </div>
                </dd>
            </div>
        </div>
    </div>
</div>
