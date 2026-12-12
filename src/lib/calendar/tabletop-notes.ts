import { createNotebook, notesPrefix, type Entry, type Task } from './tabletop-storage';

export function setupNotes(root: HTMLElement, days: HTMLElement[], firstDay: () => void) {
    const book = createNotebook(() => localStorage);
    let iso = '';
    const pad = root.querySelector<HTMLButtonElement>('#pad')!;
    pad.hidden = false;
    const modal = root.querySelector<HTMLDialogElement>('#notebook')!;
    const confirm = root.querySelector<HTMLDialogElement>('#confirmClear')!;
    const taskRow = modal.querySelector<HTMLTemplateElement>('#taskRow')!.content;
    let taskId = 0;
    const dayButton = modal.querySelector<HTMLButtonElement>('#clearDay')!;
    const allButton = modal.querySelector<HTMLButtonElement>('#clearAll')!;
    const erase = confirm.querySelector<HTMLButtonElement>('#eraseNow')!;
    const text = modal.querySelector('textarea')!;
    const next = modal.querySelector<HTMLInputElement>('#item')!;
    const list = modal.querySelector<HTMLElement>('#tasks')!;
    const submit = modal.querySelector('form button') as HTMLButtonElement;
    const entry = () => book.get(iso);

    function mark(scope: Element) {
        for (const cell of scope.querySelectorAll<HTMLElement>('.grid button[data-page]')) {
            const day = days[Number(cell.dataset.page) - 1]!;
            const marked = book.has(day.dataset.iso!);
            if (cell.classList.contains('annotated') === marked) continue;
            cell.classList.toggle('annotated', marked);
            const label = cell.getAttribute('aria-label') ?? day.dataset.label!;
            cell.setAttribute('aria-label', label.replace(/, with notes$/, '') + (marked ? ', with notes' : ''));
        }
    }
    function summarize() {
        const { note, tasks } = entry();
        dayButton.disabled = !book.has(iso);
        allButton.disabled = !book.any();
        const done = tasks.filter(t => t.done).length;
        pad.querySelector('.scribble')!.textContent =
            note.trim() ||
            tasks.find(t => !t.done)?.text ||
            (tasks.length ? 'All done!' : iso ? 'Jot something down…' : 'Pick a day to write on');
        pad.querySelector('.tally')!.textContent = tasks.length
            ? `${done}/${tasks.length} done`
            : note.trim()
              ? 'Edit note'
              : '';
        modal.querySelector('#count')!.textContent = tasks.length ? `${done} of ${tasks.length} done` : '';
        modal.querySelector('small')!.textContent = !book.saved(iso)
            ? 'Storage unavailable. This tab only.'
            : book.has(iso)
              ? 'Saved in this browser'
              : 'Saves in this browser only';
        pad.classList.toggle('written', book.has(iso));
    }
    function save(value: Entry) {
        book.save(iso, value);
        summarize();
        mark(root.querySelector('#paper')!);
    }
    function requestClear(all: boolean) {
        const date = modal.querySelector('h2')!.textContent;
        confirm.querySelector('h2')!.textContent = all ? 'Clear all dates?' : `Clear ${date}?`;
        confirm.querySelector('p')!.textContent = all
            ? 'This deletes every calendar note and to-do in this browser. It cannot be undone.'
            : 'This deletes the notes and to-dos for this day only. It cannot be undone.';
        erase.textContent = all ? 'Clear all dates' : 'Clear this day';
        erase.onclick = () => {
            const cleared = all ? book.clearAll() : book.save(iso, { note: '', tasks: [] });
            loadEditor();
            summarize();
            mark(root.querySelector('#paper')!);
            confirm.close();
            modal.querySelector('small')!.textContent = !cleared
                ? 'Could not clear browser storage.'
                : all
                  ? 'All dates cleared'
                  : 'This day cleared';
            text.focus();
        };
        confirm.showModal();
    }
    dayButton.onclick = () => requestClear(false);
    allButton.onclick = () => requestClear(true);
    function addRow(task: Task) {
        const row = taskRow.firstElementChild!.cloneNode(true) as HTMLElement;
        const box = row.querySelector('input')!;
        box.checked = task.done;
        box.onchange = () => {
            task.done = box.checked;
            save(entry());
        };
        const name = row.querySelector('span')!;
        name.textContent = task.text;
        name.id = `todo-${++taskId}`;
        const remove = row.querySelector('button')!;
        remove.setAttribute('aria-describedby', name.id);
        remove.onclick = () => {
            const focus = (row.nextElementSibling ?? row.previousElementSibling)?.querySelector('button') ?? next;
            const value = entry();
            value.tasks = value.tasks.filter(t => t !== task);
            row.remove();
            save(value);
            focus.focus();
        };
        list.append(row);
    }
    function addTask() {
        if (!next.value.trim()) return;
        const value = entry();
        const task = { text: next.value.trim(), done: false };
        value.tasks.push(task);
        addRow(task);
        next.value = '';
        submit.disabled = true;
        save(value);
        list.scrollTop = list.scrollHeight;
    }
    modal.querySelector('form')!.onsubmit = event => {
        event.preventDefault();
        addTask();
        next.focus();
    };
    text.oninput = () => save({ ...entry(), note: text.value });
    next.oninput = () => {
        submit.disabled = !next.value.trim();
    };
    modal.querySelector('button')!.onclick = () => modal.close();
    modal.querySelector<HTMLButtonElement>('#done')!.onclick = () => {
        addTask();
        modal.close();
    };
    function loadEditor() {
        list.replaceChildren();
        entry().tasks.forEach(addRow);
        next.value = '';
        submit.disabled = true;
        text.value = entry().note;
    }
    window.addEventListener('storage', event => {
        if (event.key !== null && !event.key.startsWith(notesPrefix)) return;
        if (book.sync(event.key, iso) && modal.open) {
            confirm.close();
            loadEditor();
        }
        summarize();
        mark(root.querySelector('#paper')!);
        mark(root.querySelector('#picker')!);
    });
    pad.onclick = () => {
        if (!iso) firstDay();
        if (!iso) return;
        loadEditor();
        modal.showModal();
    };
    function show(day?: HTMLElement) {
        iso = day?.dataset.iso ?? '';
        const date = (day ?? days[0]!).dataset.label!;
        pad.querySelector('.stamp')!.textContent = iso ? date : 'Start on Jan 1';
        modal.querySelector('h2')!.textContent = date;
        pad.setAttribute('aria-label', `Notes & to-dos for ${date}`);
        summarize();
    }
    return { show, mark, open: () => modal.open };
}
