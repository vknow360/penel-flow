<script>
    import { enhance } from '$app/forms';
    import Modal from '$lib/components/Modal.svelte';
    import Badge from '$lib/components/Badge.svelte';
    import Button from '$lib/components/Button.svelte';

    let { data, form } = $props();

    let showCreateModal = $state(false);
    let showBulkModal = $state(false);
    let isSubmitting = $state(false);
</script>

<svelte:head>
    <title>Users - Admin</title>
</svelte:head>

<div class="sm:flex sm:items-center sm:justify-between mb-8">
    <div>
        <h1 class="text-2xl font-bold text-gray-900">Users</h1>
        <p class="mt-2 text-sm text-gray-700">Manage all users across the platform.</p>
    </div>
    <div class="mt-4 sm:mt-0 flex gap-4">
        <Button variant="secondary" onclick={() => showBulkModal = true}>
            Bulk Import CSV
        </Button>
        <Button variant="primary" onclick={() => showCreateModal = true}>
            Add User
        </Button>
    </div>
</div>

{#if form?.bulkSuccess}
    <div class="mb-4 bg-green-50 p-4 rounded-md">
        <p class="text-sm text-green-700">
            Import complete: {form.summary.created} created, {form.summary.skipped} skipped.
            {#if form.summary.errors.length > 0}
                <br />Errors: {form.summary.errors.join(', ')}
            {/if}
        </p>
    </div>
{/if}

<div class="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
    <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
            <tr>
                <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                <th scope="col" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created At</th>
            </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
            {#each data.users as user (user.id)}
                <tr>
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.name}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{user.email}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <Badge variant={user.role} text={user.role} />
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
</div>

<!-- Create Modal -->
<Modal show={showCreateModal} title="Create New User" onClose={() => showCreateModal = false}>
    <form method="POST" action="?/create" use:enhance={() => {
        isSubmitting = true;
        return async ({ update, result }) => {
            await update();
            isSubmitting = false;
            if (result.type === 'success') {
                showCreateModal = false;
            }
        };
    }}>
        {#if form?.error}
            <div class="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{form.error}</div>
        {/if}
        <div class="space-y-4">
            <div>
                <label for="name" class="block text-sm font-medium text-gray-700">Name</label>
                <input type="text" name="name" id="name" value={form?.values?.name || ''} required class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                {#if form?.errors?.name}<p class="mt-1 text-sm text-red-600">{form.errors.name[0]}</p>{/if}
            </div>
            <div>
                <label for="email" class="block text-sm font-medium text-gray-700">Email</label>
                <input type="email" name="email" id="email" value={form?.values?.email || ''} required class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                {#if form?.errors?.email}<p class="mt-1 text-sm text-red-600">{form.errors.email[0]}</p>{/if}
            </div>
            <div>
                <label for="role" class="block text-sm font-medium text-gray-700">Role</label>
                <select name="role" id="role" required class="mt-1 block w-full bg-white border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm">
                    <option value="INTERVIEWER">Interviewer</option>
                    <option value="CANDIDATE">Candidate</option>
                    <option value="ADMIN">Admin</option>
                </select>
                {#if form?.errors?.role}<p class="mt-1 text-sm text-red-600">{form.errors.role[0]}</p>{/if}
            </div>
            <div class="pt-4 flex justify-end gap-3">
                <Button variant="secondary" onclick={() => showCreateModal = false}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={isSubmitting}>Create User</Button>
            </div>
        </div>
    </form>
</Modal>

<!-- Bulk Import Modal -->
<Modal show={showBulkModal} title="Bulk Import Users" onClose={() => showBulkModal = false}>
    <form method="POST" action="?/bulkImport" use:enhance={() => {
        isSubmitting = true;
        return async ({ update }) => {
            await update();
            isSubmitting = false;
            showBulkModal = false;
        };
    }}>
        {#if form?.bulkError}
            <div class="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{form.bulkError}</div>
        {/if}
        <div class="space-y-4">
            <div>
                <label for="csvContent" class="block text-sm font-medium text-gray-700">CSV Data</label>
                <p class="text-xs text-gray-500 mb-2">Format: name, email, role (INTERVIEWER or CANDIDATE)</p>
                <textarea name="csvContent" id="csvContent" rows="6" required class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"></textarea>
            </div>
            <div class="pt-4 flex justify-end gap-3">
                <Button variant="secondary" onclick={() => showBulkModal = false}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={isSubmitting}>Import</Button>
            </div>
        </div>
    </form>
</Modal>
