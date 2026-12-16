<script lang="ts">
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const state = $derived(form?.state ?? data.state);
</script>

{#if state === "confirm" && data.quote}
  <h1>Accept this quote?</h1>
  <p>{data.quote.job} for {data.amountFormatted}, sent on {data.quote.quoted_on}.</p>
  <form method="POST" action="?/confirm">
    <button type="submit">Accept quote</button>
  </form>
{:else if state === "won"}
  <h1>Quote accepted</h1>
  <p>Thank you. The owner has been notified and the follow up sequence has stopped.</p>
{:else}
  <h1>This quote is closed</h1>
  <p>This quote is closed and nothing has changed.</p>
{/if}
