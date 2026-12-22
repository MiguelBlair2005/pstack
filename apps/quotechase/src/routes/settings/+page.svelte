<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { Button } from "$lib/components/ui/button/index.js";
  import { Input } from "$lib/components/ui/input/index.js";
  import { Label } from "$lib/components/ui/label/index.js";
  import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card/index.js";

  let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<svelte:head><title>Settings · QuoteChase</title></svelte:head>

<h1 class="text-2xl font-semibold">Settings</h1>

<Card class="mt-6">
  <CardHeader><CardTitle>Plan</CardTitle></CardHeader>
  <CardContent>
    {#if data.plan}
      <p>Status: <strong>{data.plan.status}</strong></p>
      {#if data.plan.currentPeriodEnd}<p class="text-sm text-muted-foreground">Renews or ends {data.plan.currentPeriodEnd}</p>{/if}
    {:else}
      <p class="text-muted-foreground">No subscription yet.</p>
      <a class="mt-3 inline-block underline" href="/checkout">Subscribe for $29 per month</a>
    {/if}
  </CardContent>
</Card>
<p class="mt-1 text-muted-foreground">Chase emails send from your own Resend account using the key below.</p>

<Card class="mt-6">
  <CardHeader><CardTitle>Resend and sender</CardTitle></CardHeader>
  <CardContent>
    {#if form?.error}<p class="mb-2 text-destructive">{form.error}</p>{/if}
    {#if form?.saved}<p class="mb-2 text-emerald-400">Settings saved.</p>{/if}
    <form method="POST" class="grid max-w-md gap-3">
      <div class="grid gap-1.5">
        <Label for="resend_api_key">Resend API key</Label>
        <Input
          id="resend_api_key"
          name="resend_api_key"
          type="password"
          autocomplete="off"
          placeholder={data.hasResendKey ? `Saved, ends in ${data.resendKeyLast4}. Leave blank to keep.` : "re_..."}
        />
      </div>
      <label class="flex items-center gap-2 text-sm" for="clear_key">
        <input id="clear_key" name="clear_key" type="checkbox" value="1" />
        Clear saved Resend key
      </label>
      <div class="grid gap-1.5">
        <Label for="from_name">From name</Label>
        <Input id="from_name" name="from_name" value={data.fromName} placeholder="Mike's Plumbing" />
      </div>
      <div class="grid gap-1.5">
        <Label for="from_email">From email</Label>
        <Input id="from_email" name="from_email" type="email" value={data.fromEmail} placeholder="quotes@yourdomain.com" />
      </div>
      <div><Button type="submit">Save settings</Button></div>
    </form>
  </CardContent>
</Card>
