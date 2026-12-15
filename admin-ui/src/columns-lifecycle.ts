type Route = { type: string; nonce: string };
type Summary = { id: string; revision: number; status: 'draft' | 'published' | 'disabled' | 'archived'; viewKey: string; name: string; trashed: boolean };
type Definition = { id: string; revision: number; status: string; payload: Record<string, unknown> };
type Bootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { status: Route; trash: Route; restore: Route; delete: Route };
};
type LifecycleItem = { id: string; status: string; revision: number; payload: Record<string, unknown> };
type BulkTableOptions = {
	actions: (view: string) => Array<[string, string]>;
	run: (action: string, ids: string[]) => Promise<void>;
	idOf: (row: HTMLTableRowElement) => string;
	canApply: (action: string, row: HTMLTableRowElement) => boolean;
	keepControlsEnabled: boolean;
};
type Ui = {
	rowActions: (definition: LifecycleItem) => HTMLElement;
	markRow: (row: HTMLElement, definition: LifecycleItem) => void;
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
): { bulk: BulkTableOptions } {
	const byId = new Map(items.map((item) => [item.id, item]));
	const ui = (window as unknown as { wpessentialUi?: Ui }).wpessentialUi;
	const render = (row: HTMLTableRowElement, item: Summary): void => {
		row.dataset.wpeTrashed = item.trashed ? '1' : '0';
		row.dataset.wpeStatus = item.status;
		const cell = row.cells[4];
		if (!cell) return;
		cell.replaceChildren();
		const definition: LifecycleItem = { id: item.id, status: item.status, revision: item.revision, payload: { trashed: item.trashed } };
		if (!ui) {
			const open = document.createElement('button');
			open.type = 'button';
			open.className = 'button button-secondary';
			open.dataset.wpeOpenView = item.id;
			open.textContent = 'Open';
			open.disabled = item.trashed;
			cell.append(open);
			return;
		}
		const actions = ui.rowActions(definition);
		actions.querySelector('[data-wpeDuplicate]')?.remove();
		actions.querySelectorAll('[data-wpeRowAction="lock"], [data-wpeRowAction="unlock"]').forEach((button) => button.remove());
		for (const child of Array.from(actions.childNodes)) {
			if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim() === '|') child.remove();
		}
		for (const action of Array.from(actions.querySelectorAll<HTMLButtonElement>('[data-wpeRowAction]'))) {
			const kind = action.dataset.wpeRowAction;
			if (kind === 'edit') {
				action.dataset.wpeOpenView = item.id;
				action.textContent = 'Open';
			} else if (kind === 'publish' || kind === 'disable') {
				action.dataset.wpeStatusView = item.id;
				action.textContent = kind === 'disable' ? 'Deactivate' : 'Activate';
			} else if (kind === 'trash' || kind === 'restore' || kind === 'delete') {
				action.dataset.wpeSavedViewLifecycle = kind;
				action.dataset.wpeSavedViewId = item.id;
				action.disabled = (kind === 'trash' || kind === 'restore' || kind === 'delete') && (!bootstrap || !ui);
			} else {
				action.remove();
			}
		}
		ui.markRow(row, definition);
		cell.append(actions);
	};
	for (const item of items) {
		const row = table.querySelector<HTMLTableRowElement>(`tr[data-wpe-view-id="${CSS.escape(item.id)}"]`);
		if (row) render(row, item);
	}
	const sendOne = async (requested: string, item: Summary): Promise<void> => {
		const route = requested === 'trash' ? bootstrap?.routes.trash : requested === 'restore' ? bootstrap?.routes.restore : requested === 'delete' ? bootstrap?.routes.delete : bootstrap?.routes.status;
		if (!bootstrap || !route) throw new Error('Lifecycle route is unavailable.');
		const request: Record<string, unknown> = { id: item.id, expected_revision: item.revision };
		if (requested === 'publish' || requested === 'disable') request.status = requested === 'disable' ? 'disabled' : 'published';
		const data = await post(bootstrap, route, request);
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
		const expectedStatus = requested === 'restore' ? 'draft' : requested === 'trash' && item.status === 'published' ? 'disabled' : requested === 'trash' ? item.status : requested === 'disable' ? 'disabled' : 'published';
		if (
			candidate.status !== expectedStatus ||
			(requested === 'trash' && candidate.payload.trashed !== true) ||
			(requested === 'restore' && candidate.payload.trashed !== undefined)
		) throw new Error('Lifecycle response state is invalid.');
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
		options.announce(`${item.name} updated to ${item.trashed ? 'Trash' : item.status} at revision ${item.revision}.`);
	};
	const lifecycleContext = {
		noun: { one: 'Column Set', many: 'Column Sets' },
		send: async (action: string, definition: LifecycleItem): Promise<void> => {
			const item = byId.get(definition.id);
			if (!item) throw new Error('Column Set is no longer in the list.');
			await sendOne(action, item);
		},
	};
	table.addEventListener('click', async (event) => {
		const target = event.target;
		if (!(target instanceof HTMLButtonElement)) return;
		const action = target.dataset.wpeSavedViewLifecycle;
		const id = target.dataset.wpeSavedViewId;
		const item = action && id ? byId.get(id) : undefined;
		if (!action || !item || !ui) return;
		const definition: LifecycleItem = {
			id: item.id,
			status: item.status,
			revision: item.revision,
			payload: { trashed: item.trashed },
		};
		try {
			target.disabled = true;
			await ui.runLifecycle(action, [definition], lifecycleContext);
		} catch {
			options.announce('Column Set lifecycle action failed. The last confirmed revision remains unchanged; refresh and retry if it was edited elsewhere.');
		} finally {
			target.disabled = false;
		}
	});
	return {
		bulk: {
			actions: (view: string): Array<[string, string]> =>
				view === 'trash'
					? [['restore', 'Restore'], ['delete', 'Delete permanently']]
					: [['publish', 'Activate'], ['disable', 'Deactivate'], ['trash', 'Move to Trash']],
			run: async (action: string, ids: string[]): Promise<void> => {
				if (!ui) throw new Error('Shared WPEssential lifecycle UI is unavailable.');
				const definitions = ids.map((id) => byId.get(id)).filter((item): item is Summary => item !== undefined).map((item) => ({
					id: item.id,
					status: item.status,
					revision: item.revision,
					payload: { trashed: item.trashed },
				}));
				await ui.runLifecycle(action, definitions, lifecycleContext);
			},
			idOf: (row: HTMLTableRowElement): string => row.dataset.wpeViewId ?? '',
			canApply: (action: string, row: HTMLTableRowElement): boolean => {
				const trashed = row.dataset.wpeTrashed === '1';
				const status = row.dataset.wpeStatus;
				if (action === 'trash') return !trashed;
				if (action === 'restore' || action === 'delete') return trashed;
				if (action === 'publish') return !trashed && status !== 'published';
				if (action === 'disable') return !trashed && status === 'published';
				return false;
			},
			keepControlsEnabled: true,
		},
	};

}
