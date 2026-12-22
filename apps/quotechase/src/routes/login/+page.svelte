<script lang="ts">
  import { Button } from "$lib/components/ui/button/index.js";
</script>

<svelte:head><title>Sign in · QuoteChase</title></svelte:head>

<h1 class="text-2xl font-semibold">Sign in</h1>
<p class="mt-2 text-muted-foreground">
  New here? Signing in creates your account the first time.
</p>
<form method="POST" class="mt-4">
  <Button type="submit">Sign in</Button>
</form>
