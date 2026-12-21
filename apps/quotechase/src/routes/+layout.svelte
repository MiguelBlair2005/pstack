<script lang="ts">
  import "../app.css";
  import type { Snippet } from "svelte";
  import { Button } from "$lib/components/ui/button/index.js";

  interface Props {
    children?: Snippet;
    data: { owner: { email: string; name: string } | null; hasOwner: boolean };
  }
  let { children, data }: Props = $props();
</script>

<header class="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-3">
  <a href="/" class="font-bold">QuoteChase</a>
  <nav class="flex items-center gap-4 text-sm">
    {#if data.owner}
      <a href="/">Dashboard</a>
      <a href="/settings">Settings</a>
      <span class="text-muted-foreground">{data.owner.email}</span>
      <form method="POST" action="/logout">
        <Button type="submit" variant="outline" size="sm">Logout</Button>
      </form>
    {:else if data.hasOwner}
      <a href="/login">Login</a>
    {:else}
      <a href="/setup">Set up owner</a>
    {/if}
  </nav>
</header>

<main class="mx-auto max-w-4xl p-5">
  {@render children?.()}
</main>
