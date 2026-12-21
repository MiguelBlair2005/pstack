<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { Button } from "$lib/components/ui/button/index.js";
  import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card/index.js";
  import * as Table from "$lib/components/ui/table/index.js";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const link = $derived(form?.acceptLink ?? data.acceptLink);
</script>

<svelte:head><title>{data.quote.job} · QuoteChase</title></svelte:head>

<h1 class="text-2xl font-semibold">{data.quote.job}</h1>
<p class="mt-1">Customer: {data.quote.name} &lt;{data.quote.email}&gt;</p>
<p>Amount: {data.amountFormatted}</p>
<p>Quoted on: {data.quote.quotedOn}</p>
<p>Status: <strong>{data.quote.status}</strong></p>

<Card class="mt-6">
  <CardHeader><CardTitle>Accept link</CardTitle></CardHeader>
  <CardContent>
    <p class="break-all"><a class="underline" href={link}>{link}</a></p>
    <form method="POST" action="?/regen" class="mt-3">
      <Button type="submit" variant="outline">Regenerate accept link</Button>
    </form>
  </CardContent>
</Card>

<Card class="mt-6">
  <CardHeader><CardTitle>Actions</CardTitle></CardHeader>
  <CardContent class="flex gap-3">
    <form method="POST" action="?/won">
      <Button type="submit">Mark won</Button>
    </form>
    <form method="POST" action="?/lost">
      <Button type="submit" variant="secondary">Mark lost</Button>
    </form>
  </CardContent>
</Card>

<Card class="mt-6">
  <CardHeader><CardTitle>Send log</CardTitle></CardHeader>
  <CardContent>
    {#if data.sends.length === 0}
      <p class="text-muted-foreground">No chase emails sent yet.</p>
    {:else}
      <Table.Root>
        <Table.Header>
          <Table.Row><Table.Head>Step</Table.Head><Table.Head>Resend ID</Table.Head><Table.Head>Sent at</Table.Head></Table.Row>
        </Table.Header>
        <Table.Body>
          {#each data.sends as send}
            <Table.Row>
              <Table.Cell>Day {send.step}</Table.Cell>
              <Table.Cell>{send.resend_id}</Table.Cell>
              <Table.Cell>{send.sent_at}</Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    {/if}
  </CardContent>
</Card>

<p class="mt-6"><a class="underline" href="/">Back to dashboard</a></p>
