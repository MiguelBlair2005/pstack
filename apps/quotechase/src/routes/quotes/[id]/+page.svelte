<script lang="ts">
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const link = $derived(form?.acceptLink ?? data.acceptLink);
</script>

<h1>{data.quote.job}</h1>
<p>Customer: {data.quote.name} &lt;{data.quote.email}&gt;</p>
<p>Amount: {data.amountFormatted}</p>
<p>Quoted on: {data.quote.quoted_on}</p>
<p>Status: <strong>{data.quote.status}</strong></p>

<h2>Accept link</h2>
<p><a href={link}>{link}</a></p>
<form method="POST" action="?/regen">
  <button class="secondary" type="submit">Regenerate accept link</button>
</form>

<h2>Actions</h2>
<form method="POST" action="?/won" style="display:inline">
  <button type="submit">Mark won</button>
</form>
<form method="POST" action="?/lost" style="display:inline">
  <button class="secondary" type="submit">Mark lost</button>
</form>

<h2>Send log</h2>
{#if data.sends.length === 0}
  <p>No chase emails sent yet.</p>
{:else}
  <table>
    <thead>
      <tr><th>Step</th><th>Resend ID</th><th>Sent at</th></tr>
    </thead>
    <tbody>
      {#each data.sends as send}
        <tr>
          <td>Day {send.step}</td>
          <td>{send.resend_id}</td>
          <td>{send.sent_at}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<p><a href="/">Back to dashboard</a></p>
