<script lang="ts">
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<h1>Dashboard</h1>
<p style="font-size: 28px; margin: 8px 0">
  <strong>{data.totalFormatted}</strong> in open quotes
</p>
<p>Total dollars in open quotes: {data.totalFormatted} ({data.totalCents} cents)</p>

<h2>Add a quote</h2>
{#if form?.createError}<p class="error">{form.createError}</p>{/if}
<form method="POST" action="?/create">
  <label for="name">Customer name</label>
  <input id="name" name="name" required />
  <label for="email">Customer email</label>
  <input id="email" name="email" type="email" required />
  <label for="amount">Amount (dollars)</label>
  <input id="amount" name="amount" required placeholder="1200.00" />
  <label for="job">Job description</label>
  <input id="job" name="job" required />
  <label for="quoted_on">Quote date</label>
  <input id="quoted_on" name="quoted_on" type="date" value={data.today} required />
  <br />
  <button type="submit">Add quote</button>
</form>

<h2>Import quotes CSV</h2>
<p>Header row required. Columns: name, email, amount, job or job_description, date or quoted_on.</p>
{#if form?.importErrors && form.importErrors.length > 0}
  <p class="error">Import errors:</p>
  <ul>
    {#each form.importErrors as error}<li class="error">{error}</li>{/each}
  </ul>
{/if}
{#if form?.imported !== undefined && form.imported !== null}
  <p class="ok">Imported {form.imported} quotes.</p>
{/if}
<form method="POST" action="?/import" enctype="multipart/form-data">
  <label for="csv">CSV file</label>
  <input id="csv" name="csv" type="file" accept=".csv,text/csv" />
  <br />
  <button class="secondary" type="submit">Import CSV</button>
</form>

<h2>Quotes</h2>
<table>
  <thead>
    <tr>
      <th>Customer</th>
      <th>Job</th>
      <th>Amount</th>
      <th>Quoted on</th>
      <th>Status</th>
      <th>Sent steps</th>
    </tr>
  </thead>
  <tbody>
    {#each data.quotes as quote}
      <tr>
        <td><a href="/quotes/{quote.id}">{quote.name}</a><br />{quote.email}</td>
        <td>{quote.job}</td>
        <td>{quote.amountFormatted}</td>
        <td>{quote.quoted_on}</td>
        <td>{quote.status}</td>
        <td>{quote.sentSteps.length > 0 ? quote.sentSteps.join(", ") : "none"}</td>
      </tr>
    {/each}
  </tbody>
</table>
