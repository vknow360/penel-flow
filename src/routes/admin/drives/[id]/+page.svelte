<script>
    import { enhance } from '$app/forms';
    import { base } from '$app/paths';
    import Modal from '$lib/components/Modal.svelte';
    import Badge from '$lib/components/Badge.svelte';
    import Button from '$lib/components/Button.svelte';

    let { data, form } = $props();

    let showCreateModal = $state(false);
    let isSubmitting = $state(false);
</script>

<svelte:head>
    <title>{data.drive.name} - Admin</title>
</svelte:head>

<div class="mb-8">
    <div class="sm:flex sm:items-center sm:justify-between">
        <div>
            <div class="flex items-center gap-3">
                <a href="{base}/admin/drives" class="text-sm text-indigo-600 hover:text-indigo-900">&larr; Back to Drives</a>
            </div>
            <h1 class="mt-2 text-2xl font-bold text-gray-900 flex items-center gap-3">
                {data.drive.name}
                <Badge variant={data.drive.status} />
            </h1>
            {#if data.drive.description}
                <p class="mt-1 text-sm text-gray-700">{data.drive.description}</p>
            {/if}
        </div>
        
        <div class="mt-4 sm:mt-0 flex gap-3">
            <form method="POST" action="?/updateStatus" use:enhance>
                {#if data.drive.status === 'DRAFT'}
                    <input type="hidden" name="status" value="ACTIVE" />
                    <Button type="submit" variant="primary">Activate Drive</Button>
                {:else if data.drive.status === 'ACTIVE'}
                    <input type="hidden" name="status" value="COMPLETED" />
                    <Button type="submit" variant="primary">Complete Drive</Button>
                {/if}
            </form>

            <form method="POST" action="?/deleteDrive" use:enhance={({ cancel }) => {
                if (!confirm('Are you sure you want to delete this drive?')) {
                    cancel();
                }
            }}>
                <Button type="submit" variant="danger">Delete Drive</Button>
            </form>
        </div>
    </div>
</div>

<div class="mb-8 bg-white shadow sm:rounded-lg">
    <div class="px-4 py-5 sm:p-6">
        <h3 class="text-lg leading-6 font-medium text-gray-900">Evaluation Criteria</h3>
        <div class="mt-2 flex flex-wrap gap-2">
            {#each data.drive.evaluationCriteria as criteria (criteria)}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                    {criteria}
                </span>
            {/each}
        </div>
    </div>
</div>

<div class="mb-8">
    <div class="sm:flex sm:items-center sm:justify-between mb-4">
        <h2 class="text-xl font-bold text-gray-900">Panels</h2>
        <Button variant="secondary" onclick={() => showCreateModal = true}>Add Panel</Button>
    </div>

    <div class="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
        {#if data.drive.panels.length === 0}
            <div class="text-center py-12">
                <p class="text-sm text-gray-500">No panels have been created for this drive yet.</p>
            </div>
        {:else}
            <ul class="divide-y divide-gray-200">
                {#each data.drive.panels as panel (panel.id)}
                    <li>
                        <a href="{base}/admin/drives/{data.drive.id}/panels/{panel.id}" class="block hover:bg-gray-50">
                            <div class="px-4 py-4 sm:px-6">
                                <div class="flex items-center justify-between">
                                    <p class="text-sm font-medium text-indigo-600 truncate">{panel.name}</p>
                                    <Badge variant={panel.status} />
                                </div>
                                <div class="mt-2 sm:flex sm:justify-between text-sm text-gray-500">
                                    <p>{panel._count.interviewers} Interviewers</p>
                                    <p>{panel._count.candidates} Candidates</p>
                                </div>
                            </div>
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
</div>

<Modal show={showCreateModal} title="Create New Panel" onClose={() => showCreateModal = false}>
    <form method="POST" action="?/createPanel" use:enhance={() => {
        isSubmitting = true;
        return async ({ update, result }) => {
            await update();
            isSubmitting = false;
            if (result.type === 'success') showCreateModal = false;
        };
    }}>
        {#if form?.error}
            <div class="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{form.error}</div>
        {/if}
        <div class="space-y-4">
            <div>
                <label for="name" class="block text-sm font-medium text-gray-700">Panel Name</label>
                <input type="text" name="name" id="name" required placeholder="e.g. Panel A" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
            </div>
            <div class="pt-4 flex justify-end gap-3">
                <Button variant="secondary" onclick={() => showCreateModal = false}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={isSubmitting}>Create Panel</Button>
            </div>
        </div>
    </form>
</Modal>
