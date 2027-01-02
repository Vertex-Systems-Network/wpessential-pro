import { bindListing, coreBuilder, mountWorkspace } from './core-builder';
import {
	collectGroupSettings,
	fieldSettingsPanel,
	mountGroupSettings,
	setLocationChoices,
	setGroupSettings,
} from './fields-settings';

import './fields.scss';

type JsonObject = Record< string, unknown >;
type Route = { type: string; nonce: string };
type GroupDefinition = {
	id: string;
	status: string;
	revision: number;
	payload: JsonObject;
};
type CatalogType = JsonObject & {
	key: string;
	label: string;
	admin_available: boolean;
	admin_unavailable_reason: string | null;
};
type Bootstrap = {
	surface: 'custom-fields';
	ajaxUrl: string;
	ajaxAction: string;
	routes: {
		list: Route;
		get?: Route;
		catalog: Route;
		validate: Route;
		save: Route;
		status: Route;
		lifecycle?: Route;
	};
	definitions: GroupDefinition[];
	catalog: JsonObject & { types: CatalogType[] };
	locations?: unknown;
	view?: 'list' | 'edit';
	editId?: string;
	listUrl?: string;
	editUrl?: string;
	values?: { ajaxUrl: string; action: string; nonce: string };
	listMeta?: Record< string, { attached: string; values: number; dependencies: number } >;
};

// Free's list-table toolkit (ui.js on every WPEssential screen), so this list matches the CPT list.
type LifecycleDef = { id: string; status: string; revision: number; payload: Record< string, unknown > };
interface FreeUi {
	confirmDiscard?: () => Promise<boolean>;
	enhanceTable( table: HTMLTableElement, options: JsonObject ): void;
	rowActions( definition: LifecycleDef ): HTMLElement;
	markRow( row: HTMLElement, definition: LifecycleDef ): void;
	statusCell( status: string ): HTMLTableCellElement;
	runLifecycle( action: string, definitions: LifecycleDef[], ctx: { noun: { one: string; many: string }; send: ( action: string, definition: LifecycleDef ) => Promise< void > } ): Promise< number >;
	BULK_ACTIONS: ( view: string ) => Array< [ string, string ] >;
	LIFECYCLE_VIEWS: unknown[];
}
const UI = ( window as unknown as { wpessentialUi?: FreeUi } ).wpessentialUi;

// Row extras (attached to, saved values, dependents) from the page load; kept across list refreshes.
let LIST_META: NonNullable< Bootstrap[ 'listMeta' ] > = {};
const PILL_TONES: Record< string, string > = { published: 'running', draft: 'waiting', disabled: 'off', archived: 'locked' };
type ValidationIssue = {
	severity: string;
	message: string;
};
type ValidationReport = {
	valid: boolean;
	issues: ValidationIssue[];
};
type AjaxEnvelope = {
	success: boolean;
	data?: unknown;
	error?: { message?: string };
};

function isObject( value: unknown ): value is JsonObject {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

function isRoute( value: unknown ): value is Route {
	return (
		isObject( value ) &&
		typeof value.type === 'string' &&
		typeof value.nonce === 'string'
	);
}

function isDefinition( value: unknown ): value is GroupDefinition {
	return (
		isObject( value ) &&
		typeof value.id === 'string' &&
		typeof value.status === 'string' &&
		typeof value.revision === 'number' &&
		Number.isInteger( value.revision ) &&
		isObject( value.payload )
	);
}

function isCatalogType( value: unknown ): value is CatalogType {
	return (
		isObject( value ) &&
		typeof value.key === 'string' &&
		typeof value.label === 'string' &&
		typeof value.admin_available === 'boolean' &&
		( value.admin_unavailable_reason === null ||
			typeof value.admin_unavailable_reason === 'string' )
	);
}

function parseBootstrap( value: unknown ): Bootstrap | null {
	if (
		! isObject( value ) ||
		value.surface !== 'custom-fields' ||
		typeof value.ajaxUrl !== 'string' ||
		typeof value.ajaxAction !== 'string' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.list ) ||
		! isRoute( value.routes.catalog ) ||
		! isRoute( value.routes.validate ) ||
		! isRoute( value.routes.save ) ||
		! isRoute( value.routes.status ) ||
		! Array.isArray( value.definitions ) ||
		! value.definitions.every( isDefinition ) ||
		! isObject( value.catalog ) ||
		! Array.isArray( value.catalog.types ) ||
		! value.catalog.types.every( isCatalogType )
	) {
		return null;
	}

	return value as Bootstrap;
}

function input( id: string ): HTMLInputElement | null {
	const element = document.getElementById( id );
	return element instanceof HTMLInputElement ? element : null;
}

function select( id: string ): HTMLSelectElement | null {
	const element = document.getElementById( id );
	return element instanceof HTMLSelectElement ? element : null;
}

function button( id: string ): HTMLButtonElement | null {
	const element = document.getElementById( id );
	return element instanceof HTMLButtonElement ? element : null;
}

function copyObject( value: JsonObject ): JsonObject {
	const copy: unknown = JSON.parse( JSON.stringify( value ) );
	return isObject( copy ) ? copy : {};
}

function stringValue( object: JsonObject, key: string ): string {
	const value = object[ key ];
	return typeof value === 'string' ? value : '';
}

function uuid( field: JsonObject ): string | null {
	const value = field.uuid;
	return typeof value === 'string' && value !== '' ? value : null;
}

function fieldsFrom( definition: GroupDefinition ): JsonObject[] {
	const value = definition.payload.fields;
	if ( ! Array.isArray( value ) ) {
		return [];
	}
	return value.filter( isObject ).map( copyObject );
}

function setNotice( message: string, error = false ): void {
	const notice = document.getElementById( 'wpessential-fields-notice' );
	if ( ! ( notice instanceof HTMLElement ) ) {
		return;
	}
	const paragraph = notice.querySelector( 'p' );
	if ( paragraph ) {
		paragraph.textContent = message;
	}
	notice.hidden = message === '';
	notice.classList.toggle( 'notice-error', error );
	notice.classList.toggle( 'notice-success', ! error && message !== '' );
}

function clearValidation(): void {
	const element = document.getElementById( 'wpessential-fields-validation' );
	if ( element instanceof HTMLElement ) {
		element.hidden = true;
		element.className = '';
	}
}

function parseValidation( value: unknown ): ValidationReport | null {
	if (
		! isObject( value ) ||
		typeof value.valid !== 'boolean' ||
		! Array.isArray( value.issues )
	) {
		return null;
	}

	const issues: ValidationIssue[] = [];
	for ( const issue of value.issues ) {
		if (
			! isObject( issue ) ||
			typeof issue.severity !== 'string' ||
			typeof issue.message !== 'string'
		) {
			return null;
		}
		issues.push( { severity: issue.severity, message: issue.message } );
	}
	return { valid: value.valid, issues };
}

function showValidation( report: ValidationReport ): void {
	const element = document.getElementById( 'wpessential-fields-validation' );
	const summary = element?.querySelector(
		'[data-wpessential-fields-validation-summary]'
	);
	const list = element?.querySelector(
		'[data-wpessential-fields-validation-issues]'
	);
	if (
		! ( element instanceof HTMLElement ) ||
		! ( summary instanceof HTMLElement ) ||
		! ( list instanceof HTMLElement )
	) {
		return;
	}

	list.replaceChildren();
	for ( const issue of report.issues ) {
		const item = document.createElement( 'li' );
		item.textContent = `${ issue.severity.replaceAll( '_', ' ' ) }: ${
			issue.message
		}`;
		list.append( item );
	}
	const blocked = report.issues.filter(
		( issue ) => issue.severity === 'blocked'
	).length;
	if ( report.valid ) {
		summary.textContent =
			report.issues.length === 0
				? 'Validation passed.'
				: `Validation passed with ${ report.issues.length } warning or informational item(s).`;
	} else {
		summary.textContent = `Validation blocked by ${ blocked } issue(s).`;
	}
	element.hidden = false;
	element.className = `notice inline ${
		report.valid ? 'notice-success' : 'notice-error'
	}`;
}

async function post(
	bootstrap: Bootstrap,
	route: Route,
	payload: JsonObject
): Promise< unknown > {
	const body = new URLSearchParams();
	body.set( 'action', bootstrap.ajaxAction );
	body.set( 'type', route.type );
	body.set( 'nonce', route.nonce );
	body.set( 'payload_json', JSON.stringify( payload ) );

	const response = await fetch( bootstrap.ajaxUrl, {
		method: 'POST',
		credentials: 'same-origin',
		headers: {
			'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
		},
		body: body.toString(),
	} );
	const decoded: unknown = await response.json();
	if ( ! isObject( decoded ) || typeof decoded.success !== 'boolean' ) {
		throw new Error( 'WPEssential returned an invalid AJAX response.' );
	}
	const envelope = decoded as AjaxEnvelope;
	if ( ! response.ok || ! envelope.success ) {
		throw new Error(
			envelope.error?.message ??
				'The requested Field Group change failed.'
		);
	}
	return envelope.data;
}

function makeActionButton(
	label: string,
	action: string,
	index: number | null = null
): HTMLButtonElement {
	const element = document.createElement( 'button' );
	element.type = 'button';
	element.className = 'button button-small';
	element.textContent = label;
	element.dataset.wpessentialFieldsAction = action;
	if ( index !== null ) {
		element.dataset.wpessentialFieldsIndex = String( index );
	}
	return element;
}

/** Label to a storage key: lowercase letters, numbers and underscores, starting with a letter. */
export function fieldKey( label: string ): string {
	const key = label
		.normalize( 'NFKD' )
		.replace( /[\u0300-\u036f]/g, '' )
		.toLowerCase()
		.replace( /[^a-z0-9]+/g, '_' )
		.replace( /^_+|_+$/g, '' )
		.slice( 0, 64 );
	return /^[a-z]/.test( key ) ? key : key === '' ? '' : `field_${ key }`.slice( 0, 64 );
}

function typeMap( bootstrap: Bootstrap ): Map< string, CatalogType > {
	return new Map(
		bootstrap.catalog.types.map( ( type ) => [ type.key, type ] )
	);
}

function isEditable(
	field: JsonObject,
	types: Map< string, CatalogType >
): boolean {
	return types.get( stringValue( field, 'type' ) )?.admin_available === true;
}

function renderFields(
	fields: JsonObject[],
	types: Map< string, CatalogType >
): void {
	const host = document.getElementById( 'wpessential-fields-rows' );
	if ( ! ( host instanceof HTMLElement ) ) {
		return;
	}
	host.replaceChildren();
	if ( fields.length === 0 ) {
		const empty = document.createElement( 'p' );
		empty.className = 'description';
		empty.textContent =
			'No fields yet. Select a certified V1 type and add it.';
		host.append( empty );
		return;
	}

	fields.forEach( ( field, index ) => {
		const typeKey = stringValue( field, 'type' );
		const descriptor = types.get( typeKey );
		const persistedUuid = uuid( field );
		const editable = isEditable( field, types );
		const row = document.createElement( 'article' );
		row.className = 'wpessential-fields-row';

		const heading = document.createElement( 'div' );
		heading.className = 'wpessential-fields-row-heading';
		const title = document.createElement( 'strong' );
		title.textContent = descriptor?.label ?? ( typeKey || 'Unknown field' );
		const identity = document.createElement( 'code' );
		identity.textContent = persistedUuid
			? `UUID ${ persistedUuid }`
			: 'New field';
		heading.append( title, identity );
		row.append( heading );

		if ( ! editable ) {
			const warning = document.createElement( 'p' );
			warning.className = 'wpessential-fields-locked';
			warning.textContent =
				descriptor?.admin_unavailable_reason ??
				'This field type is unavailable in the V1 admin builder and is preserved read-only.';
			const values = document.createElement( 'p' );
			values.textContent = `Label: ${ stringValue(
				field,
				'label'
			) } · Key: ${ stringValue( field, 'key' ) }`;
			row.append( warning, values );
			host.append( row );
			return;
		}

		const grid = document.createElement( 'div' );
		grid.className = 'wpessential-fields-row-grid';
		const label = document.createElement( 'label' );
		label.textContent = 'Label';
		const labelInput = document.createElement( 'input' );
		labelInput.type = 'text';
		labelInput.value = stringValue( field, 'label' );
		labelInput.dataset.wpessentialFieldsField = 'label';
		labelInput.dataset.wpessentialFieldsIndex = String( index );
		label.append( labelInput );
		const key = document.createElement( 'label' );
		key.textContent = 'Storage key';
		const keyInput = document.createElement( 'input' );
		keyInput.type = 'text';
		keyInput.value = stringValue( field, 'key' );
		keyInput.readOnly = persistedUuid !== null;
		keyInput.dataset.wpessentialFieldsField = 'key';
		keyInput.dataset.wpessentialFieldsIndex = String( index );
		key.append( keyInput );
		const help = document.createElement( 'label' );
		help.textContent = 'Description';
		const helpInput = document.createElement( 'textarea' );
		helpInput.rows = 2;
		helpInput.value = stringValue( field, 'instructions' );
		helpInput.placeholder = 'Shown under the field for editors';
		helpInput.dataset.wpessentialFieldsField = 'instructions';
		helpInput.dataset.wpessentialFieldsIndex = String( index );
		help.append( helpInput );
		grid.append( label, key, help );
		row.append( grid );

		if ( persistedUuid ) {
			const immutable = document.createElement( 'p' );
			immutable.className = 'description';
			immutable.textContent =
				'Storage key is immutable here. Use the explicit storage-key migration workflow to rename it.';
			row.append( immutable );
		}

		if ( field.type === 'clone' && ! field.uuid && ( ! Array.isArray( field.subfields ) || ! field.subfields.length ) ) {
			const source = document.createElement( 'select' );
			source.setAttribute( 'aria-label', 'Copy schema from a group' );
			source.add( new Option( 'Choose a group to copy', '' ) );
			fields.forEach( ( candidate, at ) => {
				if ( candidate.type === 'group' && Array.isArray( candidate.subfields ) && candidate.subfields.length ) {
					source.add( new Option( String( candidate.label ), String( at ) ) );
				}
			} );
			const copy = document.createElement( 'button' );
			copy.type = 'button';
			copy.className = 'button';
			copy.textContent = 'Copy subfields';
			copy.addEventListener( 'click', () => {
				if ( ! source.value || ( Array.isArray( field.subfields ) && field.subfields.length ) ) return;
				const children = fields[ Number( source.value ) ]?.subfields;
				if ( ! Array.isArray( children ) || ! children.every( isObject ) ) return;
				field.subfields = children.map( child => ( { key: child.key, label: child.label, type: child.type, settings: structuredClone( child.settings ?? {} ) } ) );
				row.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				renderFields( fields, types );
			} );
			if ( source.options.length > 1 ) row.append( source, copy );
		}
		row.append( fieldSettingsPanel( field, index ) );

		const actions = document.createElement( 'div' );
		actions.className = 'wpessential-fields-row-actions';
		const up = makeActionButton( 'Up', 'up', index );
		up.disabled = index === 0;
		const down = makeActionButton( 'Down', 'down', index );
		down.disabled = index === fields.length - 1;
		actions.append(
			up,
			down,
			makeActionButton( 'Remove', 'remove', index )
		);
		row.append( actions );
		host.append( row );
	} );
}

function renderDefinitions( definitions: GroupDefinition[] ): void {
	const host = document.getElementById( 'wpessential-fields-definitions' );
	if ( ! ( host instanceof HTMLTableSectionElement ) ) {
		return;
	}
	host.replaceChildren();
	if ( definitions.length === 0 ) {
		const row = document.createElement( 'tr' );
		const cell = document.createElement( 'td' );
		cell.colSpan = 9;
		cell.textContent = 'No Field Groups have been created yet.';
		row.append( cell );
		host.append( row );
		return;
	}

	for ( const definition of definitions ) {
		const row = document.createElement( 'tr' );
		row.dataset.wpessentialFieldsDefinition = definition.id;
		const rawFields = definition.payload.fields;
		const meta = LIST_META[ definition.id ] ?? { attached: '', values: 0, dependencies: 0 };
		const add = ( content: string | Node ): void => {
			const cell = document.createElement( 'td' );
			cell.append( content );
			row.append( cell );
		};
		const title = document.createElement( 'strong' );
		title.textContent = stringValue( definition.payload, 'title' );
		const key = document.createElement( 'code' );
		key.textContent = stringValue( definition.payload, 'group_key' );
		const count = document.createElement( 'button' );
		count.type = 'button';
		count.className = 'button-link';
		count.dataset.wpessentialFieldsValues = definition.id;
		count.textContent = String( meta.values );
		count.setAttribute( 'aria-label', `${ meta.values } saved values of ${ title.textContent }` );
		if ( UI ) {
			UI.markRow( row, definition );
			add( title );
			add( key );
			add( meta.attached );
			add( String( Array.isArray( rawFields ) ? rawFields.length : 0 ) );
			add( count );
			add( String( meta.dependencies ) );
			row.append( UI.statusCell( definition.status ) );
			add( String( definition.revision ) );
			const cell = document.createElement( 'td' );
			cell.append( UI.rowActions( definition ) );
			row.append( cell );
			host.append( row );
			continue;
		}
		const pill = document.createElement( 'span' );
		pill.className = `wpe-ui-pill wpe-ui-pill--${ PILL_TONES[ definition.status ] ?? 'off' }`;
		pill.textContent = definition.status.charAt( 0 ).toUpperCase() + definition.status.slice( 1 );
		add( title );
		add( key );
		add( meta.attached );
		add( String( Array.isArray( rawFields ) ? rawFields.length : 0 ) );
		add( count );
		add( String( meta.dependencies ) );
		add( pill );
		add( String( definition.revision ) );

		const actions = document.createElement( 'td' );
		const edit = makeActionButton( 'Edit', 'edit-definition' );
		edit.dataset.wpessentialFieldsId = definition.id;
		actions.append( edit, document.createTextNode( ' ' ) );
		const status = makeActionButton(
			definition.status === 'published' ? 'Disable' : 'Publish',
			'status-definition'
		);
		status.dataset.wpessentialFieldsId = definition.id;
		status.dataset.wpessentialFieldsStatus =
			definition.status === 'published' ? 'disabled' : 'published';
		actions.append( status );
		if ( definition.status !== 'archived' ) {
			actions.append( document.createTextNode( ' ' ) );
			const archive = makeActionButton( 'Archive', 'status-definition' );
			archive.dataset.wpessentialFieldsId = definition.id;
			archive.dataset.wpessentialFieldsStatus = 'archived';
			actions.append( archive );
		}
		row.append( actions );
		host.append( row );
	}
}

type ValueRow = { object_id: number; object: string; key: string; label: string; value: string; editable: boolean };

async function valuesCall( config: NonNullable< Bootstrap[ 'values' ] >, payload: JsonObject ): Promise< JsonObject > {
	const body = new URLSearchParams( { action: config.action, _ajax_nonce: config.nonce, payload: JSON.stringify( payload ) } );
	const response = await fetch( config.ajaxUrl, { method: 'POST', credentials: 'same-origin', body } );
	const json: unknown = await response.json();
	if ( ! isObject( json ) || json.success !== true || ! isObject( json.data ) ) {
		const data = isObject( json ) && isObject( json.data ) ? json.data : {};
		throw new Error( typeof data.message === 'string' ? data.message : 'Saved values request failed.' );
	}
	return json.data;
}

/** Modal table of a group's saved values: select rows, then update their values or delete them. */
async function openValues( config: NonNullable< Bootstrap[ 'values' ] >, group: GroupDefinition ): Promise< void > {
	const dialog = document.createElement( 'dialog' );
	dialog.className = 'wpessential-fields-values-dialog';
	dialog.setAttribute( 'aria-labelledby', 'wpessential-fields-values-title' );
	const heading = document.createElement( 'h2' );
	heading.id = 'wpessential-fields-values-title';
	heading.textContent = `Saved values: ${ stringValue( group.payload, 'title' ) }`;
	const status = document.createElement( 'p' );
	status.setAttribute( 'role', 'status' );
	status.textContent = 'Loading…';
	const table = document.createElement( 'table' );
	table.className = 'widefat striped';
	const close = document.createElement( 'button' );
	close.type = 'button';
	close.className = 'button';
	close.textContent = 'Close';
	close.addEventListener( 'click', () => dialog.close() );
	const update = document.createElement( 'button' );
	update.type = 'button';
	update.className = 'button button-primary';
	update.textContent = 'Update selected';
	const remove = document.createElement( 'button' );
	remove.type = 'button';
	remove.className = 'button';
	remove.textContent = 'Delete selected';
	const bar = document.createElement( 'p' );
	bar.append( update, ' ', remove, ' ', close );
	dialog.append( heading, status, table, bar );
	dialog.addEventListener( 'close', () => dialog.remove() );
	document.body.append( dialog );
	dialog.showModal();

	const selected = (): HTMLTableRowElement[] =>
		Array.from( table.querySelectorAll< HTMLTableRowElement >( 'tbody tr' ) ).filter( ( row ) => row.querySelector< HTMLInputElement >( 'input[type=checkbox]' )?.checked );
	const item = ( row: HTMLTableRowElement ): JsonObject => ( {
		object_id: Number( row.dataset.objectId ),
		key: row.dataset.key ?? '',
		value: row.querySelector< HTMLInputElement >( 'input[type=text]' )?.value ?? '',
	} );
	const load = async (): Promise< void > => {
		const data = await valuesCall( config, { action: 'list', group_id: group.id } );
		const rows = ( Array.isArray( data.rows ) ? data.rows : [] ) as ValueRow[];
		const kind = typeof data.kind === 'string' ? data.kind : 'post';
		table.innerHTML = '';
		const head = table.createTHead().insertRow();
		const all = document.createElement( 'input' );
		all.type = 'checkbox';
		all.setAttribute( 'aria-label', 'Select all' );
		all.addEventListener( 'change', () => {
			for ( const box of table.querySelectorAll< HTMLInputElement >( 'tbody input[type=checkbox]' ) ) {
				box.checked = all.checked;
			}
		} );
		const th = ( content: string | Node ): void => {
			const cell = document.createElement( 'th' );
			cell.scope = 'col';
			cell.append( content );
			head.append( cell );
		};
		th( all );
		th( kind === 'term' ? 'Term' : kind === 'user' ? 'User' : 'Post' );
		th( 'Field' );
		th( 'Key' );
		th( 'Value' );
		const body = table.createTBody();
		for ( const entry of rows ) {
			const row = body.insertRow();
			row.dataset.objectId = String( entry.object_id );
			row.dataset.key = entry.key;
			const box = document.createElement( 'input' );
			box.type = 'checkbox';
			box.setAttribute( 'aria-label', `Select ${ entry.object } ${ entry.key }` );
			row.insertCell().append( box );
			row.insertCell().textContent = entry.object;
			row.insertCell().textContent = entry.label;
			const code = document.createElement( 'code' );
			code.textContent = entry.key;
			row.insertCell().append( code );
			const cell = row.insertCell();
			if ( entry.editable ) {
				const input = document.createElement( 'input' );
				input.type = 'text';
				input.value = entry.value;
				input.setAttribute( 'aria-label', `Value of ${ entry.key } for ${ entry.object }` );
				input.addEventListener( 'input', () => {
					box.checked = true;
				} );
				cell.append( input );
			} else {
				cell.textContent = entry.value;
			}
		}
		status.textContent = rows.length === 0 ? 'No saved values.' : `${ rows.length } saved values.`;
	};
	const act = async ( action: 'update' | 'delete' ): Promise< void > => {
		// Lists and objects are shown read-only; updating them here would overwrite them with text.
		const rows = selected().filter( ( row ) => action === 'delete' || row.querySelector( 'input[type=text]' ) !== null );
		if ( rows.length === 0 ) {
			status.textContent = action === 'update' ? 'Select at least one editable row.' : 'Select at least one row.';
			return;
		}
		if ( action === 'delete' && ! window.confirm( `Delete ${ rows.length } saved values? This cannot be undone.` ) ) {
			return;
		}
		try {
			await valuesCall( config, { action, group_id: group.id, items: rows.map( item ) } );
			await load();
			status.textContent = action === 'delete' ? `Deleted ${ rows.length } values.` : `Updated ${ rows.length } values.`;
		} catch ( error ) {
			status.textContent = error instanceof Error ? error.message : 'Request failed.';
		}
	};
	update.addEventListener( 'click', () => void act( 'update' ) );
	remove.addEventListener( 'click', () => void act( 'delete' ) );
	try {
		await load();
	} catch ( error ) {
		status.textContent = error instanceof Error ? error.message : 'Request failed.';
	}
}

// Import schema identities only. Provider callbacks, HTML, values, permissions,
// conditional logic and storage settings must never become executable input.
function providerSettings( item: JsonObject, type: string, provider: string ): JsonObject {
	const settings: JsonObject = {};
	const flag = ( key: string, raw: unknown ): void => {
		if ( raw === undefined || raw === '' ) return;
		if ( [ true, 1, '1', 'true', 'yes' ].includes( raw as string ) ) settings[ key ] = true;
		else if ( [ false, 0, '0', 'false', 'no' ].includes( raw as string ) ) settings[ key ] = false;
		else throw new Error( 'Invalid boolean for ' + key );
	};
	const bounds = ( low: string, high: string, lower: unknown, upper: unknown, length = false ): void => {
		for ( const [ name, value ] of Object.entries( { [ low ]: lower, [ high ]: upper } ) ) {
			if ( value === undefined || value === null || value === '' ) continue;
			if ( typeof value !== 'number' && ( typeof value !== 'string' || ! /^-?\d+(?:\.\d+)?$/.test( value ) ) ) throw new Error( 'Invalid ' + name );
			const n = Number( value );
			if ( ! Number.isFinite( n ) || Math.abs( n ) > Number.MAX_SAFE_INTEGER || ( length && ( n < 0 || ! Number.isInteger( n ) ) ) ) throw new Error( 'Invalid ' + name );
			settings[ name ] = n;
		}
		if ( Number( settings[ low ] ) > Number( settings[ high ] ) ) throw new Error( 'Minimum exceeds maximum.' );
	};
	// Redux uses an array in "required" to express dependencies, not required input.
	if ( provider === 'redux' && Array.isArray( item.required ) ) throw new Error( 'Review Redux dependencies before importing this field.' );
	if ( type === 'user' || type === 'taxonomy' ) flag( 'multiple', item.multiple ?? item.is_multiple );
	flag( 'required', item.required ?? item.is_required );
	if ( type === 'text' || type === 'textarea' ) {
		bounds( 'min_length', 'max_length', item.min_length ?? item.minlength, item.max_length ?? item.maxlength, true );
		flag( 'trim', item.trim );
		if ( type === 'textarea' && item.rows !== undefined && item.rows !== '' ) {
			bounds( 'rows', 'unused', item.rows, undefined, true );
			if ( ! ( Number( settings.rows ) >= 1 && Number( settings.rows ) <= 100 ) ) throw new Error( 'Use 1–100 rows.' );
		}
	}
	if ( type === 'number' || type === 'range' ) {
		bounds( 'min', 'max', item.min, item.max );
		flag( 'integer', item.integer );
		if ( item.step !== undefined && item.step !== '' && item.step !== 'any' ) {
			bounds( 'step', 'unused', item.step, undefined );
			if ( ! ( Number( settings.step ) > 0 ) ) throw new Error( 'Step must be positive.' );
		}
	}
	if ( [ 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'button_group', 'checkbox_list', 'image_select' ].includes( type ) ) {
		const choices = item.choices ?? item.options;
		if ( ! isObject( choices ) && ! Array.isArray( choices ) ) throw new Error( 'Static choices are required.' );
		const mapped: Record< string, string > = {};
		for ( const [ name, entry ] of Object.entries( choices ) ) {
			const keyed = provider === 'jetengine' && isObject( entry ) && typeof entry.key === 'string';
			const value: unknown = isObject( entry ) ? ( keyed ? entry.key : entry.value ?? entry.key ) : Array.isArray( choices ) ? entry : name;
			const label: unknown = isObject( entry ) ? entry.label ?? entry.text ?? ( keyed ? entry.value : null ) : entry;
			if ( typeof value !== 'string' || ! /^[a-zA-Z0-9_-]{1,64}$/.test( value ) || value in mapped ||
				typeof label !== 'string' || ! label.trim() || label.length > 160 || /[<>\r\n]/.test( label ) ) throw new Error( 'Unsafe or duplicate choice.' );
			mapped[ value ] = label.trim();
		}
		if ( ! Object.keys( mapped ).length || Object.keys( mapped ).length > 100 ) throw new Error( 'Use 1–100 static choices.' );
		settings.choices = mapped;
		if ( [ 'select', 'select_advanced', 'combobox', 'autocomplete' ].includes( type ) ) flag( 'multiple', item.multiple ?? item.is_multiple );
	}
	return settings;
}

// Input is a field list exported to JSON. Never load PHP or provider callbacks.
const importProfiles: Record< string, [ string, string, string ] > = {
	acf: [ 'ACF', 'name', 'label' ],
	scf: [ 'Secure Custom Fields', 'name', 'label' ],
	metabox: [ 'Meta Box', 'id', 'name' ],
	jetengine: [ 'JetEngine', 'name', 'title' ],
	redux: [ 'Redux', 'id', 'title' ],
	cmb2: [ 'CMB2', 'id', 'name' ],
	pods: [ 'Pods', 'name', 'label' ],
	carbon_fields: [ 'Carbon Fields', 'name', 'label' ],
	smart_custom_fields: [ 'Smart Custom Fields', 'name', 'label' ],
	cfs_atshift: [ 'Custom Field Suite', 'name', 'label' ],
	acf_extended: [ 'ACF Extended', 'name', 'label' ],
	piklist: [ 'Piklist', 'field', 'label' ],
	toolset_types: [ 'Toolset Types', 'slug', 'name' ],
};
const importTypes: Record< string, Record< string, string > > = {
	acf: { checkbox: 'checkbox_list', date_picker: 'date', time_picker: 'time', date_time_picker: 'datetime', relationship: 'posts' },
	scf: { checkbox: 'checkbox_list', date_picker: 'date', time_picker: 'time', date_time_picker: 'datetime', relationship: 'posts' },
	acf_extended: { checkbox: 'checkbox_list', date_picker: 'date', time_picker: 'time', date_time_picker: 'datetime', relationship: 'posts' },
	metabox: { image_advanced: 'gallery', post: 'post_object', taxonomy_advanced: 'taxonomy' },
	jetengine: { switcher: 'switcher', datetime_local: 'datetime' },
	redux: { switch: 'switcher', slider: 'range' },
	carbon_fields: { set: 'checkbox_list', rich_text: 'textarea' },
	smart_custom_fields: { check: 'checkbox_list' },
	cfs_atshift: { hyperlink: 'url' },
	piklist: { checkbox: 'checkbox_list' },
	cmb2: { multicheck: 'checkbox_list', text_email: 'email', text_url: 'url', textarea_small: 'textarea', colorpicker: 'color' },
	pods: { paragraph: 'textarea', website: 'url' },
	toolset_types: { numeric: 'number', email: 'email' },
};

function importProfile( provider: string ): [ string, string, string ] {
	const profile = importProfiles[ provider ];
	if ( ! profile || ! Object.prototype.hasOwnProperty.call( importProfiles, provider ) ) throw new Error( 'Unknown field provider.' );
	return profile;
}

export function mapProviderFields( raw: unknown, provider: string, nested = false ): JsonObject[] {
	const [ , keyProperty, labelProperty ] = importProfile( provider );
	const group: unknown = Array.isArray( raw ) && raw.length === 1 && isObject( raw[ 0 ] ) && ! raw[ 0 ].type && Array.isArray( raw[ 0 ].fields ) ? raw[ 0 ] : raw;
	const items: unknown = isObject( group ) ? group.fields : group;
	if ( ! Array.isArray( items ) || ! items.length || items.length > 50 ) throw new Error( 'Choose one group with 1–50 fields.' );
	const names = new Set< string >();
	const references = new Map< string, string >();
	const acf = [ 'acf', 'scf', 'acf_extended' ].includes( provider );
	if ( acf ) for ( const field of items ) {
		if ( ! isObject( field ) || typeof field.key !== 'string' || ! field.key ) continue;
		if ( references.has( field.key ) ) throw new Error( 'Duplicate source field reference.' );
		references.set( field.key, stringValue( field, keyProperty ) );
	}
	return items.map( ( item: unknown ): JsonObject => {
		if ( ! isObject( item ) ) throw new Error( 'Invalid field record.' );
		const key = stringValue( item, keyProperty );
		const label = stringValue( item, labelProperty ).trim();
		const source = stringValue( item, 'type' );
		const aliases = importTypes[ provider ];
		const type = aliases && Object.prototype.hasOwnProperty.call( aliases, source ) ? ( aliases[ source ] ?? source ) : source === 'color_picker' ? 'color' : source;
		if ( ! /^[a-z][a-z0-9_]{0,63}$/.test( key ) || names.has( key ) || ! label || label.length > 120 || /[<>]/.test( label ) ) throw new Error( 'Missing, duplicate or unsafe field identity: ' + key );
		if ( ! [ 'text', 'textarea', 'email', 'url', 'number', 'range', 'color', 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'button_group', 'checkbox_list', 'true_false', 'phone', 'switcher', 'image', 'file', 'video', 'media', 'gallery', 'post_object', 'posts', 'user', 'taxonomy', 'oembed', 'date', 'time', 'datetime', 'text_list', 'markdown', 'code_editor', 'group', 'repeater', 'tab', 'message', 'wysiwyg', 'link', 'page_link', 'image_select', 'palette', 'currency', 'icon', 'unit', 'key_value' ].includes( type ) ) throw new Error( 'Unsupported field type for ' + key + ': ' + source );
		names.add( key );
		const settings = providerSettings( item, type, provider );
		if ( acf && item.conditional_logic && item.conditional_logic !== '0' ) {
			const groups = item.conditional_logic;
			if ( ! Array.isArray( groups ) || groups.length > 10 ) throw new Error( 'Invalid condition groups.' );
			settings.conditional_logic = groups.map( ( groupRules: unknown ) => {
				if ( ! Array.isArray( groupRules ) || ! groupRules.length || groupRules.length > 10 ) throw new Error( 'Invalid condition group.' );
				return groupRules.map( ( rule: unknown ) => {
					if ( ! isObject( rule ) ) throw new Error( 'Invalid condition.' );
					const field = references.get( stringValue( rule, 'field' ) );
					const op = stringValue( rule, 'operator' );
					const operator = op === '!=empty' ? 'not_empty' : op === '==empty' ? 'empty' : op;
					const value = rule.value ?? '';
					if ( ! field || field === key || ! [ '==', '!=', 'empty', 'not_empty', 'contains', '>', '<', '>=', '<=' ].includes( operator ) ||
						( typeof value !== 'string' && typeof value !== 'number' ) || String( value ).length > 160 ||
						( [ '>', '<', '>=', '<=' ].includes( operator ) && ! /^-?\d+(?:\.\d+)?$/.test( String( value ) ) ) ) throw new Error( 'Review unsupported or unresolved conditions for ' + key );
					return { field, operator, value: String( value ) };
				} );
			} );
		}
		if ( [ 'user', 'taxonomy', 'page_link', 'nav_menu', 'sidebar' ].includes( type ) ) settings.reference_only = true;
		const result: JsonObject = { uuid: null, key, label, type, settings, show_in_rest: false, rest_schema: 'auto' };
		if ( nested && ! [ 'text', 'textarea', 'number', 'email', 'url', 'true_false', 'date', 'color', 'image' ].includes( type ) ) throw new Error( 'Review nested field ' + key + ' before importing.' );
		if ( type === 'group' || type === 'repeater' ) {
			result.subfields = mapProviderFields( item.sub_fields ?? item.fields, provider, true );
			if ( type === 'repeater' ) {
				for ( const limit of [ 'min', 'max' ] ) {
					const count = item[ limit ];
					if ( count === undefined || count === '' || ( limit === 'max' && ( count === 0 || count === '0' ) ) ) continue;
					if ( ! /^\d{1,4}$/.test( String( count ) ) ) throw new Error( 'Invalid row bound.' );
					settings[ limit + '_rows' ] = Number( count );
				}
			}
		}
		if ( typeof item.instructions === 'string' && item.instructions && item.instructions.length <= 500 && ! /[<>]/.test( item.instructions ) ) result.instructions = item.instructions;
		return result;
	} );
}

function bootBuilder( root: HTMLElement, bootstrap: Bootstrap ): void {
	let definitions = [ ...bootstrap.definitions ];
	let fields: JsonObject[] = [];
	let baseline: JsonObject[] = [];
	let restored: JsonObject | undefined;
	// Fields whose key still follows the label; editing the key by hand removes them.
	const autoKeys = new WeakSet< JsonObject >();
	const uniqueKey = ( base: string, self: JsonObject ): string => {
		const taken = new Set( fields.filter( ( other ) => other !== self ).map( ( other ) => stringValue( other, 'key' ) ) );
		if ( base === '' || ! taken.has( base ) ) {
			return base;
		}
		let n = 2;
		while ( taken.has( `${ base }_${ n }` ) ) {
			n++;
		}
		return `${ base }_${ n }`;
	};
	let busy = false;
	const types = typeMap( bootstrap );
	const builderForm = document.getElementById( 'wpessential-fields-form' );
	setLocationChoices( bootstrap.locations );
	if ( builderForm instanceof HTMLElement ) {
		mountGroupSettings( builderForm );
		const review = document.createElement( 'details' );
		const summary = document.createElement( 'summary' );
		summary.textContent = 'Review field changes and storage keys';
		const output = document.createElement( 'ul' );
		const refresh = (): void => {
			if ( ! review.open ) return;
			const remaining = new Map( baseline.map( ( field, index ) => [ uuid( field ) || '#' + index, { field, index } ] ) );
			output.replaceChildren();
			const add = ( field: JsonObject, state: string ): void => {
				const item = document.createElement( 'li' );
				const key = stringValue( field, 'key' ) || '(key required)';
				item.textContent = state + ' — ' + key + ' (' + stringValue( field, 'type' ) + ')';
				output.append( item );
			};
			fields.forEach( ( field, index ) => {
				const id = uuid( field ) || '#' + index;
				const old = remaining.get( id );
				remaining.delete( id );
				if ( ! old ) add( field, 'Added' );
				else if ( JSON.stringify( old.field ) !== JSON.stringify( field ) ) add( field, 'Changed' );
				else add( field, old.index === index ? 'Unchanged' : 'Moved' );
			} );
			for ( const old of remaining.values() ) add( old.field, 'Removed from definition' );
			if ( ! output.children.length ) output.textContent = 'No fields in this draft.';
		};
		review.append( summary, output );
		review.addEventListener( 'toggle', refresh );
		// Delegated listeners on the screen update the field model after form events bubble.
		const afterEdit = (): void => queueMicrotask( refresh );
		builderForm.addEventListener( 'input', afterEdit );
		builderForm.addEventListener( 'change', afterEdit );
		builderForm.addEventListener( 'wpe:builder-loaded', refresh );
		const rows = document.getElementById( 'wpessential-fields-rows' );
		if ( rows ) {
			const launch = document.createElement( 'button' );
			launch.type = 'button';
			launch.className = 'button';
			launch.textContent = 'Import field structure';
			launch.addEventListener( 'click', () => {
				if ( busy ) return;
				const dialog = document.createElement( 'dialog' );
				dialog.setAttribute( 'aria-label', 'Import field structure' );
				const intro = document.createElement( 'p' );
				intro.textContent = 'Paste one JSON group or field list. Only the settings shown below transfer. Reconfigure access and location rules before publishing. No values, callbacks or executable markup are imported.';
				const provider = document.createElement( 'select' );
				provider.setAttribute( 'aria-label', 'Source plugin' );
				for ( const [ id, [ label ] ] of Object.entries( importProfiles ) ) provider.add( new Option( label, id ) );
				const example = document.createElement( 'p' );
				const source = document.createElement( 'textarea' );
				source.setAttribute( 'aria-label', 'Field JSON' );
				source.className = 'large-text';
				source.rows = 8;
				source.maxLength = 65536;
				const omissions = document.createElement( 'p' );
				const status = document.createElement( 'pre' );
				status.setAttribute( 'role', 'status' );
				const apply = document.createElement( 'button' );
				apply.type = 'button';
				apply.className = 'button button-primary';
				apply.textContent = 'Append reviewed fields';
				const cancel = document.createElement( 'button' );
				cancel.type = 'button';
				cancel.textContent = 'Cancel';
				cancel.className = 'button';
				cancel.onclick = () => dialog.close();
				const parse = (): JsonObject[] => {
					if ( ! source.value.trim() ) return [];
					const raw: unknown = JSON.parse( source.value );
					const candidates = mapProviderFields( raw, provider.value );
					const group: unknown = Array.isArray( raw ) && raw.length === 1 && isObject( raw[ 0 ] ) && Array.isArray( raw[ 0 ].fields ) ? raw[ 0 ] : raw;
					const items = isObject( group ) ? group.fields : group;
					const ignored = new Set< string >();
					const accepted: Record< string, string[] > = {
						required: [ 'required', 'is_required' ], min_length: [ 'min_length', 'minlength' ], max_length: [ 'max_length', 'maxlength' ],
						choices: [ 'choices', 'options' ], multiple: [ 'multiple', 'is_multiple' ],
					};
					if ( Array.isArray( items ) ) items.forEach( ( record: unknown, index: number ) => {
						if ( ! isObject( record ) ) return;
						const imported = candidates[ index ]?.settings;
						const keys = new Set( [ 'type', ...importProfile( provider.value ).slice( 1 ) ] );
						if ( candidates[ index ]?.instructions ) keys.add( 'instructions' );
						if ( candidates[ index ]?.subfields ) keys.add( 'sub_fields' in record ? 'sub_fields' : 'fields' );
						if ( isObject( imported ) ) for ( const setting of Object.keys( imported ) ) {
							for ( const key of accepted[ setting ] ?? [ setting ] ) keys.add( key );
						}
						for ( const key of Object.keys( record ) ) if ( ! keys.has( key ) ) ignored.add( key );
					} );
					omissions.textContent = ignored.size ? 'Excluded field properties: ' + Array.from( ignored ).join( ', ' ) : '';
					for ( const item of candidates ) {
						if ( ! types.get( stringValue( item, 'type' ) )?.admin_available || fields.some( field => field.key === item.key ) ) throw new Error( 'Unavailable type or existing key: ' + stringValue( item, 'key' ) );
					}
					return candidates;
				};
				const update = (): JsonObject[] => {
					const [ , keyProp, labelProp ] = importProfile( provider.value );
					example.textContent = 'JSON example ' + JSON.stringify( [ { [ keyProp ]: 'subtitle', [ labelProp ]: 'Subtitle', type: 'text' } ] );
					apply.disabled = true;
					omissions.textContent = '';
					try {
						const candidates = parse();
						status.textContent = candidates.map( item => [ item.key, item.label, item.type, JSON.stringify( item.settings ) ].join( ' · ' ) ).join( '\n' );
						apply.disabled = ! candidates.length || busy;
						return candidates;
					} catch ( error ) {
						status.textContent = error instanceof Error ? error.message : 'Invalid JSON';
						return [];
					}
				};
				source.oninput = update;
				const live = document.createElement( 'select' );
				live.setAttribute( 'aria-label', 'Installed field groups' );
				const config = document.getElementById( 'wpessential-fields-bootstrap' );
				const data: unknown = JSON.parse( config?.textContent || '{}' );
				const groups = isObject( data ) && Array.isArray( data.providerGroups ) ? data.providerGroups.filter( isObject ) : [];
				const refresh = (): void => {
					live.replaceChildren( new Option( 'Load installed group…', '' ) );
					groups.forEach( ( group, index ) => {
						if ( group.provider === provider.value ) live.add( new Option( String( group.title ), String( index ) ) );
					} );
					live.hidden = live.options.length === 1;
				};
				live.onchange = () => {
					if ( live.value === '' ) return;
					const group = groups[ Number( live.value ) ];
					if ( group && group.provider === provider.value ) {
						source.value = JSON.stringify( group.fields );
						update();
					}
				};
				refresh();
				provider.onchange = () => { refresh(); update(); };
				apply.onclick = () => {
					const additions = update();
					if ( busy || ! additions.length ) return;
					fields.push( ...additions );
					renderFields( fields, types );
					clearValidation();
					dialog.close();
					builderForm.dispatchEvent( new Event( 'change', { bubbles: true } ) );
				};
				dialog.append( intro, provider, live, example, source, status, omissions, apply, cancel );
				dialog.onclose = () => dialog.remove();
				document.body.append( dialog );
				update();
				dialog.showModal();
				source.focus();
			} );
			rows.before( launch, review );
			new MutationObserver( refresh ).observe( rows, { childList: true } );
		}
	}

	const current = (): GroupDefinition | undefined => {
		const id = input( 'wpessential-fields-id' )?.value ?? '';
		return definitions.find( ( definition ) => definition.id === id );
	};

	const reset = (): void => {
		restored = undefined;
		const form = document.getElementById( 'wpessential-fields-form' );
		if ( form instanceof HTMLFormElement ) {
			form.reset();
		}
		fields = [];
		baseline = [];
		const id = input( 'wpessential-fields-id' );
		const revision = input( 'wpessential-fields-revision' );
		const groupKey = input( 'wpessential-fields-group-key' );
		if ( id ) {
			id.value = '';
		}
		if ( revision ) {
			revision.value = '';
		}
		if ( groupKey ) {
			groupKey.readOnly = false;
		}
		const status = select( 'wpessential-fields-status' );
		if ( status ) {
			status.value = 'draft';
		}
		const heading = document.getElementById(
			'wpessential-fields-editor-title'
		);
		if ( heading ) {
			heading.textContent = 'Add field group';
		}
		const cancel = button( 'wpessential-fields-cancel' );
		if ( cancel ) {
			cancel.hidden = true;
		}
		setGroupSettings( {} );
		renderFields( fields, types );
		clearValidation();
	};

	const edit = ( definition: GroupDefinition ): void => {
		if ( restored && definition.payload !== restored ) restored = undefined;
		const id = input( 'wpessential-fields-id' );
		const revision = input( 'wpessential-fields-revision' );
		const groupKey = input( 'wpessential-fields-group-key' );
		const title = input( 'wpessential-fields-group-title' );
		const description = input( 'wpessential-fields-group-description' );
		if ( id ) {
			id.value = definition.id;
		}
		if ( revision ) {
			revision.value = String( definition.revision );
		}
		if ( groupKey ) {
			groupKey.value = stringValue( definition.payload, 'group_key' );
			groupKey.readOnly = true;
		}
		if ( title ) {
			title.value = stringValue( definition.payload, 'title' );
		}
		if ( description ) {
			description.value = stringValue(
				definition.payload,
				'description'
			);
		}
		const rest = input( 'wpessential-fields-show-rest' );
		if ( rest ) {
			rest.checked = definition.payload.show_in_rest === true;
		}
		const status = select( 'wpessential-fields-status' );
		if ( status ) {
			status.value = definition.status;
		}
		setGroupSettings( definition.payload );
		fields = fieldsFrom( definition );
		if ( ! restored ) baseline = structuredClone( fields );
		renderFields( fields, types );
		const heading = document.getElementById(
			'wpessential-fields-editor-title'
		);
		if ( heading ) {
			heading.textContent = 'Edit field group';
		}
		const cancel = button( 'wpessential-fields-cancel' );
		if ( cancel ) {
			cancel.hidden = false;
		}
		clearValidation();
	};

	const payload = (): JsonObject => {
		const existing = current();
		return {
			...( restored ?? existing?.payload ?? {} ),
			group_key:
				input( 'wpessential-fields-group-key' )?.value.trim() ?? '',
			title:
				input( 'wpessential-fields-group-title' )?.value.trim() ?? '',
			description:
				input( 'wpessential-fields-group-description' )?.value.trim() ??
				'',
			show_in_rest:
				input( 'wpessential-fields-show-rest' )?.checked ?? false,
			...collectGroupSettings(),
			fields: fields.map( copyObject ),
		};
	};

	const request = (): JsonObject => {
		const existing = current();
		const result: JsonObject = {
			payload: payload(),
			status: select( 'wpessential-fields-status' )?.value ?? 'draft',
		};
		if ( existing ) {
			result.id = existing.id;
			result.expected_revision = existing.revision;
		}
		return result;
	};

	const run = async ( operation: () => Promise< void > ): Promise< void > => {
		if ( busy ) {
			return;
		}
		busy = true;
		root.setAttribute( 'aria-busy', 'true' );
		setNotice( '' );
		try {
			await operation();
		} catch ( error ) {
			setNotice(
				error instanceof Error
					? error.message
					: 'The Field Group request failed.',
				true
			);
		} finally {
			busy = false;
			root.removeAttribute( 'aria-busy' );
		}
	};

	const refresh = async (): Promise< void > => {
		const result = await post( bootstrap, bootstrap.routes.list, {} );
		if ( ! isObject( result ) || ! Array.isArray( result.definitions ) ) {
			throw new Error( 'Field Group list response was invalid.' );
		}
		const next = result.definitions.filter( isDefinition );
		if ( next.length !== result.definitions.length ) {
			throw new Error( 'Field Group list contained invalid records.' );
		}
		definitions = next;
		renderDefinitions( definitions );
	};

	const validate = async ( data: JsonObject ): Promise< ValidationReport > => {
		const result = await post(
			bootstrap,
			bootstrap.routes.validate,
			data
		);
		const report = parseValidation( result );
		if ( ! report ) {
			throw new Error( 'Field Group validation response was invalid.' );
		}
		showValidation( report );
		return report;
	};

	button( 'wpessential-fields-add' )?.addEventListener( 'click', () => {
		const chooser = select( 'wpessential-fields-add-type' );
		const descriptor = types.get( chooser?.value ?? '' );
		if ( ! descriptor?.admin_available ) {
			setNotice( 'Select an available V1 field type.', true );
			return;
		}
		const added: JsonObject = {
			uuid: null,
			key: '',
			label: descriptor.label,
			type: descriptor.key,
			settings: [ 'flexible_content', 'clone' ].includes( String( descriptor.key ) ) ? { embedded_schema: true } : [ 'user', 'taxonomy', 'page_link', 'nav_menu', 'sidebar' ].includes( String( descriptor.key ) ) ? { reference_only: true } : {},
			show_in_rest: false,
			rest_schema: 'auto',
		};
		added.key = uniqueKey( fieldKey( descriptor.label ), added );
		autoKeys.add( added );
		fields.push( added );
		if ( chooser ) {
			chooser.value = '';
		}
		renderFields( fields, types );
		clearValidation();
	} );

	root.addEventListener( 'input', ( event ) => {
		const target = event.target;
		if ( ! ( target instanceof HTMLInputElement ) && ! ( target instanceof HTMLTextAreaElement ) ) {
			return;
		}
		const key = target.dataset.wpessentialFieldsField;
		const index = Number( target.dataset.wpessentialFieldsIndex ?? -1 );
		if ( ! key || ! Number.isInteger( index ) || ! fields[ index ] ) {
			return;
		}
		const field = fields[ index ];
		if ( key === 'key' && uuid( field ) !== null ) {
			return;
		}
		// A new field's key follows its label until the user edits the key by hand.
		if ( key === 'key' ) {
			autoKeys.delete( field );
		}
		if ( key === 'label' && autoKeys.has( field ) ) {
			const nextKey = uniqueKey( fieldKey( target.value ), field );
			field.key = nextKey;
			const keyInput = root.querySelector< HTMLInputElement >(
				`input[data-wpessential-fields-field="key"][data-wpessential-fields-index="${ index }"]`
			);
			if ( keyInput ) {
				keyInput.value = nextKey;
			}
		}
		field[ key ] = target.value;
		clearValidation();
	} );

	const DONE: Record< string, string > = { publish: 'published', disable: 'disabled', lock: 'locked', unlock: 'unlocked', trash: 'moved to the Trash', restore: 'restored', delete: 'deleted permanently' };
	const lifecycle = ( action: string, ids: string[] ): void => {
		const chosen = definitions.filter( ( item ) => ids.includes( item.id ) );
		if ( ! UI || chosen.length === 0 ) {
			return;
		}
		void run( async () => {
			const changed = await UI.runLifecycle( action, chosen, {
				noun: { one: 'field group', many: 'field groups' },
				send: async ( next, definition ) => {
					if ( next === 'publish' || next === 'disable' ) {
						await post( bootstrap, bootstrap.routes.status, { id: definition.id, expected_revision: definition.revision, status: next === 'publish' ? 'published' : 'disabled' } );
						return;
					}
					if ( bootstrap.routes.lifecycle ) {
						await post( bootstrap, bootstrap.routes.lifecycle, { id: definition.id, expected_revision: definition.revision, action: next } );
					}
				},
			} );
			if ( changed > 0 ) {
				await refresh();
				setNotice( `${ changed } field group${ changed === 1 ? '' : 's' } ${ DONE[ action ] ?? 'changed' }.` );
			}
		} );
	};
	const table = document.getElementById( 'wpessential-fields-table' );
	if ( UI && table instanceof HTMLTableElement ) {
		bindListing( UI, table, {
			listingSchema: {
				schemaVersion: 1,
				id: 'field-groups',
				type: 'listing',
				itemsLabel: 'Field Groups',
				perPage: 20,
				columns: [
					{
						key: 'title',
						label: 'Title',
						visible: true,
						required: true,
						sort: 'text'
					},
					{
						key: 'key',
						label: 'Key',
						visible: true,
						sort: 'text'
					},
					{
						key: 'attached_to',
						label: 'Attached to',
						visible: true
					},
					{
						key: 'fields',
						label: 'Fields',
						visible: true,
						sort: 'number'
					},
					{
						key: 'saved_values',
						label: 'Saved values',
						visible: true,
						sort: 'number'
					},
					{
						key: 'dependencies',
						label: 'Dependencies',
						visible: true,
						sort: 'number'
					},
					{
						key: 'status',
						label: 'Status',
						visible: true,
						sort: 'text'
					},
					{
						key: 'revision',
						label: 'Revision',
						visible: true,
						sort: 'number'
					},
					{
						key: 'actions',
						label: 'Actions',
						visible: true,
						required: true
					}
				],
				filters: [
					{
						key: 'attached_to',
						type: 'select',
						label: 'Attached to',
						visible: true
					},
					{
						key: 'status',
						type: 'select',
						label: 'Status',
						visible: true
					}
				]
			},
			rowSelector: '[data-wpessential-fields-definition]',
			itemsLabel: 'Field Groups',
			views: UI.LIFECYCLE_VIEWS,
			bulk: { actions: UI.BULK_ACTIONS, run: lifecycle, idOf: ( row: HTMLTableRowElement ) => row.dataset.wpeRowId ?? '' },
			filters: [
				{ column: 2, label: 'Attached to' },
				{ column: 6, label: 'Status' },
			],
			sortable: [ { column: 0 }, { column: 1 }, { column: 3, numeric: true }, { column: 4, numeric: true }, { column: 5, numeric: true }, { column: 6 }, { column: 7, numeric: true } ],
		} );
	}

	root.addEventListener( 'click', ( event ) => {
		const target = event.target;
		if ( ! ( target instanceof HTMLButtonElement ) ) {
			return;
		}
		const rowAction = target.dataset.wpeRowAction;
		if ( rowAction ) {
			const id = target.dataset.wpeRowId ?? '';
			if ( rowAction === 'edit' ) {
				if ( bootstrap.editUrl ) {
					window.location.href = `${ bootstrap.editUrl }&definition=${ encodeURIComponent( id ) }`;
				}
				return;
			}
			lifecycle( rowAction, [ id ] );
			return;
		}
		const action = target.dataset.wpessentialFieldsAction;
		if ( ! action ) {
			return;
		}

		if ( action === 'edit-definition' ) {
			const definition = definitions.find(
				( item ) => item.id === target.dataset.wpessentialFieldsId
			);
			if ( definition && bootstrap.editUrl ) {
				window.location.href = `${ bootstrap.editUrl }&definition=${ encodeURIComponent( definition.id ) }`;
			} else if ( definition ) {
				edit( definition );
			}
			return;
		}

		if ( action === 'status-definition' ) {
			const definition = definitions.find(
				( item ) => item.id === target.dataset.wpessentialFieldsId
			);
			const status = target.dataset.wpessentialFieldsStatus;
			if ( ! definition || ! status ) {
				return;
			}
			void run( async () => {
				await post( bootstrap, bootstrap.routes.status, {
					id: definition.id,
					expected_revision: definition.revision,
					status,
				} );
				await refresh();
				reset();
				setNotice( `Field Group status changed to ${ status }.` );
			} );
			return;
		}

		const index = Number( target.dataset.wpessentialFieldsIndex ?? -1 );
		if (
			! Number.isInteger( index ) ||
			! fields[ index ] ||
			! isEditable( fields[ index ], types )
		) {
			return;
		}
		if ( action === 'remove' ) {
			fields.splice( index, 1 );
		} else if ( action === 'up' && index > 0 ) {
			const selected = fields[ index ];
			if ( ! selected ) {
				return;
			}
			fields.splice( index, 1 );
			fields.splice( index - 1, 0, selected );
		} else if ( action === 'down' && index < fields.length - 1 ) {
			const selected = fields[ index ];
			if ( ! selected ) {
				return;
			}
			fields.splice( index, 1 );
			fields.splice( index + 1, 0, selected );
		} else {
			return;
		}
		renderFields( fields, types );
		clearValidation();
	} );

	const form = document.getElementById( 'wpessential-fields-form' );
	const api = coreBuilder();
	const snapshot = (): string => JSON.stringify( [ fields, form ? Array.from(
		form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>( 'input:not([type="hidden"]):not([type="submit"]):not([role="combobox"]):not([type="search"]), select, textarea' ),
		control => control instanceof HTMLInputElement && [ 'checkbox', 'radio' ].includes( control.type )
			? control.checked : control instanceof HTMLSelectElement && control.multiple
				? Array.from( control.selectedOptions, option => option.value ) : control.value
	) : [] ] );
	const draft = form instanceof HTMLFormElement ? api?.editorSession( form, snapshot ) : undefined;
	let loadedDraft = '';
	if ( form instanceof HTMLFormElement ) {
		const validateButton = button( 'wpessential-fields-validate' );
		// Validate authored changes only. WordPress may update auxiliary form controls on submit.
		let edits = 0;
		const recordEdit = () => { edits++; };
		form.addEventListener( 'input', recordEdit );
		form.addEventListener( 'change', recordEdit );
		const versionOfDraft = () => JSON.stringify( [ edits, fields ] );
		const prepare = () => ( { data: request(), version: versionOfDraft() } );
		type Prepared = ReturnType<typeof prepare>;
		const check = async ( { data, version }: Prepared ): Promise<boolean> => {
			const report = await validate( data );
			if ( version !== versionOfDraft() ) {
				clearValidation();
				throw new Error( 'Fields changed during validation. Review the changes and try again.' );
			}
			return report.valid;
		};
		const blocked = () => setNotice( 'Field Group was not saved because validation found blocking issues.', true );
		const save = async ( { data }: Prepared ): Promise<void> => {
			const editing = current() !== undefined;
			form.inert = true;
			try {
				await post( bootstrap, bootstrap.routes.save, data );
				const message = editing ? 'Field Group updated.' : 'Field Group created.';
				if ( bootstrap.view === 'edit' && bootstrap.listUrl ) {
					draft?.close();
					window.location.href = `${ bootstrap.listUrl }&wpe_notice=${ encodeURIComponent( message ) }`;
					return;
				}
				await refresh();
				reset();
				draft?.capture();
				loadedDraft = snapshot();
				setNotice( message );
			} finally {
				form.inert = false;
			}
		};
		if ( api ) {
			mountWorkspace( api, form, 'fields', 'Field Group', [
				form.querySelector<HTMLElement>( 'button[type="submit"], input[type="submit"], .button-primary' ),
				validateButton, button( 'wpessential-fields-cancel' ),
			], {
				settings: [ select( 'wpessential-fields-status' )?.closest( 'p' ) ?? null ],
				commands: [ {
					label: 'Move group to Trash',
					confirm: 'Move the saved Field Group to the Trash? Published groups will be disabled.',
					available: () => {
						const entry = current();
						return !!entry && !!bootstrap.routes.lifecycle && !!bootstrap.listUrl && !entry.payload.locked && !entry.payload.trashed;
					},
					run: async () => {
						const entry = current();
						if ( busy || !entry || !bootstrap.routes.lifecycle || !bootstrap.listUrl ) return;
						if ( loadedDraft !== snapshot() ) throw new Error( 'Save or discard local changes before moving this group to the Trash.' );
						form.inert = true;
						try {
							const result = await post( bootstrap, bootstrap.routes.lifecycle, { id: entry.id, expected_revision: entry.revision, action: 'trash' } );
							if ( !isObject( result ) || !isDefinition( result.definition ) || result.definition.id !== entry.id || result.definition.revision !== entry.revision + 1 || !result.definition.payload.trashed ) throw new Error( 'Could not verify the change. Refresh the list.' );
							draft?.close();
							window.location.href = bootstrap.listUrl;
						} finally {
							form.inert = false;
						}
					},
				} ],
				current: () => {
					const entry = current();
					return entry ? { id: entry.id, revision: entry.revision } : null;
				},
				read: payload,
				snapshot,
				history: async before => {
					const entry = current();
					const route = bootstrap.routes.get;
					if ( !entry || !isRoute( route ) || route.type !== 'fields.get.group' ) throw new Error( 'Reopen the saved group.' );
					return post( bootstrap, route, { id: entry.id, history_before: before } );
				},
				restore: values => {
					const entry = current();
					if ( !entry || values.group_key !== entry.payload.group_key || !Array.isArray( values.fields ) || !values.fields.every( isObject ) ) {
						throw new Error( 'This revision is incompatible with the current group.' );
					}
					restored = values;
					edit( { ...entry, payload: values } );
				},
				transfer: {
					copy: values => ( { ...values, group_key: String( values.group_key ).slice( 0, 35 ) + '_copy', title: String( values.title ) + ' copy' } ),
					preview: async values => {
						if ( !Array.isArray( values.fields ) || values.trashed !== undefined || !values.group_key ) throw new Error( 'Invalid group template.' );
						const listing = await post( bootstrap, bootstrap.routes.list, {} );
						if ( !isObject( listing ) || !Array.isArray( listing.definitions ) || !listing.definitions.every( isDefinition ) ) throw new Error( 'Cannot verify group keys.' );
						if ( listing.definitions.some( item => item.payload.group_key === values.group_key ) ) throw new Error( 'Group key already exists. Choose another key.' );
						// New groups receive fresh identities from the server, including nested fields.
						const clean = ( rows: unknown[], depth: number ): JsonObject[] => rows.map( row => {
							if ( !isObject( row ) || depth > 20 ) throw new Error( 'Invalid field structure.' );
							const next = { ...row };
							delete next.uuid;
							if ( Array.isArray( next.subfields ) ) next.subfields = clean( next.subfields, depth + 1 );
							return next;
						} );
						const candidate: JsonObject = { ...values, fields: clean( values.fields, 0 ) };
						delete candidate.locked;
						const result = parseValidation( await post( bootstrap, bootstrap.routes.validate, { payload: candidate, status: 'draft' } ) );
						if ( !result?.valid ) throw new Error( result?.issues[0]?.message ?? 'Invalid group definition.' );
						return candidate;
					},
					create: values => post( bootstrap, bootstrap.routes.save, { payload: values, status: 'draft' } ),
					created: () => setNotice( 'New draft created. Open All field groups to view it. The current editor was preserved.' ),
				},
			} );
			api.bindEditorWorkflow( form, { run, prepare, validate: check, save, clear: clearValidation, blocked, validateButton } );
		} else {
			form.addEventListener( 'change', clearValidation );
			form.addEventListener( 'submit', event => {
				event.preventDefault();
				void run( async () => {
					const input = prepare();
					if ( await check( input ) ) await save( input );
					else blocked();
				} );
			} );
			validateButton?.addEventListener( 'click', () => void run( async () => { await check( prepare() ); } ) );
		}
	}
	button( 'wpessential-fields-cancel' )?.addEventListener( 'click', async () => {
		if ( busy ) return;
		const pending = snapshot();
		if ( draft ) {
			if ( !await draft.allowDiscard() ) return;
		} else if ( loadedDraft && pending !== loadedDraft ) {
			if ( ! ( UI?.confirmDiscard ? await UI.confirmDiscard() : window.confirm( 'Discard unsaved changes?' ) ) ) return;
		}
		if ( busy || pending !== snapshot() ) return;
		if ( bootstrap.view === 'edit' && bootstrap.listUrl ) {
			draft?.close();
			window.location.href = bootstrap.listUrl;
			return;
		}
		reset();
		draft?.capture();
		loadedDraft = snapshot();
	} );
	root.addEventListener( 'click', ( event ) => {
		const target = event.target instanceof HTMLElement ? event.target.closest< HTMLButtonElement >( '[data-wpessential-fields-values]' ) : null;
		const id = target?.dataset.wpessentialFieldsValues;
		const group = definitions.find( ( item ) => item.id === id );
		if ( group && bootstrap.values ) {
			void openValues( bootstrap.values, group );
		}
	} );
	button( 'wpessential-fields-refresh' )?.addEventListener( 'click', () => {
		void run( async () => {
			await refresh();
			setNotice( 'Field Groups refreshed.' );
		} );
	} );

	LIST_META = bootstrap.listMeta ?? {};
	renderFields( fields, types );
	renderDefinitions( definitions );
	if ( bootstrap.view === 'edit' && bootstrap.editId ) {
		const opened = definitions.find( ( item ) => item.id === bootstrap.editId );
		if ( opened ) {
			edit( opened );
		}
	}
	if ( form instanceof HTMLFormElement ) {
		const cancel = button( 'wpessential-fields-cancel' );
		if ( api?.mountEditor && cancel && bootstrap.view === 'edit' && bootstrap.listUrl ) {
			cancel.hidden = false;
			if ( !current() ) cancel.textContent = 'Cancel';
		}
		form.dispatchEvent( new Event( 'wpe:builder-loaded' ) );
		draft?.capture();
		loadedDraft = snapshot();
	}
	root.dataset.wpessentialEnhanced = 'ready';
	window.dispatchEvent(
		new CustomEvent( 'wpessential:admin-ready', {
			detail: { surface: 'custom-fields', payload: bootstrap },
		} )
	);
}

function boot(): void {
	const root = document.getElementById( 'wpessential-fields-root' );
	const script = document.getElementById( 'wpessential-fields-bootstrap' );
	if (
		! ( root instanceof HTMLElement ) ||
		! ( script instanceof HTMLScriptElement )
	) {
		return;
	}
	try {
		const bootstrap = parseBootstrap(
			JSON.parse( script.textContent ?? '{}' )
		);
		if ( ! bootstrap ) {
			root.dataset.wpessentialEnhanced = 'invalid-bootstrap';
			return;
		}
		bootBuilder( root, bootstrap );
	} catch {
		root.dataset.wpessentialEnhanced = 'invalid-bootstrap';
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', boot, { once: true } );
} else {
	boot();
}
