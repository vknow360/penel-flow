<script>
    let { type = 'button', variant = 'primary', size = 'md', disabled = false, class: extraClass = '', onclick, children, ...restProps } = $props();

    const variants = {
        primary: 'border-transparent text-white bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500',
        secondary: 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50 focus:ring-indigo-500',
        danger: 'border-transparent text-white bg-red-600 hover:bg-red-700 focus:ring-red-500',
        ghost: 'border-transparent text-indigo-600 bg-transparent hover:bg-indigo-50 hover:text-indigo-900'
    };

    const sizes = {
        sm: 'px-3 py-1.5 text-xs',
        md: 'px-4 py-2 text-sm',
        lg: 'px-4 py-2 text-base'
    };
</script>

<button
    type={type}
    disabled={disabled}
    onclick={onclick}
    class="inline-flex items-center justify-center border font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed {variants[variant]} {sizes[size]} {extraClass}"
    {...restProps}
>
    {#if children}
        {@render children()}
    {/if}
</button>
