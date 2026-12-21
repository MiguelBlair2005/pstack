<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { Button } from "$lib/components/ui/button/index.js";
  import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card/index.js";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const state = $derived(form?.state ?? data.state);
</script>

<svelte:head><title>Accept quote · QuoteChase</title></svelte:head>

<div class="mx-auto mt-10 max-w-lg">
  <Card>
    <CardHeader>
      {#if state === "confirm" && data.quote}
        <CardTitle>Accept this quote?</CardTitle>
      {:else if state === "won"}
        <CardTitle>Quote accepted</CardTitle>
      {:else}
        <CardTitle>This quote is closed</CardTitle>
      {/if}
    </CardHeader>
    <CardContent>
      {#if state === "confirm" && data.quote}
        <p>{data.quote.job} for {data.amountFormatted}, sent on {data.quote.quotedOn}.</p>
        <form method="POST" action="?/confirm" class="mt-4">
          <Button type="submit">Accept quote</Button>
        </form>
      {:else if state === "won"}
        <p>Thank you. The owner has been notified and the follow up sequence has stopped.</p>
      {:else}
        <p>This quote is closed and nothing has changed.</p>
      {/if}
    </CardContent>
  </Card>
</div>
