<script lang="ts">
  import type { ActionData } from "./$types";
  let { form }: { form: ActionData } = $props();
</script>

<h1>Create the owner account</h1>
<p>First run setup. This creates the single owner for this QuoteChase install.</p>
{#if form?.error}<p class="error">{form.error}</p>{/if}
<form method="POST">
  <label for="name">Owner name</label>
  <input id="name" name="name" required autocomplete="name" />
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required autocomplete="email" />
  <label for="password">Password</label>
  <input id="password" name="password" type="password" required minlength="8" autocomplete="new-password" />
  <br />
  <button type="submit">Create owner and sign in</button>
</form>
