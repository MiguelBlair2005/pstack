<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    children?: Snippet;
    data: { owner: { email: string; name: string } | null; hasOwner: boolean };
  }
  let { children, data }: Props = $props();
</script>

<header>
  <a href="/"><strong>QuoteChase</strong></a>
  <nav>
    {#if data.owner}
      <a href="/">Dashboard</a>
      <a href="/settings">Settings</a>
      <span>{data.owner.email}</span>
      <form method="POST" action="/logout" style="display:inline">
        <button type="submit">Logout</button>
      </form>
    {:else if data.hasOwner}
      <a href="/login">Login</a>
    {:else}
      <a href="/setup">Set up owner</a>
    {/if}
  </nav>
</header>

<main>
  {@render children?.()}
</main>

<style>
  :global(body) {
    font-family: system-ui, sans-serif;
    margin: 0;
    color: #111;
    background: #fff;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 20px;
    border-bottom: 1px solid #ddd;
    gap: 16px;
    flex-wrap: wrap;
  }
  nav {
    display: flex;
    gap: 14px;
    align-items: center;
  }
  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 20px;
  }
  :global(label) {
    display: block;
    margin: 10px 0 4px;
    font-weight: 600;
  }
  :global(input),
  :global(textarea) {
    width: 100%;
    max-width: 480px;
    padding: 8px;
    border: 1px solid #bbb;
    border-radius: 4px;
    box-sizing: border-box;
  }
  :global(button) {
    padding: 8px 16px;
    border: 1px solid #111;
    background: #111;
    color: #fff;
    border-radius: 4px;
    cursor: pointer;
    margin-top: 12px;
  }
  :global(button.secondary) {
    background: #fff;
    color: #111;
  }
  :global(table) {
    border-collapse: collapse;
    width: 100%;
    margin-top: 16px;
  }
  :global(th),
  :global(td) {
    border-bottom: 1px solid #e5e5e5;
    padding: 8px;
    text-align: left;
  }
  :global(.error) {
    color: #b00020;
  }
  :global(.ok) {
    color: #067d3b;
  }
</style>
