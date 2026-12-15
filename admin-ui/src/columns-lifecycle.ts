type Route = { type: string; nonce: string };
type Summary = { id: string; revision: number; status: string; viewKey: string; name: string; trashed: boolean };
type Definition = { id: string; revision: number; status: string; payload: Record<string, unknown> };
type Bootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { trash: Route; restore: Route; delete: Route };
};
type LifecycleItem = { id: string; status: string; revision: number; payload: Record<string, unknown> };
type Ui = {
	runLifecycle: (
		action: string,
		definitions: LifecycleItem[],
		context: {
			noun: { one: string; many: string };
			send: (action: string, definition: LifecycleItem) => Promise<void>;
		}
	) => Promise<number>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function post(
	bootstrap: Bootstrap,
	route: Route,
	payload: Record<string, unknown>
): Promise<unknown> {
	const body = new URLSearchParams();
	body.set('action', bootstrap.ajaxAction);
	body.set('type', route.type);
	body.set('nonce', route.nonce);
	body.set('payload_json', JSON.stringify(payload));
	const response = await fetch(bootstrap.ajaxUrl, {
		method: 'POST',
		credentials: 'same-origin',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
		body: body.toString(),
	});
	const decoded: unknown = await response.json();
	if (!response.ok || !isRecord(decoded) || decoded.success !== true) {
		throw new Error('Admin Columns lifecycle request failed.');
	}
	return decoded.data;
}

function button(label: string, action: string, id: string): HTMLButtonElement {
	const element = document.createElement('button');
	element.type = 'button';
	element.className = 'button button-secondary';
	element.dataset.wpeSavedViewLifecycle = action;
	element.dataset.wpeSavedViewId = id;
	element.textContent = label;
	return element;
}

/** Connects the View list to the revisioned Trash, Restore, and permanent delete routes. */
export function installSavedViewLifecycle(
	table: HTMLTableElement,
	items: Summary[],
	bootstrap: Bootstrap | null,
	options: {
		statusEnabled: boolean;
		announce: (message: string) => void;
		changed: (item: Summary) => void;
	}
): void {
	const byId = new Map(items.map((item) => [item.id, item]));
	const ui = (window as unknown as { wpessentialUi?: Ui }).wpessentialUi;
	const render = (row: HTMLTableRowElement, item: Summary): void => {
		row.dataset.wpeTrashed = item.trashed ? '1' : '0';
		row.dataset.wpeStatus = item.status;
		const cell = row.cells[4];
		if (!cell) return;
		cell.replaceChildren();
		const open = document.createElement('button');
		open.type = 'button';
		open.className = 'button button-secondary';
		open.dataset.wpeOpenView = item.id;
		open.textContent = 'Open';
		open.disabled = item.trashed;
		cell.append(open, document.createTextNode(' '));
		if (item.trashed) {
			if (bootstrap && ui) {
				cell.append(button('Restore', 'restore', item.id), document.createTextNode(' '), button('Delete permanently', 'delete', item.id));
			}
			return;
		}
		if (options.statusEnabled) {
			const status = document.createElement('button');
			status.type = 'button';
			status.className = 'button button-secondary';
			status.dataset.wpeStatusView = item.id;
			status.textContent = item.status === 'published' ? 'Deactivate' : 'Activate';
			cell.append(status, document.createTextNode(' '));
		}
		if (bootstrap && ui) cell.append(button('Move to Trash', 'trash', item.id));
	};
	for (const item of items) {
		const row = table.querySelector<HTMLTableRowElement>(`tr[data-wpe-view-id="${CSS.escape(item.id)}"]`);
		if (row) render(row, item);
	}
	table.addEventListener('click', async (event) => {
		const target = event.target;
		if (!(target instanceof HTMLButtonElement)) return;
		const action = target.dataset.wpeSavedViewLifecycle;
		const id = target.dataset.wpeSavedViewId;
		const item = action && id ? byId.get(id) : undefined;
		if (!action || !item || !bootstrap || !ui) return;
		const definition: LifecycleItem = {
			id: item.id,
			status: item.status,
			revision: item.revision,
			payload: { trashed: item.trashed },
		};
		try {
			target.disabled = true;
			await ui.runLifecycle(action, [definition], {
				noun: { one: 'Column Set', many: 'Column Sets' },
				send: async (requested) => {
					const route = requested === 'trash' ? bootstrap.routes.trash : requested === 'restore' ? bootstrap.routes.restore : bootstrap.routes.delete;
					const data = await post(bootstrap, route, { id: item.id, expected_revision: item.revision });
					if (requested === 'delete') {
						if (!isRecord(data) || data.deleted !== item.id) throw new Error('Invalid permanent delete response.');
						byId.delete(item.id);
						table.querySelector(`tr[data-wpe-view-id="${CSS.escape(item.id)}"]`)?.remove();
						options.announce(`${item.name} was permanently deleted.`);
						return;
					}
					const candidate = isRecord(data) ? data.definition : null;
					if (
						!isRecord(candidate) ||
						candidate.id !== item.id ||
						candidate.revision !== item.revision + 1 ||
						!isRecord(candidate.payload) ||
						candidate.payload.view_key !== item.viewKey
					) throw new Error('Stale or malformed lifecycle response.');
					const expectedStatus = requested === 'restore' ? 'draft' : item.status === 'published' ? 'disabled' : item.status;
					if (candidate.status !== expectedStatus || (requested === 'trash' ? candidate.payload.trashed !== true : candidate.payload.trashed !== undefined)) {
						throw new Error('Lifecycle response state is invalid.');
					}
					item.revision = candidate.revision;
					item.status = candidate.status;
					item.trashed = requested === 'trash';
					const row = table.querySelector<HTMLTableRowElement>(`tr[data-wpe-view-id="${CSS.escape(item.id)}"]`);
					if (row) {
						if (row.cells[2]) row.cells[2].textContent = item.status;
						const revision = row.querySelector<HTMLElement>('[data-wpe-view-revision]');
						if (revision) revision.textContent = String(item.revision);
						render(row, item);
					}
					options.changed(item);
					options.announce(`${item.name} moved to ${item.trashed ? 'Trash' : 'Draft'} at revision ${item.revision}.`);
				},
			});
		} catch {
			options.announce('Column Set lifecycle action failed. The last confirmed revision remains unchanged; refresh and retry if it was edited elsewhere.');
		} finally {
			target.disabled = false;
		}
	});
}
