<script lang="ts">
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<h1>Settings</h1>
<p>Chase emails send from your own Resend account using the key below.</p>
{#if form?.error}<p class="error">{form.error}</p>{/if}
{#if form?.saved}<p class="ok">Settings saved.</p>{/if}
<form method="POST">
  <label for="resend_api_key">Resend API key</label>
  <input
    id="resend_api_key"
    name="resend_api_key"
    type="password"
    autocomplete="off"
    placeholder={data.hasResendKey ? `Saved, ends in ${data.resendKeyLast4}. Leave blank to keep.` : "re_..."}
  />
  <label for="clear_key">
    <input id="clear_key" name="clear_key" type="checkbox" value="1" style="width:auto" />
    Clear saved Resend key
  </label>
  <label for="from_name">From name</label>
  <input id="from_name" name="from_name" value={data.fromName} placeholder="Mike's Plumbing" />
  <label for="from_email">From email</label>
  <input id="from_email" name="from_email" type="email" value={data.fromEmail} placeholder="quotes@yourdomain.com" />
  <br />
  <button type="submit">Save settings</button>
</form>
