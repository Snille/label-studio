<script>
  import { onMount } from 'svelte';
  import { api, hasKey, setKey, clearKey, checkKey } from './lib/api.js';
  import { Editor } from './lib/editor.svelte.js';
  import { fonts } from './lib/fonts.svelte.js';
  import Library from './components/Library.svelte';
  import EditorView from './components/EditorView.svelte';
  import Batch from './components/Batch.svelte';
  import PrintPdf from './components/PrintPdf.svelte';
  import Icon from './components/Icon.svelte';

  const version = __APP_VERSION__;
  const editor = new Editor();
  let formats = $state(null);
  let printer = $state('');
  let view = $state('library');
  let starting = $state(true);
  let keyInput = $state('');
  let loginError = $state('');
  let busy = $state(false);
  let reading = $state(false);

  onMount(async () => {
    if (hasKey()) {
      try { formats = await api('/formats'); printer = formats.printer.id; }
      catch (error) { if (error.status === 401) clearKey(); else loginError = error.message; }
    }
    starting = false;
  });

  async function signIn(event) {
    event.preventDefault();
    busy = true; loginError = '';
    try {
      const key = keyInput.trim();
      formats = await checkKey(key); printer = formats.printer.id;
      setKey(key); keyInput = '';
    } catch (error) { loginError = error.status === 401 ? 'This key is not valid.' : error.message; }
    busy = false;
  }
  function signOut() {
    if (editor.dirty && !confirm('Sign out and lose the unsaved changes?')) return;
    clearKey(); formats = null; view = 'library';
  }
  async function choosePrinter(id) {
    try { formats = await api(`/formats?printer=${encodeURIComponent(id)}`); printer = id; } catch (error) { alert(error.message); }
  }
  // label-service reads the roll's chip and selects a known roll as the printer's format. It never polls on its own,
  // so this button is the way to tell it about a roll change.
  async function readRoll() {
    if (editor.dirty && !confirm('Reading the roll may change the loaded format. Keep editing afterwards?')) return;
    reading = true;
    try {
      const { roll, selected, fits } = await api('/roll', { method: 'POST', body: { printer } });
      await refreshFormats();
      alert(selected ? `Loaded roll: ${roll.media.name}. It is now the printer's format.`
        : !roll.media ? `The printer has roll ${roll.sku}, which label-service does not know yet. Add it on the label-service admin page.`
        : !fits ? `The printer does not take roll ${roll.media.name}.` : `Loaded roll: ${roll.media.name}. No change.`);
    } catch (error) { alert(error.message); }
    reading = false;
  }
  async function refreshFormats() { try { formats = await api(`/formats?printer=${encodeURIComponent(printer)}`); } catch { /* keep the last answer */ } }
  function open(doc, media, source) {
    if (editor.doc && editor.dirty && !confirm('Open another template and lose the unsaved changes?')) return;
    editor.style = formats.style; editor.load(doc, media, source); view = 'editor';
  }

  // Uploaded fonts come with the formats; the editor and the font menu use them from there.
  $effect(() => { if (formats) fonts.use(formats.fonts); });
  $effect(() => {
    const warn = event => { if (editor.dirty) event.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  });
</script>

{#if starting}
  <main class="center muted">Loading…</main>
{:else if !formats}
  <main class="center">
    <form class="login" onsubmit={signIn}>
      <img src="/icon-192.png" alt="" width="96" height="96">
      <h1>Label Studio</h1>
      <p class="muted">Design label templates for label-service. Enter the Studio key (a client key with the designer role). It is kept in this browser.</p>
      <input type="password" autocomplete="current-password" placeholder="Studio key" bind:value={keyInput} required minlength="16">
      <button disabled={busy || keyInput.trim().length < 16}><Icon name="log-in" />Sign in</button>
      {#if loginError}<p class="error">{loginError}</p>{/if}
      <p class="muted small">Version {version}</p>
    </form>
  </main>
{:else}
  <div class="shell">
    <header class="app-bar">
      <svg class="lucide brand" aria-hidden="true"><use href="#lucide-tag"></use></svg>
      <h1>Label <span>Studio</span></h1>
      <span class="sub" title="Label Studio version">v{version}</span>
      <nav class="tabs">
        <button class:on={view === 'library'} onclick={() => { view = 'library'; }}><Icon name="layout-grid" />Templates</button>
        <button class:on={view === 'editor'} disabled={!editor.doc} onclick={() => { view = 'editor'; }}>
          <Icon name="square-pen" />Editor{#if editor.doc}: {editor.doc.name}{editor.dirty ? ' •' : ''}{/if}
        </button>
        <button class:on={view === 'batch'} onclick={() => { view = 'batch'; }}><Icon name="list" />Batch print</button>
        <button class:on={view === 'pdf'} onclick={() => { view = 'pdf'; }}><Icon name="file-text" />Print PDF</button>
      </nav>
      <span class="grow"></span>
      {#if formats.printers.length > 1}
        <select aria-label="Printer" value={printer} onchange={e => choosePrinter(e.currentTarget.value)}>
          {#each formats.printers as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      {:else}
        <span class="muted">{formats.printer.name}</span>
      {/if}
      <span class="tag" title="The roll loaded in the printer">Roll: {formats.media.sku} · {formats.media.widthMm} × {formats.media.heightMm} mm</span>
      <button class="ghost" onclick={readRoll} disabled={reading} title="Ask label-service to read the roll in the printer and select it. Do it after a roll change, while nothing prints."><Icon name="scan-line" />{reading ? 'Reading…' : 'Read roll'}</button>
      <button class="ghost" onclick={signOut}><Icon name="log-out" />Sign out</button>
      <button class="icon-btn theme-toggle" data-theme-toggle aria-label="Switch between dark and light" title="Switch between dark and light">
        <svg class="lucide t-dark" aria-hidden="true"><use href="#lucide-sun"></use></svg>
        <svg class="lucide t-light" aria-hidden="true"><use href="#lucide-moon"></use></svg>
      </button>
    </header>
    {#if view === 'library'}
      <Library {formats} onopen={open} />
    {:else if view === 'batch'}
      <Batch {formats} {printer} />
    {:else if view === 'pdf'}
      <PrintPdf {formats} {printer} />
    {:else}
      <EditorView {editor} {formats} {printer} onrefresh={refreshFormats} />
    {/if}
  </div>
{/if}

<style>
  .center { display: grid; place-items: center; height: 100%; }
  .login { width: min(380px, 92vw); display: grid; gap: 12px; text-align: center; justify-items: center; }
  .login input, .login button { width: 100%; }
  .small { font-size: 12px; }
  .shell { display: grid; grid-template-rows: auto 1fr; height: 100%; }
  .app-bar { padding: 8px 14px; gap: 10px; }
  .app-bar h1 { font-size: 17px; }
  .brand { width: 22px; height: 22px; color: var(--accent-text); }
  .tabs { margin-left: 12px; }
  .tabs button { min-height: 0; font-weight: inherit; gap: 6px; }
  .tabs button:disabled { opacity: .5; }
</style>
