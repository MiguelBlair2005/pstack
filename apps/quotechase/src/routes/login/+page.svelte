<script lang="ts">
  import type { ActionData } from "./$types";
  let { form }: { form: ActionData } = $props();
</script>

<h1>Login</h1>
{#if form?.error}<p class="error">{form.error}</p>{/if}
<form method="POST">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required autocomplete="email" />
  <label for="password">Password</label>
  <input id="password" name="password" type="password" required autocomplete="current-password" />
  <br />
  <button type="submit">Login</button>
</form>
