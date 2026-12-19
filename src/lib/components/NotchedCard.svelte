<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    class?: string;
    accentLeft?: boolean;
    children: Snippet;
  }

  const { label, class: className = '', accentLeft = false, children }: Props = $props();

  let w = $state(0);
  let h = $state(0);
  let lw = $state(0);

  const LBL_LEFT = 0;
  const CARD_R = 4;
  const OUTER_R = 3;
  const INNER_R = 3;
  const DEPTH = 6;

  const pathD = $derived.by(() => {
    if (w < 16 || h < 16 || lw <= 0) return '';
    const x0 = 0.5;
    const y0 = 0.5;
    const x1 = w - 0.5;
    const y1 = h - 0.5;
    const r = Math.min(CARD_R, (x1 - x0) / 2, (y1 - y0 - DEPTH) / 2);

    const nx2 = Math.min(x1 - r - OUTER_R, LBL_LEFT + lw);
    if (nx2 <= x0 + r + INNER_R) {
      return (
        `M ${x0 + r} ${y0} L ${x1 - r} ${y0} ` +
        `A ${r} ${r} 0 0 1 ${x1} ${y0 + r} L ${x1} ${y1 - r} ` +
        `A ${r} ${r} 0 0 1 ${x1 - r} ${y1} L ${x0 + r} ${y1} ` +
        `A ${r} ${r} 0 0 1 ${x0} ${y1 - r} L ${x0} ${y0 + r} ` +
        `A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`
      );
    }

    return (
      `M ${x0 + r} ${y0 + DEPTH} ` +
      `L ${nx2 - INNER_R} ${y0 + DEPTH} ` +
      `A ${INNER_R} ${INNER_R} 0 0 0 ${nx2} ${y0 + DEPTH - INNER_R} ` +
      `L ${nx2} ${y0 + OUTER_R} ` +
      `A ${OUTER_R} ${OUTER_R} 0 0 1 ${nx2 + OUTER_R} ${y0} ` +
      `L ${x1 - r} ${y0} ` +
      `A ${r} ${r} 0 0 1 ${x1} ${y0 + r} ` +
      `L ${x1} ${y1 - r} ` +
      `A ${r} ${r} 0 0 1 ${x1 - r} ${y1} ` +
      `L ${x0 + r} ${y1} ` +
      `A ${r} ${r} 0 0 1 ${x0} ${y1 - r} ` +
      `L ${x0} ${y0 + DEPTH + r} ` +
      `A ${r} ${r} 0 0 1 ${x0 + r} ${y0 + DEPTH} Z`
    );
  });

  const accentD = $derived.by(() => {
    if (!accentLeft || w < 16 || h < 16) return '';
    const x = 1;
    const y0 = 0.5 + DEPTH;
    const y1 = h - 0.5;
    const r = Math.min(CARD_R, (y1 - y0) / 2);
    return `M ${x + r - 0.5} ${y0 + 0.35} A ${r} ${r} 0 0 0 ${x} ${y0 + r} L ${x} ${y1 - r} A ${r} ${r} 0 0 0 ${x + r - 0.5} ${y1 - 0.35}`;
  });
</script>

<div class="nc {className}" bind:clientWidth={w} bind:clientHeight={h}>
  {#if pathD}
    <svg class="nc-svg" width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
      <path d={pathD} class="nc-path" />
      {#if accentD}
        <path d={accentD} class="nc-accent" />
      {/if}
    </svg>
  {/if}
  <span class="mc-lbl nc-lbl" bind:clientWidth={lw}>{label}</span>
  <div class="nc-body">
    {@render children()}
  </div>
</div>

<style>
  .nc {
    position: relative;
  }
  .nc-svg {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
  }
  .nc-path {
    fill: var(--surf2);
    stroke: var(--border);
    stroke-width: 1;
  }
  .nc-accent {
    fill: none;
    stroke: var(--border3);
    stroke-width: 2;
    stroke-linecap: round;
  }
  .nc-lbl {
    position: absolute;
    top: 0;
    left: 0;
    transform: translateY(-50%);
    height: 14px;
    line-height: 14px;
    padding: 0 5px 0 3px;
    z-index: 1;
    white-space: nowrap;
  }
  .nc-body {
    position: relative;
    z-index: 1;
  }
</style>
