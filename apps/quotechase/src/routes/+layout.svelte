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
  :global(:root) {
    color-scheme: dark;
  }
  :global(body) {
    font-family: system-ui, sans-serif;
    margin: 0;
    color: #e6e6e6;
    background: #121212;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 20px;
    border-bottom: 1px solid #333;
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
    border: 1px solid #555;
    border-radius: 4px;
    background: #1e1e1e;
    color: #e6e6e6;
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
    background: #2a2a2a;
    color: #e6e6e6;
    border-color: #555;
  }
  :global(table) {
    border-collapse: collapse;
    width: 100%;
    margin-top: 16px;
  }
  :global(th),
  :global(td) {
    border-bottom: 1px solid #333;
    padding: 8px;
    text-align: left;
  }
  :global(.error) {
    color: #ff8a80;
  }
  :global(.ok) {
    color: #81c784;
  }
</style>
