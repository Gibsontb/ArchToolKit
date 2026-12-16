/**
 * The estate strip at the top of every tool page.
 *
 * Import once, anywhere: the RVTools workbook as RVTools writes it, its tabs as
 * CSV, or a collector JSON. The strip says whose estate every page is working
 * from, and offers the three things you might want to do about it — import a
 * different one, look at it, or forget it.
 */

import { el, append, replace } from './dom.js';
import { formatCount } from '../core/units.js';
                                                   
import { importRvToolsFiles, importRvToolsWorkbook, looksLikeXlsx } from '../vmware/rvtools.js';
import { importCollectorJson } from '../vmware/powercli.js';
import { mergeInventories,                } from '../vmware/inventory.js';
import {
  forgetInventory,
  loadInventory,
  storeInventory,
  summarise,
                    
                           
} from '../kit/estate-store.js';

                                 
                                
                                        
                          
                                                        
 

/** Read whatever was dropped: workbook, CSV tabs, collector JSON, or a mix. */
export async function importEstateFiles(
  files                 ,
  onProgress                            ,
  singleSnapshot = false,
)                          {
  if (singleSnapshot && files.length > 1 && !files.every(({ name }) => /\.csv$/i.test(name))) {
    throw new Error('Choose one RVTools workbook or one set of CSV tabs from the same export.');
  }
  const inventories              = [];
  const findings            = [];
  const csv                                      = [];
  const sourceFiles                        = [];

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    sourceFiles.push({ name: file.name, bytes });
    if (looksLikeXlsx(bytes) || /\.xlsx$/i.test(file.name)) {
      onProgress?.(`Opening ${file.name}…`);
      const result = await importRvToolsWorkbook(bytes, {
        label: file.name,
        onProgress: (p) =>
          onProgress?.(p.tab ? `Reading ${p.tab} (${p.done + 1} of ${p.total})…` : 'Assembling the estate…'),
      });
      inventories.push(result.inventory);
      findings.push(...result.findings);
      continue;
    }
    const content = new TextDecoder().decode(bytes);
    if (/\.json$/i.test(file.name) || content.trimStart().startsWith('{')) {
      const result = importCollectorJson(content);
      inventories.push(result.inventory);
      findings.push(...result.findings);
    } else {
      csv.push({ name: file.name, content });
    }
  }
  if (csv.length > 0) {
    onProgress?.(`Reading ${csv.length} CSV file(s)…`);
    const result = importRvToolsFiles(csv, undefined, { singleSnapshot });
    inventories.push(result.inventory);
    findings.push(...result.findings);
  }

  const origin = files.length === 1 ? (files[0]        ).name : `${files.length} files`;
  return { inventory: mergeInventories(inventories), findings, origin, sourceFiles };
}

                                   
                                                                                     
                                                           
                                                                     
                           
                                                                                    
                                    
 

/** Mount the strip. Resolves once the stored estate, if any, has been read. */
export async function mountEstateBar(root             , options                  )                               {
  const bar = el('div', { class: 'estate-bar' });
  root.prepend(bar);

  const input = el('input', {
    attrs: { type: 'file', accept: '.xlsx,.csv,.json', multiple: true, hidden: 'hidden' },
  })                    ;
  const status = el('span', { class: 'estate-status' });
  let importing = false;

  async function load(files        )                {
    if (files.length === 0 || importing) return;
    importing = true;
    importButton.disabled = true;
    try {
      const imported = await importEstateFiles(files, (m) => {
        status.textContent = m;
      }, options.singleSnapshot);
      status.textContent = 'Saving…';
      const saved = await storeInventory(imported.inventory, imported.findings, imported.origin, imported.sourceFiles);
      if(!saved)throw new Error('The imported estate could not be saved in this browser. The previous saved estate is retained. Free browser storage or allow IndexedDB, then retry the import.');
      const entry = await loadInventory();
      render(entry);
      options.onEstate(entry);
    } catch (err) {
      status.textContent = `Could not read that: ${(err         ).message}`;
    } finally {
      importing = false;
      importButton.disabled = false;
      input.value = '';
    }
  }
  input.addEventListener('change', () => void load(Array.from(input.files ?? [])));
  bar.addEventListener('dragover', (e) => {
    e.preventDefault();
    bar.classList.add('dragging');
  });
  bar.addEventListener('dragleave', () => bar.classList.remove('dragging'));
  bar.addEventListener('drop', (e) => {
    e.preventDefault();
    bar.classList.remove('dragging');
    void load(Array.from((e             ).dataTransfer?.files ?? []));
  });

  const importButton = el('button', {
    class: 'btn btn-small',
    text: 'Import RVTools…',
    on: { click: () => input.click() },
  });

  function render(entry                     )       {
    if (!entry) {
      replace(
        bar,
        el('strong', { text: 'No estate loaded. ' }),
        el('span', { class: 'muted', text: `Import an RVTools export (the .xlsx as it is) to ${options.purpose}.` }),
        el('span', { class: 'estate-actions' }, importButton, input),
        status,
      );
      return;
    }
    const s = summarise(entry);
    const inv = entry.inventory;
    const when = inv.source.collectedAt ? ` · collected ${inv.source.collectedAt.replace('T', ' ').slice(0, 16)}` : '';
    replace(
      bar,
      el('strong', { text: 'Estate: ' }),
      el('span', {
        text: `${entry.origin} — ${formatCount(s.vms)} VMs, ${formatCount(s.hosts)} hosts, ${formatCount(s.clusters)} clusters, ${s.vcenters} vCenter${s.vcenters === 1 ? '' : 's'}${when}`,
      }),
      el(
        'span',
        { class: 'estate-actions' },
        el('a', { class: 'btn btn-small', text: 'Open', attrs: { href: 'inventory.html' } }),
        importButton,
        el('button', {
          class: 'btn btn-small',
          text: 'Forget',
          attrs: { title: 'Delete the estate from this browser' },
          on: {
            click: async () => {
              if (importing) return;
              if(!await forgetInventory()){status.textContent='The estate could not be deleted from browser storage. It is still retained; allow IndexedDB and retry.';return;}
              status.textContent = '';
              render(null);
              options.onEstate(null);
            },
          },
        }),
        input,
      ),
      status,
    );
    status.textContent = '';
  }

  append(bar, el('span', { class: 'muted', text: 'Reading the stored estate…' }));
  const entry = await loadInventory();
  render(entry);
  options.onEstate(entry);
  return entry;
}
