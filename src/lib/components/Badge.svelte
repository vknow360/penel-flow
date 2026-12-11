<script>
    let { variant = 'default', text } = $props();

    const variants = {
        draft: 'bg-gray-100 text-gray-800',
        active: 'bg-green-100 text-green-800',
        completed: 'bg-blue-100 text-blue-800',
        pending: 'bg-yellow-100 text-yellow-800',
        waiting: 'bg-yellow-100 text-yellow-800',
        in_room: 'bg-indigo-100 text-indigo-800',
        skipped: 'bg-gray-100 text-gray-800',
        admin: 'bg-purple-100 text-purple-800',
        interviewer: 'bg-indigo-100 text-indigo-800',
        candidate: 'bg-blue-100 text-blue-800',
        default: 'bg-gray-100 text-gray-800'
    };

    let colorClass = $derived(variants[variant.toLowerCase()] || variants.default);
</script>

<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize {colorClass}">
    {text || variant}
</span>
