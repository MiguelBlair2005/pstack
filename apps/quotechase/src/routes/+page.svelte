<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { Button } from "$lib/components/ui/button/index.js";
  import { Input } from "$lib/components/ui/input/index.js";
  import { Label } from "$lib/components/ui/label/index.js";
  import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card/index.js";
  import * as Table from "$lib/components/ui/table/index.js";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const isLanding = $derived("landing" in data && data.landing === true);
</script>

<svelte:head>
  <title>{isLanding ? "QuoteChase · automated quote follow-ups" : "Dashboard · QuoteChase"}</title>
</svelte:head>

{#if isLanding}
  <section class="mx-auto mt-16 max-w-2xl text-center">
    <h1 class="text-5xl font-bold tracking-tight">QuoteChase</h1>
    <p class="mt-5 text-lg text-muted-foreground">
      Automatic day 2, 7, and 14 quote follow-ups that stop the moment your
      customer accepts.
    </p>
    <p class="mt-6 text-2xl font-semibold">$29 <span class="text-base font-normal text-muted-foreground">per month</span></p>
    <div class="mt-8">
      <Button size="lg" href="/login">Sign in</Button>
    </div>
    <p class="mt-3 text-sm text-muted-foreground">New here? Signing in creates your account.</p>
  </section>
{:else}
<h1 class="text-2xl font-semibold">Dashboard</h1>
<p class="mt-2 text-3xl font-bold">{data.totalFormatted} in open quotes</p>
<p class="text-sm text-muted-foreground">
  Total dollars in open quotes: {data.totalFormatted} ({data.totalCents} cents)
</p>

<Card class="mt-6">
  <CardHeader><CardTitle>Add a quote</CardTitle></CardHeader>
  <CardContent>
    {#if form?.createError}<p class="mb-2 text-destructive">{form.createError}</p>{/if}
    <form method="POST" action="?/create" class="grid max-w-md gap-3">
      <div class="grid gap-1.5">
        <Label for="name">Customer name</Label>
        <Input id="name" name="name" required />
      </div>
      <div class="grid gap-1.5">
        <Label for="email">Customer email</Label>
        <Input id="email" name="email" type="email" required />
      </div>
      <div class="grid gap-1.5">
        <Label for="amount">Amount (dollars)</Label>
        <Input id="amount" name="amount" required placeholder="1200.00" />
      </div>
      <div class="grid gap-1.5">
        <Label for="job">Job description</Label>
        <Input id="job" name="job" required />
      </div>
      <div class="grid gap-1.5">
        <Label for="quoted_on">Quote date</Label>
        <Input id="quoted_on" name="quoted_on" type="date" value={data.today} required />
      </div>
      <div><Button type="submit">Add quote</Button></div>
    </form>
  </CardContent>
</Card>

<Card class="mt-6">
  <CardHeader><CardTitle>Import quotes CSV</CardTitle></CardHeader>
  <CardContent>
    <p class="text-sm text-muted-foreground">
      Header row required. Columns: name, email, amount, job or job_description, date or quoted_on.
    </p>
    <p class="mt-2 text-sm">
      <a class="underline" href="/sample-quotes.csv" download>Download sample CSV</a>
    </p>
    {#if form?.importErrors && form.importErrors.length > 0}
      <p class="mt-2 text-destructive">Import errors:</p>
      <ul class="list-disc pl-5 text-sm text-destructive">
        {#each form.importErrors as error}<li>{error}</li>{/each}
      </ul>
    {/if}
    {#if form?.imported !== undefined && form?.imported !== null}
      <p class="mt-2 text-sm text-emerald-400">Imported {form.imported} quotes.</p>
    {/if}
    <form method="POST" action="?/import" enctype="multipart/form-data" class="mt-3 grid max-w-md gap-3">
      <div class="grid gap-1.5">
        <Label for="csv">CSV file</Label>
        <Input id="csv" name="csv" type="file" accept=".csv,text/csv" />
      </div>
      <div><Button type="submit" variant="secondary">Import CSV</Button></div>
    </form>
  </CardContent>
</Card>

<h2 class="mt-8 text-xl font-semibold">Quotes</h2>
<Table.Root class="mt-3">
  <Table.Header>
    <Table.Row>
      <Table.Head>Customer</Table.Head>
      <Table.Head>Job</Table.Head>
      <Table.Head>Amount</Table.Head>
      <Table.Head>Quoted on</Table.Head>
      <Table.Head>Status</Table.Head>
      <Table.Head>Sent steps</Table.Head>
    </Table.Row>
  </Table.Header>
  <Table.Body>
    {#each data.quotes as quote}
      <Table.Row>
        <Table.Cell>
          <a class="underline" href="/quotes/{quote._id}">{quote.name}</a><br />
          <span class="text-xs text-muted-foreground">{quote.email}</span>
        </Table.Cell>
        <Table.Cell>{quote.job}</Table.Cell>
        <Table.Cell>{quote.amountFormatted}</Table.Cell>
        <Table.Cell>{quote.quotedOn}</Table.Cell>
        <Table.Cell>{quote.status}</Table.Cell>
        <Table.Cell>{quote.sentSteps.length > 0 ? quote.sentSteps.join(", ") : "none"}</Table.Cell>
      </Table.Row>
    {/each}
  </Table.Body>
</Table.Root>

{/if}
