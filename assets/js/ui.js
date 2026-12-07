function toast(msg, kind = 'ok') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = ''; }, 3200);
}

function fmtTZS(n) {
  return 'TSh ' + Number(n || 0).toLocaleString('en-TZ');
}
function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toISOString().slice(0, 10);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function pill(status) {
  const s = String(status || '').toLowerCase();
  return `<span class="pill ${esc(s)}">${esc(s)}</span>`;
}
function tableHtml(columns, rows, opts = {}) {
  if (!rows || !rows.length) return '<div class="empty">No records.</div>';
  const head = columns.map(c => `<th>${esc(c.label ?? c.key)}</th>`).join('');
  const body = rows.map(r => '<tr>' + columns.map(c => {
    const v = c.render ? c.render(r) : esc(r[c.key] ?? '');
    return `<td class="${c.num ? 'num' : ''}">${v}</td>`;
  }).join('') + '</tr>').join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
function confirmDialog(msg) { return window.confirm(msg); }

let formEntryDialogCount = 0;

function createFormModal(selector, title, buttonText, enabled = true) {
  const form = document.querySelector(selector);
  if (!form) return { form: null, close() {} };
  if (!enabled) {
    form.remove();
    return { form: null, close() {} };
  }

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'form-modal-trigger';
  trigger.textContent = '+ ' + buttonText;
  trigger.setAttribute('aria-haspopup', 'dialog');

  const dialog = document.createElement('dialog');
  dialog.className = 'record-editor form-entry-dialog';
  const dialogId = ++formEntryDialogCount;
  const heading = document.createElement('h2');
  heading.className = 'form-entry-title';
  heading.textContent = title;
  dialog.setAttribute('aria-labelledby', 'form-entry-title-' + dialogId);
  heading.id = 'form-entry-title-' + dialogId;

  const submit = form.querySelector('button[type="submit"], button:not([type])');
  if (submit) {
    submit.type = 'submit';
    const actions = document.createElement('div');
    actions.className = 'record-editor-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'ghost';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => dialog.close('cancel'));
    submit.parentElement.removeChild(submit);
    actions.append(cancel, submit);
    form.appendChild(actions);
  }

  form.classList.add('form-entry-content');
  form.querySelector('legend')?.remove();
  form.replaceWith(trigger);
  dialog.append(heading, form);
  document.body.appendChild(dialog);

  trigger.addEventListener('click', () => {
    dialog.showModal();
    const firstInput = dialog.querySelector('input, select, textarea');
    if (firstInput) firstInput.focus();
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'saved') dialog.remove();
    else if (trigger.isConnected) trigger.focus();
  });

  return {
    form,
    close() {
      if (dialog.open) dialog.close('saved');
    }
  };
}

function editRecord(title, fields) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'record-editor';
    const form = document.createElement('form');
    form.className = 'record-editor-form';
    const heading = document.createElement('h2');
    heading.textContent = title;
    form.appendChild(heading);

    fields.forEach(field => {
      const wrapper = document.createElement('div');
      wrapper.className = 'field';
      const label = document.createElement('label');
      label.textContent = field.label;
      label.htmlFor = 'edit-' + field.key;
      wrapper.appendChild(label);

      let input;
      if (field.options) {
        input = document.createElement('select');
        field.options.forEach(option => {
          const item = document.createElement('option');
          item.value = option.value;
          item.textContent = option.label;
          input.appendChild(item);
        });
      } else {
        input = document.createElement('input');
        input.type = field.type || 'text';
      }
      input.id = 'edit-' + field.key;
      input.name = field.key;
      input.value = field.value == null ? '' : String(field.value);
      input.required = Boolean(field.required);
      if (field.min !== undefined) input.min = String(field.min);
      if (field.step !== undefined) input.step = String(field.step);
      wrapper.appendChild(input);
      form.appendChild(wrapper);
    });

    const actions = document.createElement('div');
    actions.className = 'record-editor-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'ghost';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => dialog.close('cancel'));
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Save changes';
    actions.append(cancel, save);
    form.appendChild(actions);

    let result = null;
    form.addEventListener('submit', event => {
      event.preventDefault();
      result = Object.fromEntries(new FormData(form).entries());
      dialog.close('save');
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'save' ? result : null);
    }, { once: true });
    dialog.appendChild(form);
    document.body.appendChild(dialog);
    dialog.showModal();
    const firstInput = dialog.querySelector('input, select');
    if (firstInput) firstInput.focus();
  });
}