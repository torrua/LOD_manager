<script lang="ts">
  export interface SelectOption {
    value: string;
    label: string;
  }

  const {
    id = undefined,
    value = '',
    options = [],
    dirty = false,
    ariaLabel = '',
    onChange = undefined,
  }: {
    id?: string | undefined;
    value: string;
    options: SelectOption[];
    dirty?: boolean | undefined;
    ariaLabel?: string | undefined;
    onChange?: ((val: string) => void) | undefined;
  } = $props();

  let open = $state(false);
  let activeIdx = $state(-1);
  let triggerEl = $state<HTMLButtonElement | undefined>(undefined);
  let menuEl = $state<HTMLDivElement | undefined>(undefined);
  let menuStyle = $state('');

  const selectedLabel = $derived(
    options.find((o) => o.value === value)?.label ?? options[0]?.label ?? ''
  );

  function updatePos() {
    if (!triggerEl) return;
    const r = triggerEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom - 12;
    const spaceAbove = r.top - 12;
    if (spaceBelow < 160 && spaceAbove > spaceBelow) {
      const maxH = Math.min(280, Math.max(100, spaceAbove));
      menuStyle = `bottom: ${window.innerHeight - r.top + 4}px; left: ${r.left}px; width: ${r.width}px; max-height: ${maxH}px;`;
    } else {
      const maxH = Math.min(280, Math.max(100, spaceBelow));
      menuStyle = `top: ${r.bottom + 4}px; left: ${r.left}px; width: ${r.width}px; max-height: ${maxH}px;`;
    }
  }

  function toggle() {
    if (!open) {
      updatePos();
      activeIdx = Math.max(
        0,
        options.findIndex((o) => o.value === value)
      );
    }
    open = !open;
  }

  function pick(val: string) {
    open = false;
    onChange?.(val);
    triggerEl?.focus();
  }

  function scrollActiveIntoView() {
    const el = menuEl?.querySelectorAll<HTMLButtonElement>('.csel-opt')[activeIdx];
    el?.scrollIntoView({ block: 'nearest' });
  }

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      open = false;
      triggerEl?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % options.length;
      scrollActiveIntoView();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + options.length) % options.length;
      scrollActiveIntoView();
    } else if (e.key === 'Home') {
      e.preventDefault();
      activeIdx = 0;
      scrollActiveIntoView();
    } else if (e.key === 'End') {
      e.preventDefault();
      activeIdx = options.length - 1;
      scrollActiveIntoView();
    } else if (e.key === 'Enter' || e.key === ' ') {
      const opt = options[activeIdx];
      if (opt) {
        e.preventDefault();
        pick(opt.value);
      }
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="csel-wrap">
  <button
    type="button"
    {id}
    class="csel-btn"
    class:open
    class:dirty
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={ariaLabel || undefined}
    bind:this={triggerEl}
    onclick={toggle}
  >
    <span class="csel-text">{selectedLabel}</span>
  </button>

  {#if open}
    <button type="button" class="csel-backdrop" aria-label="Close" onclick={() => (open = false)}
    ></button>
    <div
      bind:this={menuEl}
      class="csel-menu"
      role="listbox"
      aria-label={ariaLabel || undefined}
      style={menuStyle}
    >
      {#each options as opt, i}
        <button
          type="button"
          class="csel-opt"
          class:on={opt.value === value}
          class:active={i === activeIdx}
          role="option"
          aria-selected={opt.value === value}
          onmouseenter={() => (activeIdx = i)}
          onclick={() => pick(opt.value)}
        >
          {opt.label}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .csel-wrap {
    position: relative;
    width: 100%;
  }
  .csel-btn {
    position: relative;
    width: 100%;
    height: 2.1rem;
    padding: 0 1.6rem 0 0.55rem;
    display: flex;
    align-items: center;
    text-align: left;
    font-family: inherit;
    font-size: var(--fs-sm);
    color: var(--text);
    background: var(--inp-bg);
    border: 1px solid var(--inp-border);
    border-radius: var(--r-lg);
    cursor: pointer;
    transition: border-color var(--tr-fast);
  }
  .csel-btn::after {
    content: '';
    position: absolute;
    right: 10px;
    top: 50%;
    width: 5px;
    height: 5px;
    border-right: 1.5px solid var(--text2);
    border-bottom: 1.5px solid var(--text2);
    transform: translateY(-65%) rotate(45deg);
    transition:
      transform var(--tr-fast),
      border-color var(--tr-fast);
    pointer-events: none;
  }
  .csel-btn.open::after {
    border-color: var(--gold);
    transform: translateY(-30%) rotate(-135deg);
  }
  .csel-btn:hover,
  .csel-btn.open {
    border-color: var(--gold-d);
  }
  .csel-btn:focus-visible {
    outline: none;
    border-color: var(--gold-d);
    box-shadow: var(--focus-ring);
  }
  .csel-btn.dirty {
    border-color: var(--gold-d);
  }
  .csel-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .csel-backdrop {
    position: fixed;
    inset: 0;
    background: transparent;
    border: none;
    z-index: calc(var(--z-modal) + 5);
    cursor: default;
  }
  .csel-menu {
    position: fixed;
    overflow-y: auto;
    background: var(--surf);
    border: 1px solid var(--border2);
    border-radius: var(--r-md);
    box-shadow: 0 8px 24px var(--shd-lg);
    padding: 0.25rem;
    z-index: calc(var(--z-modal) + 6);
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .csel-opt {
    display: block;
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    border-radius: var(--r-sm);
    padding: 0.36rem 0.5rem;
    color: var(--text);
    font-family: inherit;
    font-size: var(--fs-sm);
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 0;
  }
  .csel-opt:hover,
  .csel-opt.active {
    background: var(--sb-hover);
  }
  .csel-opt.on {
    background: var(--gold-g);
    color: var(--gold);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    .csel-opt {
      padding: 0.48rem 0.55rem;
      font-size: var(--fs-md);
    }
  }
</style>
