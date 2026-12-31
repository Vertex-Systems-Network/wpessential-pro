import { bindListing, coreBuilder, mountWorkspace } from './core-builder';
import {
	assertViewSettings,
	mountAdminColumnsScaffold,
	mountViewSettings,
	readColumnLayout,
	syncViewSettings,
	writeColumnLayout,
	parseAdminColumnsBootstrap,
} from './columns';
import { installSavedViewLifecycle } from './columns-lifecycle';

type JsonObject = Record< string, unknown >;
type AjaxRoute = { type: string; nonce: string };
type SaveBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { save: AjaxRoute };
};
type BrowseBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { list: AjaxRoute; get: AjaxRoute };
};
type ReadBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { read: AjaxRoute; exportCsv?: AjaxRoute };
};
type StatusBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { status: AjaxRoute };
};
type LifecycleBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { status: AjaxRoute; trash: AjaxRoute; restore: AjaxRoute; delete: AjaxRoute };
};
type WriteBootstrap = {
	ajaxUrl: string;
	ajaxAction: string;
	routes: { writeFieldValue: AjaxRoute };
};
type FieldsSourceMetadata = {
	groupRevision: number;
	fieldUuid: string;
	logicalType: string;
	postTypes: string[];
};
type AuthoredColumnSource = {
	owner: string;
	reference: string;
	format: string;
	layout?: JsonObject;
};
type BulkTarget = {
	column: PreviewColumn;
	source: AuthoredColumnSource;
	metadata: FieldsSourceMetadata;
	postType: string;
};
type PreviewColumn = {
	key: string;
	label: string;
	format: string;
	primary: boolean;
	sourceOwner: string;
};
type PreviewResult = {
	viewId: string;
	viewRevision: number;
	columns: PreviewColumn[];
	rows: Record< string, string | null >[];
	returned: number;
};
type DefinitionStatus = 'draft' | 'published' | 'disabled' | 'archived';
type DefinitionHeader = {
	id: string;
	revision: number;
	status: DefinitionStatus;
	payload: JsonObject;
};
type LoadedColumn = {
	uuid: string;
	key: string;
	label: string;
	enabled: boolean;
	source: { owner: string; reference: string };
	format: string;
	primary: boolean;
	layout?: JsonObject;
};
type LoadedPayload = {
	viewKey: string;
	name: string;
	enabled: boolean;
	target: { type: string; key: string };
	columns: LoadedColumn[];
	assignment?: JsonObject;
	layout?: JsonObject;
	visibility?: JsonObject;
	trashed?: boolean;
};
type LoadedDefinition = DefinitionHeader & { loadedPayload: LoadedPayload };
type SavedSummary = {
	id: string;
	revision: number;
	status: DefinitionStatus;
	viewKey: string;
	name: string;
	trashed: boolean;
};
type LifecycleItem = {
	id: string;
	status: string;
	revision: number;
	payload: Record< string, unknown >;
};
type SharedListTableUi = {
	enhanceTable: ( table: HTMLTableElement, options: Record< string, unknown > ) => void;
	runLifecycle: (
		action: string,
		definitions: LifecycleItem[],
		context: {
			noun: { one: string; many: string };
			send: ( action: string, definition: LifecycleItem ) => Promise< void >;
		}
	) => Promise< number >;
};
type AjaxEnvelope = {
	success: boolean;
	data?: unknown;
};
type ColumnIdentity = {
	uuid: string;
	key: string;
	primary: boolean;
	layout?: JsonObject;
};
type EditorSession = {
	editVersion: number;
	savedVersion: number;
	replacing: boolean;
	definitionId: string | null;
	revision: number | null;
	viewKey: string | null;
	status: DefinitionStatus;
	viewEnabled: boolean;
	authoredDirty: boolean;
	assignment: JsonObject | undefined;
	layout: JsonObject | undefined;
	visibility: JsonObject | undefined;
	columnIdentities: Map< number, ColumnIdentity >;
};

const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MACHINE_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const FIELD_REFERENCE_PATTERN =
	/^fields\.[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_SAVED_VIEWS = 100;
const MAX_COLUMNS = 100;
const MAX_PREVIEW_ROWS = 100;
const MAX_BULK_FIELD_ROWS = 20;
const MAX_PREVIEW_CELL_TEXT = 500;
const DEFINITION_TYPE = 'admin_columns_view';
const OWNER_SURFACE_ID = 8;
const STATUSES: DefinitionStatus[] = [
	'draft',
	'published',
	'disabled',
	'archived',
];

function isObject( value: unknown ): value is JsonObject {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

function isStatus( value: unknown ): value is DefinitionStatus {
	return (
		typeof value === 'string' &&
		STATUSES.includes( value as DefinitionStatus )
	);
}

function machineKey( value: unknown ): value is string {
	return typeof value === 'string' && MACHINE_KEY_PATTERN.test( value );
}

function boundedLabel( value: unknown ): value is string {
	return (
		typeof value === 'string' &&
		value.trim() !== '' &&
		value.trim().length <= 191
	);
}

function hasOnlyKeys( value: JsonObject, allowed: string[] ): boolean {
	return Object.keys( value ).every( ( key ) => allowed.includes( key ) );
}

function boundedObject( value: unknown, maxBytes: number ): JsonObject | null {
	if ( ! isObject( value ) ) {
		return null;
	}
	try {
		if ( JSON.stringify( value ).length > maxBytes ) {
			return null;
		}
	} catch {
		return null;
	}
	return value;
}

function isRoute( value: unknown, expectedType: string ): value is AjaxRoute {
	return (
		isObject( value ) &&
		typeof value.type === 'string' &&
		value.type === expectedType &&
		typeof value.nonce === 'string' &&
		value.nonce !== ''
	);
}

function parseSaveBootstrap( value: unknown ): SaveBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.save, 'admin-columns.save.view' )
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: { save: value.routes.save },
	};
}

function parseBrowseBootstrap( value: unknown ): BrowseBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.list, 'admin-columns.list.views' ) ||
		! isRoute( value.routes.get, 'admin-columns.get.view' )
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: {
			list: value.routes.list,
			get: value.routes.get,
		},
	};
}

function parseReadBootstrap( value: unknown ): ReadBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.read, 'admin-columns.read.rows' )
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: { read: value.routes.read, ...( isRoute( value.routes.exportCsv, 'admin-columns.export.csv' ) ? { exportCsv: value.routes.exportCsv } : {} ) },
	};
}

function parseStatusBootstrap( value: unknown ): StatusBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.status, 'admin-columns.status.view' )
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: { status: value.routes.status },
	};
}

function parseLifecycleBootstrap( value: unknown ): LifecycleBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute( value.routes.status, 'admin-columns.status.view' ) ||
		! isRoute( value.routes.trash, 'admin-columns.trash.view' ) ||
		! isRoute( value.routes.restore, 'admin-columns.restore.view' ) ||
		! isRoute( value.routes.delete, 'admin-columns.delete.view' )
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: {
			status: value.routes.status,
			trash: value.routes.trash,
			restore: value.routes.restore,
			delete: value.routes.delete,
		},
	};
}

function parseWriteBootstrap( value: unknown ): WriteBootstrap | null {
	if (
		! isObject( value ) ||
		typeof value.ajaxUrl !== 'string' ||
		value.ajaxUrl === '' ||
		typeof value.ajaxAction !== 'string' ||
		value.ajaxAction === '' ||
		! isObject( value.routes ) ||
		! isRoute(
			value.routes.writeFieldValue,
			'admin-columns.write.field-value'
		)
	) {
		return null;
	}
	return {
		ajaxUrl: value.ajaxUrl,
		ajaxAction: value.ajaxAction,
		routes: { writeFieldValue: value.routes.writeFieldValue },
	};
}

function parseFieldsSourceMetadata(
	value: unknown,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >
): Map< string, FieldsSourceMetadata > {
	const parsed = new Map< string, FieldsSourceMetadata >();
	if ( ! isObject( value ) || ! Array.isArray( value.sources ) ) {
		return parsed;
	}
	for ( const candidate of value.sources ) {
		if (
			! isObject( candidate ) ||
			candidate.owner !== 'fields' ||
			typeof candidate.reference !== 'string' ||
			! FIELD_REFERENCE_PATTERN.test( candidate.reference ) ||
			! bootstrap.sources.some(
				( source ) =>
					source.owner === 'fields' &&
					source.reference === candidate.reference
			)
		) {
			continue;
		}
		const metadata = candidate.ownerMetadata;
		if (
			! isObject( metadata ) ||
			! hasOnlyKeys( metadata, [
				'groupRevision',
				'fieldUuid',
				'logicalType',
				'storageOwner',
				'postTypes',
			] ) ||
			typeof metadata.groupRevision !== 'number' ||
			! Number.isInteger( metadata.groupRevision ) ||
			metadata.groupRevision < 1 ||
			typeof metadata.fieldUuid !== 'string' ||
			! UUID_PATTERN.test( metadata.fieldUuid ) ||
			typeof metadata.logicalType !== 'string' ||
			! /^[a-z0-9][a-z0-9_|<>.-]{0,63}$/.test( metadata.logicalType ) ||
			metadata.storageOwner !== 'native_post_meta' ||
			! Array.isArray( metadata.postTypes ) ||
			metadata.postTypes.length === 0 ||
			metadata.postTypes.length > 100 ||
			! metadata.postTypes.every(
				( postType ) =>
					typeof postType === 'string' &&
					/^[a-z0-9][a-z0-9_-]{0,19}$/.test( postType )
			) ||
			! candidate.reference.endsWith( `.${ metadata.fieldUuid }` )
		) {
			continue;
		}
		parsed.set( candidate.reference, {
			groupRevision: metadata.groupRevision,
			fieldUuid: metadata.fieldUuid,
			logicalType: metadata.logicalType,
			postTypes: Array.from( new Set( metadata.postTypes as string[] ) ),
		} );
	}
	return parsed;
}

function parseDefinitionHeader( value: unknown ): DefinitionHeader | null {
	if (
		! isObject( value ) ||
		typeof value.id !== 'string' ||
		! UUID_PATTERN.test( value.id ) ||
		value.type !== DEFINITION_TYPE ||
		value.owner_surface_id !== OWNER_SURFACE_ID ||
		typeof value.revision !== 'number' ||
		! Number.isInteger( value.revision ) ||
		value.revision < 1 ||
		! isStatus( value.status ) ||
		! isObject( value.payload )
	) {
		return null;
	}
	return {
		id: value.id,
		revision: value.revision,
		status: value.status,
		payload: value.payload,
	};
}

function parseSummary( value: unknown ): SavedSummary | null {
	const definition = parseDefinitionHeader( value );
	if ( definition === null ) {
		return null;
	}
	const viewKey = definition.payload.view_key;
	const name = definition.payload.name;
	if ( ! machineKey( viewKey ) || ! boundedLabel( name ) || ( definition.payload.trashed !== undefined && typeof definition.payload.trashed !== 'boolean' ) ) {
		return null;
	}
	return {
		id: definition.id,
		revision: definition.revision,
		status: definition.status,
		viewKey,
		name: name.trim(),
		trashed: definition.payload.trashed === true,
	};
}

function parseLoadedDefinition(
	value: unknown,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >
): LoadedDefinition | null {
	const definition = parseDefinitionHeader( value );
	if ( definition === null ) {
		return null;
	}
	const payload = definition.payload;
	if (
		! hasOnlyKeys( payload, [
			'view_key',
			'name',
			'enabled',
			'target',
			'columns',
			'assignment',
			'layout',
			'visibility',
			'trashed',
		] ) ||
		! machineKey( payload.view_key ) ||
		! boundedLabel( payload.name ) ||
		typeof payload.enabled !== 'boolean' ||
		( payload.trashed !== undefined && typeof payload.trashed !== 'boolean' ) ||
		! isObject( payload.target ) ||
		! hasOnlyKeys( payload.target, [ 'type', 'key' ] ) ||
		typeof payload.target.type !== 'string' ||
		typeof payload.target.key !== 'string' ||
		! Array.isArray( payload.columns ) ||
		payload.columns.length === 0 ||
		payload.columns.length > MAX_COLUMNS
	) {
		return null;
	}
	const payloadTarget = payload.target;
	const target = bootstrap.targets.find(
		( candidate ) =>
			candidate.type === payloadTarget.type &&
			candidate.key === payloadTarget.key
	);
	if ( ! target ) {
		return null;
	}

	const columns: LoadedColumn[] = [];
	const uuids = new Set< string >();
	const keys = new Set< string >();
	for ( const candidate of payload.columns ) {
		if (
			! isObject( candidate ) ||
			! hasOnlyKeys( candidate, [
				'uuid',
				'key',
				'label',
				'enabled',
				'source',
				'format',
				'layout',
				'primary',
			] ) ||
			typeof candidate.uuid !== 'string' ||
			! UUID_PATTERN.test( candidate.uuid ) ||
			! machineKey( candidate.key ) ||
			! boundedLabel( candidate.label ) ||
			typeof candidate.enabled !== 'boolean' ||
			! isObject( candidate.source ) ||
			! hasOnlyKeys( candidate.source, [ 'owner', 'reference' ] ) ||
			typeof candidate.source.owner !== 'string' ||
			typeof candidate.source.reference !== 'string' ||
			typeof candidate.format !== 'string' ||
			typeof candidate.primary !== 'boolean' ||
			uuids.has( candidate.uuid ) ||
			keys.has( candidate.key )
		) {
			return null;
		}
		const candidateSource = candidate.source;
		const source = bootstrap.sources.find(
			( available ) =>
				available.owner === candidateSource.owner &&
				available.reference === candidateSource.reference
		);
		if ( ! source || ! source.formats.includes( candidate.format ) ) {
			return null;
		}
		let columnLayout: JsonObject | undefined;
		if ( candidate.layout !== undefined ) {
			const parsedLayout = boundedObject( candidate.layout, 2048 );
			if ( parsedLayout === null ) {
				return null;
			}
			columnLayout = parsedLayout;
		}
		uuids.add( candidate.uuid );
		keys.add( candidate.key );
		columns.push( {
			uuid: candidate.uuid,
			key: candidate.key,
			label: candidate.label.trim(),
			enabled: candidate.enabled,
			source: {
				owner: source.owner,
				reference: source.reference,
			},
			format: candidate.format,
			primary: candidate.primary,
			...( columnLayout ? { layout: columnLayout } : {} ),
		} );
	}

	const extras: {
		assignment?: JsonObject;
		layout?: JsonObject;
		visibility?: JsonObject;
	} = {};
	for ( const key of [ 'assignment', 'layout', 'visibility' ] as const ) {
		if ( payload[ key ] === undefined ) {
			continue;
		}
		const parsed = boundedObject( payload[ key ], 8192 );
		if ( parsed === null ) {
			return null;
		}
		extras[ key ] = parsed;
	}

	return {
		...definition,
		loadedPayload: {
			viewKey: payload.view_key,
			name: payload.name.trim(),
			enabled: payload.enabled,
			target: { type: target.type, key: target.key },
			columns,
			...extras,
			...( payload.trashed === true ? { trashed: true } : {} ),
		},
	};
}

function uuidV4(): string {
	const cryptoApi = globalThis.crypto;
	if ( ! cryptoApi?.getRandomValues ) {
		throw new Error( 'Secure browser UUID generation is unavailable.' );
	}
	const bytes = new Uint8Array( 16 );
	cryptoApi.getRandomValues( bytes );
	bytes[ 6 ] = ( bytes[ 6 ]! % 16 ) + 64;
	bytes[ 8 ] = ( bytes[ 8 ]! % 64 ) + 128;
	const hex = Array.from( bytes, ( byte ) =>
		byte.toString( 16 ).padStart( 2, '0' )
	).join( '' );
	return `${ hex.slice( 0, 8 ) }-${ hex.slice( 8, 12 ) }-${ hex.slice(
		12,
		16
	) }-${ hex.slice( 16, 20 ) }-${ hex.slice( 20 ) }`;
}

function newViewKey(): string {
	return `view_${ uuidV4().replaceAll( '-', '' ).slice( 0, 24 ) }`;
}

async function postRoute(
	ajaxUrl: string,
	ajaxAction: string,
	route: AjaxRoute,
	payload: JsonObject
): Promise< unknown > {
	const body = new URLSearchParams();
	body.set( 'action', ajaxAction );
	body.set( 'type', route.type );
	body.set( 'nonce', route.nonce );
	body.set( 'payload_json', JSON.stringify( payload ) );

	const response = await fetch( ajaxUrl, {
		method: 'POST',
		credentials: 'same-origin',
		headers: {
			'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
		},
		body: body.toString(),
	} );
	const decoded: unknown = await response.json();
	if (
		! response.ok ||
		! isObject( decoded ) ||
		typeof decoded.success !== 'boolean' ||
		decoded.success !== true
	) {
		throw new Error( 'Admin Columns AJAX request failed.' );
	}
	return ( decoded as AjaxEnvelope ).data;
}

function parsePreviewResult(
	value: unknown,
	expectedViewId: string,
	expectedRevision: number,
	pageSize: number
): PreviewResult | null {
	if (
		! isObject( value ) ||
		! hasOnlyKeys( value, [
			'contract_version',
			'ok',
			'view_id',
			'view_revision',
			'columns',
			'rows',
			'returned',
			'error',
		] ) ||
		value.contract_version !== 1 ||
		value.ok !== true ||
		value.view_id !== expectedViewId ||
		value.view_revision !== expectedRevision ||
		value.error !== null ||
		! Array.isArray( value.columns ) ||
		value.columns.length === 0 ||
		value.columns.length > MAX_COLUMNS ||
		! Array.isArray( value.rows ) ||
		value.rows.length > MAX_PREVIEW_ROWS ||
		value.rows.length > pageSize ||
		typeof value.returned !== 'number' ||
		! Number.isInteger( value.returned ) ||
		value.returned !== value.rows.length
	) {
		return null;
	}

	const columns: PreviewColumn[] = [];
	const columnKeys = new Set< string >();
	for ( const candidate of value.columns ) {
		if (
			! isObject( candidate ) ||
			! hasOnlyKeys( candidate, [
				'key',
				'label',
				'format',
				'primary',
				'source_owner',
			] ) ||
			! machineKey( candidate.key ) ||
			! boundedLabel( candidate.label ) ||
			typeof candidate.format !== 'string' ||
			candidate.format === '' ||
			candidate.format.length > 64 ||
			typeof candidate.primary !== 'boolean' ||
			typeof candidate.source_owner !== 'string' ||
			! [ 'native', 'query', 'fields' ].includes(
				candidate.source_owner
			) ||
			columnKeys.has( candidate.key )
		) {
			return null;
		}
		columnKeys.add( candidate.key );
		columns.push( {
			key: candidate.key,
			label: candidate.label.trim(),
			format: candidate.format,
			primary: candidate.primary,
			sourceOwner: candidate.source_owner,
		} );
	}

	const allowedRowKeys = columns.map( ( column ) => column.key );
	const rows: Record< string, string | null >[] = [];
	for ( const candidate of value.rows ) {
		if (
			! isObject( candidate ) ||
			! hasOnlyKeys( candidate, allowedRowKeys )
		) {
			return null;
		}
		const row: Record< string, string | null > = {};
		for ( const column of columns ) {
			if (
				! Object.hasOwn( candidate, column.key )
			) {
				return null;
			}
			const cell = candidate[ column.key ];
			if ( cell === null ) {
				row[ column.key ] = null;
				continue;
			}
			if ( typeof cell === 'string' ) {
				if ( cell.length > MAX_PREVIEW_CELL_TEXT ) {
					return null;
				}
				row[ column.key ] = cell;
				continue;
			}
			if ( typeof cell === 'number' && Number.isFinite( cell ) ) {
				row[ column.key ] = String( cell );
				continue;
			}
			if ( typeof cell === 'boolean' ) {
				row[ column.key ] = cell ? 'true' : 'false';
				continue;
			}
			return null;
		}
		rows.push( row );
	}

	return {
		viewId: expectedViewId,
		viewRevision: expectedRevision,
		columns,
		rows,
		returned: value.returned,
	};
}

function parseFieldWriteResult(
	value: unknown,
	expectedViewId: string,
	expectedViewRevision: number,
	expectedColumnKey: string,
	expectedSourceReference: string,
	expectedPostId: number,
	expectedPostType: string,
	metadata: FieldsSourceMetadata
): boolean {
	if (
		! isObject( value ) ||
		! hasOnlyKeys( value, [
			'contract_version',
			'view_id',
			'view_revision',
			'column_key',
			'source_owner',
			'write',
		] ) ||
		value.contract_version !== 1 ||
		value.view_id !== expectedViewId ||
		value.view_revision !== expectedViewRevision ||
		value.column_key !== expectedColumnKey ||
		value.source_owner !== 'fields' ||
		! isObject( value.write )
	) {
		return false;
	}
	const write = value.write;
	return (
		hasOnlyKeys( write, [
			'contract_version',
			'field_ref',
			'group_revision',
			'field_uuid',
			'logical_type',
			'storage_owner',
			'post_id',
			'post_type',
			'status',
			'changed',
			'value',
		] ) &&
		write.contract_version === 1 &&
		write.field_ref === expectedSourceReference &&
		write.group_revision === metadata.groupRevision &&
		write.field_uuid === metadata.fieldUuid &&
		write.logical_type === metadata.logicalType &&
		write.storage_owner === 'native_post_meta' &&
		write.post_id === expectedPostId &&
		write.post_type === expectedPostType &&
		typeof write.status === 'string' &&
		write.status !== '' &&
		write.status.length <= 64 &&
		typeof write.changed === 'boolean' &&
		Object.hasOwn( write, 'value' )
	);
}

function failBootstrap( root: HTMLElement ): void {
	root.dataset.wpessentialEnhanced = 'invalid-bootstrap';
	root.textContent =
		'Admin Columns editor is unavailable because its bootstrap contract is invalid.';
}

function columnDraftId( card: HTMLElement ): number | null {
	const labelInput = card.querySelector(
		'input[id^="wpessential-columns-label-"]'
	);
	if ( ! ( labelInput instanceof HTMLInputElement ) ) {
		return null;
	}
	const match = labelInput.id.match( /-(\d+)$/ );
	if ( ! match ) {
		return null;
	}
	const id = Number.parseInt( match[ 1 ]!, 10 );
	return Number.isInteger( id ) && id > 0 ? id : null;
}

function authoredSourceByColumnKey(
	root: HTMLElement,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >,
	session: EditorSession
): Map< string, AuthoredColumnSource > | null {
	if ( session.authoredDirty ) {
		return null;
	}
	const sources = new Map< string, AuthoredColumnSource >();
	for ( const card of root.querySelectorAll< HTMLElement >(
		'.wpessential-columns__column'
	) ) {
		const draftId = columnDraftId( card );
		const sourceSelect = card.querySelector(
			'select[id^="wpessential-columns-source-"]'
		);
		const formatSelect = card.querySelector(
			'select[id^="wpessential-columns-format-"]'
		);
		const enabled = card.querySelector(
			'input[type="checkbox"][id^="wpessential-columns-enabled-"]'
		);
		if (
			draftId === null ||
			! ( sourceSelect instanceof HTMLSelectElement ) ||
			! ( formatSelect instanceof HTMLSelectElement ) ||
			! ( enabled instanceof HTMLInputElement )
		) {
			return null;
		}
		if ( ! enabled.checked ) {
			continue;
		}
		const identity = session.columnIdentities.get( draftId );
		const source = bootstrap.sources.find(
			( candidate ) => candidate.reference === sourceSelect.value
		);
		if (
			! identity ||
			! source ||
			! source.formats.includes( formatSelect.value ) ||
			sources.has( identity.key )
		) {
			return null;
		}
		let layout: JsonObject | undefined;
		try {
			layout = readColumnLayout( card );
		} catch {
			return null;
		}
		sources.set( identity.key, {
			owner: source.owner,
			reference: source.reference,
			format: formatSelect.value,
			...( layout ? { layout } : {} ),
		} );
	}
	return sources;
}

function positivePostId( value: string | null ): number | null {
	if ( typeof value !== 'string' || ! /^[1-9][0-9]*$/.test( value ) ) {
		return null;
	}
	const parsed = Number.parseInt( value, 10 );
	return Number.isSafeInteger( parsed ) && parsed > 0 ? parsed : null;
}

function hydrateDefinition(
	root: HTMLElement,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >,
	session: EditorSession,
	definition: LoadedDefinition,
	asDraft = false
): void {
	const name = document.getElementById( 'wpessential-columns-view-name' );
	const target = document.getElementById( 'wpessential-columns-target' );
	const columnsList = root.querySelector( '.wpessential-columns__list' );
	const addColumn = columnsList?.nextElementSibling;
	if (
		! ( name instanceof HTMLInputElement ) ||
		! ( target instanceof HTMLSelectElement ) ||
		! ( columnsList instanceof HTMLElement ) ||
		! ( addColumn instanceof HTMLButtonElement )
	) {
		throw new Error( 'Admin Columns hydration surface is unavailable.' );
	}
	if (
		! bootstrap.targets.some(
			( candidate ) =>
				candidate.type === definition.loadedPayload.target.type &&
				candidate.key === definition.loadedPayload.target.key
		)
	) {
		throw new Error( 'Saved View target is unavailable.' );
	}

	while ( true ) {
		const card = columnsList.querySelector(
			'.wpessential-columns__column'
		);
		if ( ! ( card instanceof HTMLElement ) ) {
			break;
		}
		const actionButtons = card.querySelectorAll< HTMLButtonElement >(
			'.wpessential-columns__actions button'
		);
		const remove = actionButtons.item( 2 );
		if ( ! ( remove instanceof HTMLButtonElement ) ) {
			throw new Error( 'Admin Columns remove action is unavailable.' );
		}
		remove.click();
	}

	name.value = definition.loadedPayload.name;
	name.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	target.value = definition.loadedPayload.target.key;
	target.dispatchEvent( new Event( 'change', { bubbles: true } ) );

	const identities = new Map< number, ColumnIdentity >();
	for ( const column of definition.loadedPayload.columns ) {
		addColumn.click();
		const cards = columnsList.querySelectorAll< HTMLElement >(
			'.wpessential-columns__column'
		);
		const card = cards.item( cards.length - 1 );
		if ( ! ( card instanceof HTMLElement ) ) {
			throw new Error( 'Admin Columns could not add a hydration row.' );
		}
		const draftId = columnDraftId( card );
		const labelInput = card.querySelector(
			'input[id^="wpessential-columns-label-"]'
		);
		const sourceSelect = card.querySelector(
			'select[id^="wpessential-columns-source-"]'
		);
		const formatSelect = card.querySelector(
			'select[id^="wpessential-columns-format-"]'
		);
		const enabled = card.querySelector(
			'input[type="checkbox"][id^="wpessential-columns-enabled-"]'
		);
		if (
			draftId === null ||
			! ( labelInput instanceof HTMLInputElement ) ||
			! ( sourceSelect instanceof HTMLSelectElement ) ||
			! ( formatSelect instanceof HTMLSelectElement ) ||
			! ( enabled instanceof HTMLInputElement )
		) {
			throw new Error(
				'Admin Columns hydration controls are unavailable.'
			);
		}

		labelInput.value = column.label;
		labelInput.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		sourceSelect.value = column.source.reference;
		sourceSelect.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		formatSelect.value = column.format;
		formatSelect.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		enabled.checked = column.enabled;
		enabled.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		writeColumnLayout( card, column.layout );
		identities.set( draftId, {
			uuid: column.uuid,
			key: column.key,
			primary: column.primary,
			...( column.layout ? { layout: column.layout } : {} ),
		} );
	}

	session.definitionId = definition.id;
	session.revision = definition.revision;
	session.viewKey = definition.loadedPayload.viewKey;
	session.status = definition.status;
	session.viewEnabled = definition.loadedPayload.enabled;
	session.authoredDirty = asDraft;
	if ( asDraft ) session.editVersion++;
	else session.savedVersion = session.editVersion;
	session.assignment = definition.loadedPayload.assignment;
	session.layout = definition.loadedPayload.layout;
	session.visibility = definition.loadedPayload.visibility;
	session.columnIdentities = identities;
	syncViewSettings( session );
	root.dispatchEvent(
		new CustomEvent( 'wpessential:columns-session-changed' )
	);
}

function wireSave(
	root: HTMLElement,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >,
	saveBootstrap: SaveBootstrap,
	browse: BrowseBootstrap | null,
	lifecycle: LifecycleBootstrap | null,
	session: EditorSession
): void {
	const save = root.querySelector( '.button-primary' );
	const saveHelp = document.getElementById( 'wpessential-columns-save-help' );
	const status = root.querySelector( '.wpessential-columns__status' );
	if (
		! ( save instanceof HTMLButtonElement ) ||
		! ( saveHelp instanceof HTMLElement ) ||
		! ( status instanceof HTMLElement )
	) {
		return;
	}

	let inFlight = false;
	const identityFor = ( draftId: number ): ColumnIdentity => {
		const existing = session.columnIdentities.get( draftId );
		if ( existing ) {
			return existing;
		}
		const generated = {
			uuid: uuidV4(),
			key: `column_${ draftId }`,
			primary: false,
		};
		session.columnIdentities.set( draftId, generated );
		return generated;
	};

	const payload = (): JsonObject => {
		const name = document.getElementById( 'wpessential-columns-view-name' );
		const targetSelect = document.getElementById(
			'wpessential-columns-target'
		);
		if (
			! ( name instanceof HTMLInputElement ) ||
			! ( targetSelect instanceof HTMLSelectElement ) ||
			name.value.trim() === ''
		) {
			throw new Error( 'Column Set name is required.' );
		}
		const target = bootstrap.targets.find(
			( candidate ) => candidate.key === targetSelect.value
		);
		if ( ! target ) {
			throw new Error( 'Selected target is unavailable.' );
		}

		const columns: JsonObject[] = [];
		for ( const card of root.querySelectorAll< HTMLElement >(
			'.wpessential-columns__column'
		) ) {
			const labelInput = card.querySelector(
				'input[id^="wpessential-columns-label-"]'
			);
			const sourceSelect = card.querySelector(
				'select[id^="wpessential-columns-source-"]'
			);
			const formatSelect = card.querySelector(
				'select[id^="wpessential-columns-format-"]'
			);
			const enabled = card.querySelector(
				'input[type="checkbox"][id^="wpessential-columns-enabled-"]'
			);
			const draftId = columnDraftId( card );
			if (
				! ( labelInput instanceof HTMLInputElement ) ||
				! ( sourceSelect instanceof HTMLSelectElement ) ||
				! ( formatSelect instanceof HTMLSelectElement ) ||
				! ( enabled instanceof HTMLInputElement ) ||
				draftId === null ||
				labelInput.value.trim() === ''
			) {
				throw new Error(
					'Every Column requires a valid authored state.'
				);
			}
			const source = bootstrap.sources.find(
				( candidate ) => candidate.reference === sourceSelect.value
			);
			if ( ! source || ! source.formats.includes( formatSelect.value ) ) {
				throw new Error( 'Column source or format is unavailable.' );
			}
			const identity = identityFor( draftId );
			const column: JsonObject = {
				uuid: identity.uuid,
				key: identity.key,
				label: labelInput.value.trim(),
				enabled: enabled.checked,
				source: {
					owner: source.owner,
					reference: source.reference,
				},
				format: formatSelect.value,
				primary: identity.primary,
			};
			const layout = readColumnLayout( card );
			if ( layout ) {
				column.layout = layout;
			}
			columns.push( column );
		}
		if ( columns.length === 0 ) {
			throw new Error( 'At least one Column is required.' );
		}
		assertViewSettings();
		session.viewKey ??= newViewKey();
		const view: JsonObject = {
			view_key: session.viewKey,
			name: name.value.trim(),
			enabled: session.viewEnabled,
			target: { type: target.type, key: target.key },
			columns,
		};
		if ( session.assignment ) {
			view.assignment = session.assignment;
		}
		if ( session.layout ) {
			view.layout = session.layout;
		}
		if ( session.visibility ) {
			view.visibility = session.visibility;
		}
		return view;
	};

	save.disabled = false;
	save.textContent = 'Save Column Set';
	const intro = root.querySelector( '.wpessential-columns__intro' );
	const note = root.querySelector( '.wpessential-columns__state-note' );
	if ( intro ) intro.textContent = 'Choose which columns appear, how they are formatted and who can use this Column Set.';
	if ( note ) note.textContent = 'Saving updates the Column Set definition. It leaves the underlying row data unchanged.';
	saveHelp.textContent =
		'Save a revision of this Column Set.';

	const persist = async (): Promise<void> => {
		if ( inFlight || session.replacing ) {
			return;
		}
		// Errors thrown while building the payload are the editor's own checks, so show their message.
		let building = true;
		try {
			const previousRevision = session.revision;
			const request: JsonObject = {
				payload: payload(),
				status: session.status,
			};
			if ( session.definitionId !== null && session.revision !== null ) {
				request.id = session.definitionId;
				request.expected_revision = session.revision;
			}

			building = false;
			const submittedVersion = session.editVersion;
			inFlight = true;
			session.replacing = true;
			save.disabled = true;
			save.textContent = 'Saving…';
			status.textContent = 'Saving revisioned Column Set definition…';
			const data = await postRoute(
				saveBootstrap.ajaxUrl,
				saveBootstrap.ajaxAction,
				saveBootstrap.routes.save,
				request
			);
			if ( ! isObject( data ) ) {
				throw new Error( 'Invalid save response.' );
			}
			const definition = parseLoadedDefinition(
				data.definition,
				bootstrap
			);
			const returnedKey = definition?.loadedPayload.viewKey;
			if (
				definition === null ||
				typeof returnedKey !== 'string' ||
				returnedKey !== session.viewKey ||
				definition.status !== session.status ||
				( session.definitionId !== null &&
					definition.id !== session.definitionId ) ||
				( previousRevision !== null &&
					definition.revision !== previousRevision + 1 )
			) {
				throw new Error( 'Invalid revisioned definition response.' );
			}
			session.definitionId = definition.id;
			session.revision = definition.revision;
			session.savedVersion = submittedVersion;
			session.authoredDirty = session.editVersion !== submittedVersion;
			root.dispatchEvent(
				new CustomEvent( 'wpessential:columns-session-changed' )
			);
			status.textContent = `Column Set saved as revision ${ session.revision }.`;
		} catch ( error ) {
			status.textContent =
				building && error instanceof Error
					? error.message
					: 'Column Set could not be saved. Review the authored values, refresh server state if needed, and retry.';
		} finally {
			inFlight = false;
			session.replacing = false;
			save.disabled = false;
			save.textContent = 'Save Column Set';
		}
	};
	const api = coreBuilder();
	const form = save.form;
	if ( !api || !form ) {
		save.addEventListener( 'click', persist );
		return;
	}
	const identity = ( key: string ) => {
		const control = document.createElement( 'input' );
		control.type = 'hidden';
		control.id = 'wpessential-columns-' + key;
		form.append( control );
		return control;
	};
	const id = identity( 'id' );
	const revision = identity( 'revision' );
	const draft = api.editorSession( form, () => String( session.editVersion ) );
	const sync = () => {
		id.value = session.definitionId ?? '';
		revision.value = String( session.revision ?? '' );
		form.dispatchEvent( new Event( 'wpe:builder-loaded' ) );
		if ( session.editVersion === session.savedVersion ) draft.capture();
	};
	save.type = 'submit';
	const parse = ( values: JsonObject, idValue: string, version: number ) => parseLoadedDefinition( {
		type: DEFINITION_TYPE, owner_surface_id: OWNER_SURFACE_ID, status: session.status,
		id: idValue, revision: version, payload: values,
	}, bootstrap );
	mountWorkspace( api, form, 'columns', 'Column Set', api.mountEditor ? [ save ] : [ save, saveHelp ], {
		settings: [ saveHelp ],
		current: () => session.definitionId && session.revision ? { id: session.definitionId, revision: session.revision } : null,
		read: payload,
		snapshot: () => String( session.editVersion ),
		history: async before => {
			if ( !browse || !session.definitionId || session.replacing ) throw new Error( 'Reopen a saved Column Set.' );
			return postRoute( browse.ajaxUrl, browse.ajaxAction, browse.routes.get, { id: session.definitionId, history_before: before } );
		},
		restore: values => {
			if ( session.replacing || !session.definitionId || !session.revision || values.view_key !== session.viewKey || values.trashed ) throw new Error( 'Cannot replace this Column Set.' );
			const restored = parse( values, session.definitionId, session.revision );
			if ( !restored ) throw new Error( 'Unsupported Column Set revision.' );
			hydrateDefinition( root, bootstrap, session, restored, true );
		},
		commands: [ {
			label: 'Cancel editing',
			available: () => true,
			run: async () => {
				if ( !session.replacing && await draft.allowDiscard() ) {
					draft.close();
					window.location.reload();
				}
			},
		}, {
			label: 'Move set to Trash',
			available: () => !!lifecycle && !!session.definitionId && !session.authoredDirty,
			confirm: 'Move this saved Column Set to the Trash?',
			run: async () => {
				if ( !lifecycle || session.replacing || session.authoredDirty || !session.definitionId || !session.revision ) return;
				session.replacing = true;
				form.inert = true;
				try {
					const result = await postRoute( lifecycle.ajaxUrl, lifecycle.ajaxAction, lifecycle.routes.trash, { id: session.definitionId, expected_revision: session.revision } );
					const entry = isObject( result ) ? parseDefinitionHeader( result.definition ) : null;
					if ( !entry || entry.id !== session.definitionId || entry.revision !== session.revision + 1 || !entry.payload.trashed ) throw new Error( 'Could not verify the change. Refresh the list.' );
					draft.close();
					window.location.reload();
				} finally {
					session.replacing = false;
					form.inert = false;
				}
			},
		}, {
			label: 'Validate Column Set',
			available: () => true,
			run: async () => {
				if ( !parse( payload(), session.definitionId ?? uuidV4(), session.revision ?? 1 ) ) throw new Error( 'Review the Column Set settings.' );
				status.textContent = 'Column Set structure is valid. Server checks run when saving.';
			},
		} ],
		transfer: {
			copy: values => ( { ...values, view_key: newViewKey(), name: String( values.name ) + ' copy' } ),
			preview: async values => {
				if ( !browse || values.trashed !== undefined || !parse( values, uuidV4(), 1 ) ) throw new Error( 'Invalid or unsupported Column Set.' );
				const listing = await postRoute( browse.ajaxUrl, browse.ajaxAction, browse.routes.list, {} );
				if ( !isObject( listing ) || !Array.isArray( listing.definitions ) ) throw new Error( 'Cannot verify Column Set keys.' );
				for ( const item of listing.definitions ) {
					const summary = parseSummary( item );
					if ( !summary || summary.viewKey === values.view_key ) throw new Error( 'Choose a unique Column Set key.' );
				}
				return values;
			},
			create: values => postRoute( saveBootstrap.ajaxUrl, saveBootstrap.ajaxAction, saveBootstrap.routes.save, { status: 'draft', payload: values } ),
			created: () => { status.textContent = 'Draft created. Reload to see it in Saved Column Sets. The current editor was preserved.'; },
		},
	} );
	root.addEventListener( 'wpessential:columns-session-changed', sync );
	sync();
	api.bindEditorWorkflow( form, {
		run: api.editorRunner( form, message => { status.textContent = message; } ),
		prepare: () => session.editVersion,
		validate: version => !session.replacing && version === session.editVersion,
		save: persist,
	} );
}

function wireBrowse(
	root: HTMLElement,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >,
	browseBootstrap: BrowseBootstrap,
	session: EditorSession,
	statusBootstrap: StatusBootstrap | null,
	lifecycleBootstrap: LifecycleBootstrap | null
): void {
	const form = root.querySelector( '.wpessential-columns__form' );
	const status = root.querySelector( '.wpessential-columns__status' );
	if (
		! ( form instanceof HTMLFormElement ) ||
		! ( status instanceof HTMLElement )
	) {
		return;
	}

	const field = document.createElement( 'section' );
	field.className = 'wpessential-columns__saved-views';
	const heading = document.createElement( 'h2' );
	heading.textContent = 'Saved Column Sets';
	const help = document.createElement( 'p' );
	help.className = 'description';
	help.textContent =
		'Open a revisioned Column Set to edit it. List search, status views, sorting, and paging use the shared WPEssential table.';
	const table = document.createElement( 'table' );
	table.id = 'wpessential-columns-saved-views';
	table.className = 'widefat striped';
	const head = table.createTHead().insertRow();
	for ( const title of [ 'Name', 'View Key', 'Status', 'Revision', 'Actions' ] ) {
		const cell = document.createElement( 'th' );
		cell.scope = 'col';
		cell.textContent = title;
		head.append( cell );
	}
	table.createTBody();
	field.append( heading, help, table );
	form.before( field );

	let summaries = new Map< string, SavedSummary >();
	let loading = false;
	const open = async ( summary: SavedSummary ): Promise< void > => {
		if ( loading || session.replacing ) {
			return;
		}
		try {
			loading = true;
			session.replacing = true;
			const requestedVersion = session.editVersion;
			if ( requestedVersion !== session.savedVersion ) {
				const ui = ( window as unknown as { wpessentialUi?: { confirmDiscard?: () => Promise<boolean> } } ).wpessentialUi;
				if ( ! ( ui?.confirmDiscard ? await ui.confirmDiscard() : window.confirm( 'Discard unsaved changes?' ) ) ) return;
			}
			status.textContent = 'Opening saved Column Set definition…';
			const data = await postRoute(
				browseBootstrap.ajaxUrl,
				browseBootstrap.ajaxAction,
				browseBootstrap.routes.get,
				{ id: summary.id }
			);
			if ( ! isObject( data ) ) {
				throw new Error( 'Invalid saved View response.' );
			}
			const definition = parseLoadedDefinition(
				data.definition,
				bootstrap
			);
			if (
				definition === null ||
				definition.id !== summary.id ||
				definition.revision < summary.revision
			) {
				throw new Error( 'Saved View response is malformed or stale.' );
			}
			if ( session.editVersion !== requestedVersion ) {
				status.textContent = 'Your draft changed while loading. Open the saved set again to replace it.';
				return;
			}
			hydrateDefinition( root, bootstrap, session, definition );
			status.textContent = `Opened ${ definition.loadedPayload.name } at revision ${ definition.revision }. The next Save is an optimistic update of this definition.`;
			const refreshed: SavedSummary = {
				id: definition.id,
				revision: definition.revision,
				status: definition.status,
				viewKey: definition.loadedPayload.viewKey,
				name: definition.loadedPayload.name,
				trashed: definition.loadedPayload.trashed === true,
			};
			summaries.set( definition.id, refreshed );
			const revisionCell = table.querySelector< HTMLElement >(
				`tr[data-wpe-view-id="${ CSS.escape( refreshed.id ) }"] [data-wpe-view-revision]`
			);
			if ( revisionCell ) revisionCell.textContent = String( refreshed.revision );
		} catch {
			status.textContent =
				'Saved Column Set could not be opened. The current authored draft was not replaced by an unvalidated response.';
		} finally {
			loading = false;
			session.replacing = false;
		}
	};
	table.addEventListener( 'click', async ( event ) => {
		const target = event.target;
		if ( ! ( target instanceof HTMLButtonElement ) ) return;
		if ( target.dataset.wpeOpenView !== undefined ) {
			const summary = summaries.get( target.dataset.wpeOpenView );
			if ( summary ) void open( summary );
			return;
		}
		const id = target.dataset.wpeStatusView;
		const summary = id ? summaries.get( id ) : undefined;
		if ( ! summary || ! statusBootstrap || loading ) return;
		const nextStatus: DefinitionStatus = summary.status === 'published' ? 'disabled' : 'published';
		try {
			loading = true;
			target.disabled = true;
			const data = await postRoute(
				statusBootstrap.ajaxUrl,
				statusBootstrap.ajaxAction,
				statusBootstrap.routes.status,
				{ id: summary.id, expected_revision: summary.revision, status: nextStatus }
			);
			const definition = isObject( data ) ? parseDefinitionHeader( data.definition ) : null;
			if (
				definition === null ||
				definition.id !== summary.id ||
				definition.revision !== summary.revision + 1 ||
				definition.status !== nextStatus ||
				definition.payload.view_key !== summary.viewKey
			) throw new Error( 'Stale or malformed status response.' );
			const refreshed = { ...summary, revision: definition.revision, status: definition.status };
			summaries.set( refreshed.id, refreshed );
			const row = table.querySelector< HTMLTableRowElement >( `tr[data-wpe-view-id="${ CSS.escape( refreshed.id ) }"]` );
			if ( row?.cells[ 2 ] ) row.cells[ 2 ].textContent = refreshed.status;
			if ( row ) row.dataset.wpeStatus = refreshed.status;
			const revision = row?.querySelector< HTMLElement >( '[data-wpe-view-revision]' );
			if ( revision ) revision.textContent = String( refreshed.revision );
			target.textContent = refreshed.status === 'published' ? 'Deactivate' : 'Activate';
			if ( session.definitionId === refreshed.id ) {
				session.revision = refreshed.revision;
				session.status = refreshed.status;
				root.dispatchEvent( new CustomEvent( 'wpessential:columns-session-changed' ) );
			}
			status.textContent = `${ refreshed.name } changed to ${ refreshed.status } at revision ${ refreshed.revision }.`;
		} catch {
			status.textContent = 'Column Set status could not be changed. Its saved revision was preserved; reopen the list and retry.';
		} finally {
			loading = false;
			target.disabled = false;
		}
	} );

	void ( async () => {
		try {
			loading = true;
			const data = await postRoute(
				browseBootstrap.ajaxUrl,
				browseBootstrap.ajaxAction,
				browseBootstrap.routes.list,
				{}
			);
			if (
				! isObject( data ) ||
				! Array.isArray( data.definitions ) ||
				data.definitions.length > MAX_SAVED_VIEWS
			) {
				throw new Error( 'Invalid saved View list.' );
			}
			const parsed = data.definitions.map( parseSummary );
			if ( parsed.some( ( item ) => item === null ) ) {
				throw new Error( 'Malformed saved View summary.' );
			}
			const valid = ( parsed as SavedSummary[] ).sort( ( left, right ) =>
				left.name.localeCompare( right.name )
			);
			summaries = new Map( valid.map( ( item ) => [ item.id, item ] ) );
			const body = table.tBodies[ 0 ];
			if ( ! body ) throw new Error( 'Saved Column Set table is unavailable.' );
			body.replaceChildren();
			for ( const item of valid ) {
				const row = body.insertRow();
				row.dataset.wpeViewId = item.id;
				for ( const [ index, value ] of [ item.name, item.viewKey, item.status ].entries() ) {
					const cell = row.insertCell();
					cell.dataset.wpeColumn = [ 'name', 'view_key', 'status' ][ index ];
					cell.textContent = value;
				}
				const revision = row.insertCell();
				revision.dataset.wpeColumn = 'revision';
				revision.dataset.wpeViewRevision = '1';
				revision.textContent = String( item.revision );
				const actions = row.insertCell();
				actions.dataset.wpeColumn = 'actions';
				const button = document.createElement( 'button' );
				button.type = 'button';
				button.className = 'button button-secondary';
				button.dataset.wpeOpenView = item.id;
				button.textContent = 'Open';
				actions.append( button );
				if ( statusBootstrap ) {
					const lifecycle = document.createElement( 'button' );
					lifecycle.type = 'button';
					lifecycle.className = 'button button-secondary';
					lifecycle.dataset.wpeStatusView = item.id;
					lifecycle.textContent = item.status === 'published' ? 'Deactivate' : 'Activate';
					actions.append( document.createTextNode( ' ' ), lifecycle );
				}
			}
			const lifecycleTableOptions = installSavedViewLifecycle( table, valid, lifecycleBootstrap, {
				announce: ( message ) => { status.textContent = message; },
				changed: ( item ) => {
					summaries.set( item.id, item );
					if ( session.definitionId === item.id ) {
						session.revision = item.revision;
						session.status = item.status as DefinitionStatus;
						root.dispatchEvent( new CustomEvent( 'wpessential:columns-session-changed' ) );
					}
				},
			} );
			const ui = ( window as unknown as { wpessentialUi?: SharedListTableUi } ).wpessentialUi;
			if ( ui ) bindListing( ui, table, {
				listingSchema: {
					schemaVersion: 1,
					id: 'column-sets',
					type: 'listing',
					itemsLabel: 'Column Sets',
					perPage: 20,
					columns: [
						{
							key: 'name',
							label: 'Name',
							visible: true,
							required: true,
							sort: 'text'
						},
						{
							key: 'view_key',
							label: 'View Key',
							visible: true,
							sort: 'text'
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
							key: 'status',
							type: 'select',
							label: 'Status',
							visible: true
						}
					]
				},
				rowSelector: 'tbody > tr[data-wpe-view-id]',
				itemsLabel: 'Column Sets',
				perPage: 20,
				bulk: lifecycleTableOptions.bulk,
				columns: [
					{ key: 'name', label: 'Name', visible: true },
					{ key: 'view_key', label: 'View Key', visible: true },
					{ key: 'status', label: 'Status', visible: true },
					{ key: 'revision', label: 'Revision', visible: true },
					{ key: 'actions', label: 'Actions', visible: true },
				],
				sortable: [ { column: 0 }, { column: 1 }, { column: 3, numeric: true } ],
				views: [
					{ key: 'all', label: 'All', match: ( row: HTMLTableRowElement ) => row.dataset.wpeTrashed !== '1' },
					...Array.from( new Set( valid.filter( ( item ) => ! item.trashed ).map( ( item ) => item.status ) ) ).map( ( value ) => ( {
						key: value,
						label: value.charAt( 0 ).toUpperCase() + value.slice( 1 ),
						match: ( row: HTMLTableRowElement ) => row.dataset.wpeTrashed !== '1' && row.dataset.wpeStatus === value,
					} ) ),
					{ key: 'trash', label: 'Trash', match: ( row: HTMLTableRowElement ) => row.dataset.wpeTrashed === '1' },
				],
			} );
			status.textContent =
				valid.length === 0
					? 'No saved Column Sets are available. The new authored draft remains usable.'
					: `${ valid.length } saved Column Set${
							valid.length === 1 ? '' : 's'
					  } available to reopen.`;
		} catch {
			status.textContent =
				'Saved Column Sets are unavailable. The new authored draft and certified Save path remain usable.';
		} finally {
			loading = false;
		}
	} )();
}

function wireLifecycle(
	root: HTMLElement,
	statusBootstrap: StatusBootstrap,
	session: EditorSession
): void {
	const section = document.createElement( 'section' );
	section.className = 'wpessential-columns__lifecycle';
	section.setAttribute(
		'aria-labelledby',
		'wpessential-columns-lifecycle-title'
	);
	const title = document.createElement( 'h2' );
	title.id = 'wpessential-columns-lifecycle-title';
	title.textContent = 'View lifecycle';
	const description = document.createElement( 'p' );
	description.textContent =
		'Lifecycle changes update only the saved canonical View definition using optimistic revision control. Row data is never mutated.';

	const label = document.createElement( 'label' );
	label.htmlFor = 'wpessential-columns-lifecycle-status';
	label.textContent = 'Lifecycle status';
	const select = document.createElement( 'select' );
	select.id = 'wpessential-columns-lifecycle-status';
	for ( const candidate of STATUSES ) {
		select.append(
			new Option(
				candidate.charAt( 0 ).toUpperCase() + candidate.slice( 1 ),
				candidate
			)
		);
	}
	const apply = document.createElement( 'button' );
	apply.type = 'button';
	apply.className = 'button';
	apply.textContent = 'Apply lifecycle status';
	const lifecycleStatus = document.createElement( 'p' );
	lifecycleStatus.id = 'wpessential-columns-lifecycle-status-message';
	lifecycleStatus.setAttribute( 'role', 'status' );
	lifecycleStatus.setAttribute( 'aria-live', 'polite' );
	section.append( title, description, label, select, apply, lifecycleStatus );
	const publishing = coreBuilder()?.mountEditor ? root.querySelector( '[data-wpe-builder-card="publishing"]' ) : null;
	( publishing ?? root ).append( section );

	let inFlight = false;
	const sync = (): void => {
		select.value = session.status;
		const saved =
			session.definitionId !== null && session.revision !== null;
		select.disabled = inFlight || ! saved;
		apply.disabled = inFlight || ! saved;
		if ( ! inFlight ) {
			lifecycleStatus.textContent = saved
				? `Current lifecycle: ${ session.status } at revision ${ session.revision }.`
				: 'Save the Column Set before changing lifecycle status.';
		}
	};
	root.addEventListener( 'wpessential:columns-session-changed', sync );
	sync();

	apply.addEventListener( 'click', async () => {
		if ( inFlight || session.replacing ) {
			return;
		}
		if (
			session.definitionId === null ||
			session.revision === null ||
			session.viewKey === null
		) {
			lifecycleStatus.textContent =
				'Lifecycle change requires a saved canonical Column Set. No request was sent.';
			return;
		}
		if ( ! isStatus( select.value ) ) {
			lifecycleStatus.textContent =
				'Selected lifecycle status is invalid.';
			return;
		}

		const requestedStatus = select.value;
		if ( requestedStatus === session.status ) {
			lifecycleStatus.textContent = `View is already ${ session.status }. No lifecycle request was sent.`;
			return;
		}
		const previousId = session.definitionId;
		const previousRevision = session.revision;
		const previousViewKey = session.viewKey;
		const previousStatus = session.status;

		try {
			inFlight = true;
			session.replacing = true;
			select.disabled = true;
			apply.disabled = true;
			lifecycleStatus.textContent = `Changing lifecycle from ${ previousStatus } to ${ requestedStatus }…`;
			const data = await postRoute(
				statusBootstrap.ajaxUrl,
				statusBootstrap.ajaxAction,
				statusBootstrap.routes.status,
				{
					id: previousId,
					expected_revision: previousRevision,
					status: requestedStatus,
				}
			);
			if ( ! isObject( data ) ) {
				throw new Error( 'Invalid lifecycle response.' );
			}
			const definition = parseDefinitionHeader( data.definition );
			const returnedViewKey = definition?.payload.view_key;
			if (
				definition === null ||
				definition.id !== previousId ||
				definition.revision !== previousRevision + 1 ||
				definition.status !== requestedStatus ||
				returnedViewKey !== previousViewKey
			) {
				throw new Error( 'Lifecycle response is malformed or stale.' );
			}
			session.revision = definition.revision;
			session.status = definition.status;
			root.dispatchEvent(
				new CustomEvent( 'wpessential:columns-session-changed' )
			);
			lifecycleStatus.textContent = `Lifecycle changed to ${ session.status } at revision ${ session.revision }. Row preview must be requested again.`;
		} catch {
			select.value = previousStatus;
			lifecycleStatus.textContent =
				'Lifecycle status could not be changed. The current saved revision and local lifecycle state were preserved.';
		} finally {
			inFlight = false;
			session.replacing = false;
			select.disabled = false;
			apply.disabled = false;
		}
	} );
}

function wirePreview(
	root: HTMLElement,
	bootstrap: NonNullable< ReturnType< typeof parseAdminColumnsBootstrap > >,
	readBootstrap: ReadBootstrap,
	writeBootstrap: WriteBootstrap | null,
	fieldsMetadata: Map< string, FieldsSourceMetadata >,
	session: EditorSession
): void {
	const status = root.querySelector( '.wpessential-columns__status' );
	if ( ! ( status instanceof HTMLElement ) ) {
		return;
	}

	const section = document.createElement( 'section' );
	section.className = 'wpessential-columns__preview';
	section.setAttribute(
		'aria-labelledby',
		'wpessential-columns-preview-title'
	);
	const title = document.createElement( 'h2' );
	title.id = 'wpessential-columns-preview-title';
	title.textContent = 'Row preview';
	const description = document.createElement( 'p' );
	description.textContent = writeBootstrap
		? 'Preview executes only the published saved View through the bounded Query path. Certified Fields cells support one-row editing and explicit bulk editing of at most 20 visible rows when the saved View contains an explicit post.id column.'
		: 'Preview is read-only and executes only the published saved View through the bounded Query path.';

	const controls = document.createElement( 'div' );
	controls.className = 'wpessential-columns__preview-controls';
	const searchLabel = document.createElement( 'label' );
	searchLabel.htmlFor = 'wpessential-columns-preview-search';
	searchLabel.textContent = 'Search preview';
	const search = document.createElement( 'input' );
	search.id = 'wpessential-columns-preview-search';
	search.type = 'search';
	search.maxLength = 200;

	const pageSizeLabel = document.createElement( 'label' );
	pageSizeLabel.htmlFor = 'wpessential-columns-preview-page-size';
	pageSizeLabel.textContent = 'Rows per page';
	const pageSize = document.createElement( 'select' );
	pageSize.id = 'wpessential-columns-preview-page-size';
	for ( const size of [ 10, 20, 50, 100 ] ) {
		pageSize.append(
			new Option( String( size ), String( size ), false, size === 20 )
		);
	}

	const preview = document.createElement( 'button' );
	preview.type = 'button';
	preview.className = 'button';
	preview.textContent = 'Preview rows';
	const previous = document.createElement( 'button' );
	previous.type = 'button';
	previous.className = 'button';
	previous.textContent = 'Previous';
	previous.disabled = true;
	const next = document.createElement( 'button' );
	next.type = 'button';
	next.className = 'button';
	next.textContent = 'Next';
	next.disabled = true;
	controls.append(
		searchLabel,
		search,
		pageSizeLabel,
		pageSize,
		preview,
		previous,
		next
	);

	const server = document.createElement( 'fieldset' );
	const heading = document.createElement( 'legend' );
	heading.textContent = 'Server query across all pages';
	const choose = ( label: string, entries: string[][] ): HTMLSelectElement => {
		const select = document.createElement( 'select' );
		select.setAttribute( 'aria-label', label );
		for ( const [ title, key ] of entries ) select.add( new Option( title, key ) );
		return select;
	};
	const filterKey = choose( 'Server filter column', [ [ 'No filter', '' ] ] );
	const operator = choose( 'Server comparison', [ [ 'Equals', 'eq' ], [ 'Not equal', 'neq' ] ] );
	const matchValue = document.createElement( 'input' );
	matchValue.maxLength = 200;
	matchValue.placeholder = 'Filter value';
	matchValue.setAttribute( 'aria-label', 'Server filter value' );
	const sortKey = choose( 'Server order column', [ [ 'Default order', '' ] ] );
	const sortDir = choose( 'Server direction', [ [ 'Ascending', 'asc' ], [ 'Descending', 'desc' ] ] );
	const allCsv = document.createElement( 'button' );
	allCsv.type = 'button';
	allCsv.className = 'button';
	allCsv.textContent = 'Export all server matches as CSV';
	allCsv.hidden = ! readBootstrap.routes.exportCsv;
	const serverControls = (): JsonObject => {
		const query: JsonObject = {};
		if ( search.value.trim() ) query.search = search.value.trim();
		if ( filterKey.value ) query.filters = [ { column_key: filterKey.value, operator: operator.value, value: filterKey.selectedOptions[ 0 ]?.dataset.numeric === 'yes' && matchValue.value.trim() ? Number( matchValue.value ) : matchValue.value } ];
		if ( sortKey.value ) query.order_by = [ { column_key: sortKey.value, direction: sortDir.value } ];
		return query;
	};
	server.append( heading, filterKey, operator, matchValue, sortKey, sortDir, allCsv );
	server.hidden = true;
	const bulkControls = document.createElement( 'fieldset' );
	bulkControls.className = 'wpessential-columns__preview-controls';
	bulkControls.hidden = true;
	const bulkLegend = document.createElement( 'legend' );
	bulkLegend.textContent = 'Bulk Fields edit';
	const bulkColumnLabel = document.createElement( 'label' );
	bulkColumnLabel.htmlFor = 'wpessential-columns-bulk-field';
	bulkColumnLabel.textContent = 'Fields column';
	const bulkColumn = document.createElement( 'select' );
	bulkColumn.id = 'wpessential-columns-bulk-field';
	bulkColumn.append( new Option( 'Choose Fields column', '' ) );
	const bulkValueLabel = document.createElement( 'label' );
	bulkValueLabel.htmlFor = 'wpessential-columns-bulk-value';
	bulkValueLabel.textContent = 'New value';
	const bulkValueHost = document.createElement( 'span' );
	const bulkApply = document.createElement( 'button' );
	bulkApply.type = 'button';
	bulkApply.className = 'button';
	bulkApply.textContent = 'Apply to selected rows';
	bulkApply.disabled = true;
	bulkControls.append(
		bulkLegend,
		bulkColumnLabel,
		bulkColumn,
		bulkValueLabel,
		bulkValueHost,
		bulkApply
	);

	const previewStatus = document.createElement( 'p' );
	previewStatus.id = 'wpessential-columns-preview-status';
	previewStatus.setAttribute( 'role', 'status' );
	previewStatus.setAttribute( 'aria-live', 'polite' );
	previewStatus.textContent =
		'Save or open a published, enabled Column Set, then choose Preview rows.';

	const table = document.createElement( 'table' );
	table.className = 'widefat fixed striped';
	table.setAttribute( 'aria-describedby', previewStatus.id );
	table.hidden = true;
	const head = document.createElement( 'thead' );
	const body = document.createElement( 'tbody' );
	table.append( head, body );
	const presentation = document.createElement( 'details' );
	const caption = document.createElement( 'summary' );
	caption.textContent = 'Row preview display (this session only)';
	presentation.append( caption );
	const option = ( label: string, type: string ): HTMLInputElement => {
		const wrapper = document.createElement( 'label' );
		const input = document.createElement( 'input' );
		input.type = type;
		if ( type === 'text' ) input.maxLength = 60;
		wrapper.append( label + ' ', input );
		presentation.append( wrapper, document.createTextNode( ' ' ) );
		return input;
	};
	const plain = option( 'Show unformatted values', 'checkbox' );
	const shorten = option( 'Apply column character limits', 'checkbox' );
	shorten.checked = true;
	const values = new WeakMap<HTMLElement, { raw: string; limit: number; layout: JsonObject | undefined }>();
	const paint = ( node: HTMLElement ): void => {
		const value = values.get( node );
		if ( ! value ) return;
		const layout = value.layout;
		const formatted = formatPreviewValue( value.raw, layout );
		const chars = Array.from( formatted );
		const limit = shorten.checked && ! plain.checked ? value.limit : 0;
		const truncated = limit > 0 && Number.isInteger( limit ) && chars.length > limit;
		const text = truncated ? chars.slice( 0, limit ).join( '' ) + ( layout?.ellipsis !== false ? '…' : '' ) : formatted;
		const suffix = typeof layout?.suffix === 'string' ? layout.suffix : '';
		const fallback = typeof layout?.empty_fallback === 'string' ? layout.empty_fallback : '';
		node.textContent = plain.checked ? value.raw : value.raw ? text + suffix : fallback;
		if ( truncated && layout?.tooltip !== false ) node.title = formatted;
		else node.removeAttribute( 'title' );
	};
	presentation.addEventListener( 'input', () => {
		body.querySelectorAll<HTMLElement>( '[data-wpe-preview-value]' ).forEach( paint );
	} );
	const tools = document.createElement( 'fieldset' );
	tools.hidden = true;
	section.append(
		title,
		description,
		controls,
		server,
		tools,
		bulkControls,
		previewStatus,
		presentation,
		table
	);
	root.append( section );

	let offset = 0;
	let lastReturned = 0;
	let inFlight = false;
	let writeInFlight = false;
	let bulkValueControl: HTMLInputElement | HTMLSelectElement | null = null;
	const bulkRows = new Map< number, Record< string, string | null > >();
	const bulkMode = document.createElement( 'select' );
	bulkMode.setAttribute( 'aria-label', 'Bulk numeric operation' );
	bulkMode.append( new Option( 'Set value', 'set' ), new Option( 'Add to preview values', 'add' ), new Option( 'Subtract from preview values', 'subtract' ), new Option( 'Multiply preview values', 'multiply' ), new Option( 'Adjust by percent', 'percent' ) );
	const selectedPostIds = new Set< number >();
	const bulkTargets = new Map< string, BulkTarget >();

	const syncBulkApply = (): void => {
		bulkApply.disabled =
			writeInFlight ||
			selectedPostIds.size === 0 ||
			selectedPostIds.size > MAX_BULK_FIELD_ROWS ||
			! bulkTargets.has( bulkColumn.value );
	};

	const renderBulkValueControl = (): void => {
		bulkValueHost.replaceChildren();
		bulkValueControl = null;
		const target = bulkTargets.get( bulkColumn.value ) ?? null;
		if ( target === null ) {
			syncBulkApply();
			return;
		}

		let control: HTMLInputElement | HTMLSelectElement;
		if ( target.source.format === 'boolean' ) {
			const select = document.createElement( 'select' );
			select.append(
				new Option( 'Choose value', '' ),
				new Option( 'True', 'true' ),
				new Option( 'False', 'false' )
			);
			control = select;
		} else {
			const input = document.createElement( 'input' );
			let inputType = 'text';
			if ( target.source.format === 'number' ) {
				inputType = 'number';
			} else if ( target.source.format === 'date' ) {
				inputType = 'date';
			}
			input.type = inputType;
			input.maxLength = MAX_PREVIEW_CELL_TEXT;
			if ( target.source.format === 'number' ) {
				input.step = 'any';
			}
			control = input;
		}
		control.id = 'wpessential-columns-bulk-value';
		control.setAttribute(
			'aria-label',
			`New ${ target.column.label } value for selected rows`
		);
		bulkMode.value = 'set';
		if ( target.source.format === 'number' ) bulkValueHost.append( bulkMode );
		bulkValueHost.append( control );
		bulkValueControl = control;
		syncBulkApply();
	};

	const readBulkValue = (
		target: BulkTarget
	): { ok: true; value: unknown } | { ok: false; message: string } => {
		const control = bulkValueControl;
		if ( control === null ) {
			return { ok: false, message: 'Choose a Fields column and value.' };
		}
		if ( target.source.format === 'boolean' ) {
			if (
				! ( control instanceof HTMLSelectElement ) ||
				! [ 'true', 'false' ].includes( control.value )
			) {
				return { ok: false, message: 'Choose a valid boolean value.' };
			}
			return { ok: true, value: control.value === 'true' };
		}
		if ( ! ( control instanceof HTMLInputElement ) ) {
			return { ok: false, message: 'Bulk value control is invalid.' };
		}
		if ( target.source.format === 'number' ) {
			if ( control.value.trim() === '' ) {
				return { ok: false, message: 'Enter a bounded numeric value.' };
			}
			const numeric = Number( control.value );
			if ( ! Number.isFinite( numeric ) ) {
				return { ok: false, message: 'Enter a finite numeric value.' };
			}
			return { ok: true, value: numeric };
		}
		if (
			target.source.format === 'date' &&
			! /^\d{4}-\d{2}-\d{2}$/.test( control.value )
		) {
			return { ok: false, message: 'Choose a valid date value.' };
		}
		if ( control.value.length > MAX_PREVIEW_CELL_TEXT ) {
			return { ok: false, message: 'Bulk value is too long.' };
		}
		return { ok: true, value: control.value };
	};

	bulkColumn.addEventListener( 'change', renderBulkValueControl );

	const resetPreview = (): void => {
		server.hidden = true;
		filterKey.length = sortKey.length = 1;
		matchValue.value = '';
		offset = 0;
		lastReturned = 0;
		previous.disabled = true;
		next.disabled = true;
		tools.hidden = true;
		tools.replaceChildren();
		head.replaceChildren();
		body.replaceChildren();
		selectedPostIds.clear();
		bulkRows.clear();
		bulkTargets.clear();
		bulkColumn.replaceChildren( new Option( 'Choose Fields column', '' ) );
		bulkColumn.disabled = false;
		bulkValueHost.replaceChildren();
		bulkValueControl = null;
		bulkControls.hidden = true;
		syncBulkApply();
		table.hidden = true;
		previewStatus.textContent =
			'Current saved View changed. Choose Preview rows to load the active saved revision.';
	};
	root.addEventListener(
		'wpessential:columns-session-changed',
		resetPreview
	);

	const render = ( result: PreviewResult ): void => {
		server.hidden = false;
		for ( const menu of [ filterKey, sortKey ] ) {
			const saved = menu.value;
			menu.length = 1;
			for ( const col of result.columns ) {
				if ( ! [ 'native', 'query' ].includes( col.sourceOwner ) ) continue;
				const opt = new Option( col.label, col.key );
				opt.dataset.numeric = col.format === 'number' ? 'yes' : 'no';
				menu.add( opt );
			}
			menu.value = saved;
		}
		allCsv.onclick = async () => {
			const route = readBootstrap.routes.exportCsv;
			const id = session.definitionId;
			const revision = session.revision;
			if ( ! route || ! id || revision === null || session.authoredDirty || inFlight || writeInFlight ) return;
			const query = serverControls();
			inFlight = true;
			server.disabled = tools.disabled = true;
			try {
				const parts: string[] = [];
				let header = '';
				for ( let start = 0; ; start += 100 ) {
					if ( start > 10000 ) throw new Error( 'Query offset limit' );
					previewStatus.textContent = 'Exporting from row ' + ( start + 1 );
					const response = await postRoute( readBootstrap.ajaxUrl, readBootstrap.ajaxAction, route, {
						view_id: id, expected_view_revision: revision, controls: query,
						scope_request: { scope: 'current_page', selected_row_ids: [], selected_columns: result.columns.map( col => col.key ), respect_filters: true, respect_sort: true },
						runtime: { page_size: 100, offset: start }
					} );
					if ( session.definitionId !== id || session.revision !== revision || session.authoredDirty || ! isObject( response ) ||
						response.contract_version !== 1 || typeof response.csv !== 'string' || response.bytes !== new Blob( [ response.csv ] ).size ) throw new Error( 'Stale or malformed CSV' );
					const csv = response.csv;
					let quoted = false;
					let end = 0;
					let records = 0;
					for ( let pos = 0; pos < csv.length; pos++ ) {
						if ( csv[ pos ] === '"' ) quoted = ! quoted;
						if ( ! quoted && csv[ pos ] === '\n' ) {
							if ( ! records ) end = pos + 1;
							records++;
						}
					}
					if ( ! start ) header = csv.slice( 0, end );
					if ( quoted || ! end || ! csv.endsWith( '\n' ) || header !== csv.slice( 0, end ) || records > 101 ) throw new Error( 'Invalid CSV page' );
					parts.push( start ? csv.slice( end ) : csv );
					if ( records < 101 ) break;
				}
				const link = document.createElement( 'a' );
				link.href = URL.createObjectURL( new Blob( parts, { type: 'text/csv;charset=utf-8' } ) );
				link.download = 'admin-columns-export.csv';
				link.click();
				window.setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );
				previewStatus.textContent = 'Server export ready. Page-only filters are excluded.';
			} catch {
				previewStatus.textContent = 'No file downloaded. Check access and saved revision, or narrow the server query below the offset limit.';
			} finally {
				inFlight = false;
				server.disabled = tools.disabled = false;
			}
		};
		tools.hidden = true;
		tools.replaceChildren();
		head.replaceChildren();
		body.replaceChildren();
		selectedPostIds.clear();
		bulkRows.clear();
		bulkTargets.clear();
		bulkColumn.replaceChildren( new Option( 'Choose Fields column', '' ) );
		bulkValueHost.replaceChildren();
		bulkValueControl = null;
		bulkControls.hidden = true;
		syncBulkApply();
		const headerRow = document.createElement( 'tr' );
		for ( const column of result.columns ) {
			const cell = document.createElement( 'th' );
			cell.scope = 'col';
			cell.textContent = column.label;
			headerRow.append( cell );
		}
		head.append( headerRow );

		const authoredSources = authoredSourceByColumnKey(
			root,
			bootstrap,
			session
		);
		const targetSelect = document.getElementById(
			'wpessential-columns-target'
		);
		const targetKey =
			targetSelect instanceof HTMLSelectElement ? targetSelect.value : '';
		const postIdKeys =
			authoredSources === null
				? []
				: Array.from( authoredSources.entries() )
						.filter(
							( [ key, source ] ) =>
								( source.owner === 'native' ||
									source.owner === 'query' ) &&
								source.reference === 'post.id' &&
								result.columns.some(
									( column ) =>
										column.key === key &&
										column.sourceOwner === source.owner
								)
						)
						.map( ( [ key ] ) => key );
		const postIdKey = postIdKeys.length === 1 ? postIdKeys[ 0 ]! : null;
		const rowPostIds = postIdKey
			? result.rows.map( ( row ) =>
					positivePostId( row[ postIdKey ] ?? null )
			  )
			: result.rows.map( () => null );
		const positiveIds = rowPostIds.filter(
			( value ): value is number => value !== null
		);
		const rowIdentityReady =
			postIdKey !== null &&
			positiveIds.length === result.rows.length &&
			new Set( positiveIds ).size === positiveIds.length;

		if (
			writeBootstrap !== null &&
			rowIdentityReady &&
			session.definitionId !== null &&
			session.revision !== null &&
			session.status === 'published' &&
			session.viewEnabled &&
			! session.authoredDirty
		) {
			for ( const column of result.columns ) {
				const source = authoredSources?.get( column.key ) ?? null;
				const metadata =
					source?.owner === 'fields'
						? fieldsMetadata.get( source.reference ) ?? null
						: null;
				const editableFormat =
					source !== null &&
					[ 'text', 'number', 'boolean', 'date' ].includes(
						source.format
					);
				if (
					column.sourceOwner === 'fields' &&
					source?.owner === 'fields' &&
					source.format === column.format &&
					metadata !== null &&
					metadata.postTypes.includes( targetKey ) &&
					editableFormat
				) {
					bulkTargets.set( column.key, {
						column,
						source,
						metadata,
						postType: targetKey,
					} );
				}
			}
		}

		if ( bulkTargets.size > 0 ) {
			const selectionHeader = document.createElement( 'th' );
			selectionHeader.scope = 'col';
			selectionHeader.textContent = 'Bulk select';
			headerRow.prepend( selectionHeader );
			for ( const target of bulkTargets.values() ) {
				bulkColumn.append(
					new Option( target.column.label, target.column.key )
				);
			}
			bulkControls.hidden = false;
		}
		renderBulkValueControl();

		for ( const [ rowIndex, row ] of result.rows.entries() ) {
			const tableRow = document.createElement( 'tr' );
			const postId = rowIdentityReady
				? rowPostIds[ rowIndex ] ?? null
				: null;
			if ( postId !== null && bulkTargets.size > 0 ) {
				bulkRows.set( postId, row );
				const selectionCell = document.createElement( 'td' );
				const checkbox = document.createElement( 'input' );
				checkbox.type = 'checkbox';
				checkbox.setAttribute(
					'aria-label',
					`Select post ${ postId } for bulk Fields edit`
				);
				checkbox.addEventListener( 'change', () => {
					if ( writeInFlight ) {
						checkbox.checked = selectedPostIds.has( postId );
						return;
					}
					if ( checkbox.checked ) {
						if ( selectedPostIds.size >= MAX_BULK_FIELD_ROWS ) {
							checkbox.checked = false;
							previewStatus.textContent = `Select at most ${ MAX_BULK_FIELD_ROWS } visible rows for one bulk Fields edit.`;
							return;
						}
						selectedPostIds.add( postId );
					} else {
						selectedPostIds.delete( postId );
					}
					syncBulkApply();
					previewStatus.textContent = `${ selectedPostIds.size } row(s) selected for bounded bulk Fields edit.`;
				} );
				selectionCell.append( checkbox );
				tableRow.append( selectionCell );
			}
			for ( const column of result.columns ) {
				const cell = document.createElement( 'td' );
				const display = document.createElement( 'span' );
				const authoredSource =
					authoredSources?.get( column.key ) ?? null;
				const fullText = row[ column.key ] ?? '';
				const maxCharacters = authoredSource?.layout?.max_characters;
				display.dataset.wpePreviewValue = '';
				values.set( display, { raw: fullText, layout: authoredSource?.layout, limit: typeof maxCharacters === 'number' ? maxCharacters : 0 } );
				paint( display );
				cell.append( display );

				const metadata =
					authoredSource?.owner === 'fields'
						? fieldsMetadata.get( authoredSource.reference ) ?? null
						: null;
				const editableFormat =
					authoredSource !== null &&
					[ 'text', 'number', 'boolean', 'date' ].includes(
						authoredSource.format
					);
				const canEdit =
					writeBootstrap !== null &&
					postId !== null &&
					session.definitionId !== null &&
					session.revision !== null &&
					session.status === 'published' &&
					session.viewEnabled &&
					! session.authoredDirty &&
					column.sourceOwner === 'fields' &&
					authoredSource?.owner === 'fields' &&
					authoredSource.format === column.format &&
					metadata !== null &&
					metadata.postTypes.includes( targetKey ) &&
					editableFormat;

				if ( canEdit && authoredSource && metadata && writeBootstrap ) {
					const edit = document.createElement( 'button' );
					edit.type = 'button';
					edit.className = 'button button-small';
					edit.textContent = 'Edit';
					edit.setAttribute(
						'aria-label',
						`Edit ${ column.label } for post ${ postId }`
					);
					cell.append( document.createTextNode( ' ' ), edit );

					const restore = (): void => {
						cell.replaceChildren(
							display,
							document.createTextNode( ' ' ),
							edit
						);
					};

					edit.addEventListener( 'click', () => {
						if ( writeInFlight ) {
							return;
						}
						const current = row[ column.key ] ?? '';
						let control: HTMLInputElement | HTMLSelectElement;
						if ( authoredSource.format === 'boolean' ) {
							const select = document.createElement( 'select' );
							select.append(
								new Option( 'Choose value', '' ),
								new Option( 'True', 'true' ),
								new Option( 'False', 'false' )
							);
							select.value =
								current === 'true' || current === 'false'
									? current
									: '';
							control = select;
						} else {
							const input = document.createElement( 'input' );
							let inputType = 'text';
							if ( authoredSource.format === 'number' ) {
								inputType = 'number';
							} else if ( authoredSource.format === 'date' ) {
								inputType = 'date';
							}
							input.type = inputType;
							input.maxLength = MAX_PREVIEW_CELL_TEXT;
							if ( authoredSource.format === 'number' ) {
								input.step = 'any';
							}
							input.value =
								authoredSource.format === 'date' &&
								current !== ''
									? current.slice( 0, 10 )
									: current;
							control = input;
						}
						control.setAttribute(
							'aria-label',
							`New ${ column.label } value for post ${ postId }`
						);
						const saveValue = document.createElement( 'button' );
						saveValue.type = 'button';
						saveValue.className = 'button button-small';
						saveValue.textContent = 'Save value';
						const cancel = document.createElement( 'button' );
						cancel.type = 'button';
						cancel.className = 'button button-small';
						cancel.textContent = 'Cancel';
						cell.replaceChildren( control, saveValue, cancel );
						control.focus();
						previewStatus.textContent =
							'Editing one Fields-owned value. The owner Ability remains authoritative.';

						cancel.addEventListener( 'click', () => {
							if ( ! writeInFlight ) {
								restore();
								previewStatus.textContent =
									'Field edit cancelled. No mutation request was sent.';
							}
						} );

						saveValue.addEventListener( 'click', async () => {
							if (
								writeInFlight ||
								session.definitionId === null ||
								session.revision === null ||
								session.status !== 'published' ||
								! session.viewEnabled ||
								session.authoredDirty
							) {
								previewStatus.textContent =
									'Field edit is no longer valid for the current saved View. Re-preview before retrying.';
								return;
							}
							let value: unknown;
							if ( authoredSource.format === 'boolean' ) {
								if (
									! (
										control instanceof HTMLSelectElement
									) ||
									! [ 'true', 'false' ].includes(
										control.value
									)
								) {
									previewStatus.textContent =
										'Choose a valid boolean value.';
									return;
								}
								value = control.value === 'true';
							} else if ( authoredSource.format === 'number' ) {
								if (
									! ( control instanceof HTMLInputElement ) ||
									control.value.trim() === ''
								) {
									previewStatus.textContent =
										'Enter a bounded numeric value.';
									return;
								}
								const numeric = Number( control.value );
								if ( ! Number.isFinite( numeric ) ) {
									previewStatus.textContent =
										'Enter a finite numeric value.';
									return;
								}
								value = numeric;
							} else {
								if (
									! ( control instanceof HTMLInputElement )
								) {
									return;
								}
								if (
									authoredSource.format === 'date' &&
									! /^\d{4}-\d{2}-\d{2}$/.test(
										control.value
									)
								) {
									previewStatus.textContent =
										'Choose a valid date value.';
									return;
								}
								value = control.value;
							}

							const expectedViewId = session.definitionId;
							const expectedViewRevision = session.revision;
							try {
								writeInFlight = true;
								tools.disabled = true;
								control.disabled = true;
								saveValue.disabled = true;
								cancel.disabled = true;
								previewStatus.textContent =
									'Saving one Fields-owned value through the certified owner Ability…';
								const data = await postRoute(
									writeBootstrap.ajaxUrl,
									writeBootstrap.ajaxAction,
									writeBootstrap.routes.writeFieldValue,
									{
										view_id: expectedViewId,
										expected_view_revision:
											expectedViewRevision,
										column_key: column.key,
										post_id: postId,
										expected_group_revision:
											metadata.groupRevision,
										value,
									}
								);
								if (
									session.definitionId !== expectedViewId ||
									session.revision !== expectedViewRevision ||
									session.authoredDirty ||
									! parseFieldWriteResult(
										data,
										expectedViewId,
										expectedViewRevision,
										column.key,
										authoredSource.reference,
										postId,
										targetKey,
										metadata
									)
								) {
									throw new Error(
										'Malformed or stale Fields mutation response.'
									);
								}
								resetPreview();
								previewStatus.textContent =
									'Fields value mutation verified. Preview was invalidated; choose Preview rows to read authoritative owner state again.';
							} catch {
								restore();
								previewStatus.textContent =
									'Fields value could not be changed or the owner state is stale. The current preview was not replaced by an unvalidated response.';
							} finally {
								writeInFlight = false;
								tools.disabled = false;
							}
						} );
					} );
				}
				tableRow.append( cell );
			}
			body.append( tableRow );
		}
		const legend = document.createElement( 'legend' );
		legend.textContent = 'Filter, sort and export this preview page';
		const search = document.createElement( 'input' );
		search.type = 'search';
		search.placeholder = 'Search raw values';
		search.setAttribute( 'aria-label', search.placeholder );
		const menu = ( label: string, items: string[] ): HTMLSelectElement => {
			const select = document.createElement( 'select' );
			select.setAttribute( 'aria-label', label );
			items.forEach( ( item, index ) => { select.add( new Option( item, String( index ) ) ); } );
			return select;
		};
		const labels = result.columns.map( col => col.label );
		const field = menu( 'Filter column', [ 'All columns', ...labels ] );
		const mode = menu( 'Comparison', [ 'Contains', 'Equals', 'Starts with', 'Empty', 'Not empty' ] );
		const order = menu( 'Order by', [ 'Original order', ...labels ] );
		const direction = menu( 'Direction', [ 'Ascending', 'Descending' ] );
		const format = menu( 'Export format', [ 'CSV', 'JSON' ] );
		const output = menu( 'Export values', [ 'Raw', 'Displayed' ] );
		const count = document.createElement( 'output' );
		const download = document.createElement( 'button' );
		download.type = 'button';
		download.className = 'button';
		download.textContent = 'Export visible rows';
		tools.append( legend, field, mode, search, order, direction, format, output, download, count );
		tools.hidden = false;
		const rows = Array.from( body.rows );
		const cells = ( row: HTMLTableRowElement, displayed = false ): string[] =>
			Array.from( row.querySelectorAll<HTMLElement>( '[data-wpe-preview-value]' ), node =>
				displayed ? node.textContent ?? '' : values.get( node )?.raw ?? '' );
		const apply = (): void => {
			const needle = search.value.trim().toLowerCase();
			const sorted = rows.slice();
			const index = order.selectedIndex - 1;
			if ( index >= 0 ) {
				const collator = new Intl.Collator( undefined, { numeric: true, sensitivity: 'base' } );
				sorted.sort( ( a, b ) => {
					const x = cells( a )[ index ] ?? '';
					const y = cells( b )[ index ] ?? '';
					if ( ! x || ! y ) return Number( ! x ) - Number( ! y );
					const numeric = result.columns[ index ]?.format === 'number' && Number.isFinite( Number( x ) ) && Number.isFinite( Number( y ) );
					return ( direction.selectedIndex ? -1 : 1 ) * ( numeric ? Number( x ) - Number( y ) : collator.compare( x, y ) );
				} );
			}
			let total = 0;
			for ( const row of sorted ) {
				row.hidden = ! cells( row ).some( ( raw, i ) => {
					if ( field.selectedIndex && field.selectedIndex !== i + 1 ) return false;
					const value = raw.trim().toLowerCase();
					if ( mode.selectedIndex === 3 ) return ! value;
					if ( mode.selectedIndex === 4 ) return !! value;
					if ( ! needle ) return true;
					if ( mode.selectedIndex === 1 ) return value === needle;
					return mode.selectedIndex === 2 ? value.startsWith( needle ) : value.includes( needle );
				} );
				if ( ! row.hidden ) total++;
				body.append( row );
			}
			count.textContent = ' ' + total + ' of ' + rows.length + ' rows';
			download.disabled = total === 0;
		};
		for ( const control of [ search, field, mode, order, direction ] ) {
			control.addEventListener( 'input', () => {
				if ( selectedPostIds.size && ! writeInFlight ) {
					selectedPostIds.clear();
					body.querySelectorAll<HTMLInputElement>( 'td:first-child input[type="checkbox"][aria-label^="Select post "]' ).forEach( box => { box.checked = false; } );
					syncBulkApply();
					previewStatus.textContent = 'Selection cleared after changing the preview.';
				}
				apply();
			} );
		}
		download.addEventListener( 'click', () => {
			if ( writeInFlight || inFlight ) return;
			const data = Array.from( body.rows ).filter( row => ! row.hidden ).map( row => cells( row, output.selectedIndex === 1 ) );
			const json = format.selectedIndex === 1;
			const quote = ( value: string ): string => '"' + ( /^[\s]*[=+@-]|^[\t\r\n]/.test( value ) ? "'" : '' ) + value.replace( /"/g, '""' ) + '"';
			const content = json ? JSON.stringify( { columns: result.columns.map( col => col.key ), rows: data } ) :
				[ labels, ...data ].map( line => line.map( quote ).join( ',' ) ).join( '\r\n' );
			const link = document.createElement( 'a' );
			link.href = URL.createObjectURL( new Blob( [ content ], { type: json ? 'application/json' : 'text/csv;charset=utf-8' } ) );
			link.download = 'preview.' + ( json ? 'json' : 'csv' );
			link.click();
			window.setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );
		} );
		apply();
		table.hidden = false;
		if ( writeBootstrap !== null && ! rowIdentityReady ) {
			previewStatus.textContent =
				'Preview loaded read-only. Fields edit V1 requires exactly one explicit enabled post.id column with unique positive ids on this page.';
		}
	};

	bulkApply.addEventListener( 'click', async () => {
		if ( writeInFlight ) {
			return;
		}
		const target = bulkTargets.get( bulkColumn.value ) ?? null;
		const selectedIds = Array.from( selectedPostIds ).sort(
			( left, right ) => left - right
		);
		if (
			target === null ||
			selectedIds.length === 0 ||
			selectedIds.length > MAX_BULK_FIELD_ROWS
		) {
			previewStatus.textContent = `Choose one eligible Fields column and 1-${ MAX_BULK_FIELD_ROWS } visible rows.`;
			return;
		}
		if (
			session.definitionId === null ||
			session.revision === null ||
			session.status !== 'published' ||
			! session.viewEnabled ||
			session.authoredDirty ||
			writeBootstrap === null
		) {
			previewStatus.textContent =
				'Bulk Fields edit is no longer valid for the current saved View. Re-preview before retrying.';
			return;
		}
		const parsedValue = readBulkValue( target );
		if ( ! parsedValue.ok ) {
			previewStatus.textContent = parsedValue.message;
			return;
		}

		const changes = new Map< number, number >();
		if ( target.source.format === 'number' && bulkMode.value !== 'set' ) {
			const delta = Number( parsedValue.value ) * ( bulkMode.value === 'subtract' ? -1 : 1 );
			for ( const id of selectedIds ) {
				const raw = bulkRows.get( id )?.[ target.column.key ];
				const current = Number( raw );
				const next = bulkMode.value === 'multiply' ? current * delta :
					bulkMode.value === 'percent' ? current * ( 1 + delta / 100 ) : current + delta;
				if ( ! raw?.trim() || ! Number.isFinite( next ) || Math.abs( next ) > Number.MAX_SAFE_INTEGER ) {
					previewStatus.textContent = 'Refresh the preview and select only populated numeric cells within the safe range.';
					return;
				}
				changes.set( id, next );
			}
			if ( ! window.confirm( 'Apply these values based on the last preview? Later changes may be overwritten.\n' + Array.from( changes, ( [ id, value ] ) => '#' + id + ' → ' + value ).join( '\n' ) ) ) return;
		}
		const expectedViewId = session.definitionId;
		const expectedViewRevision = session.revision;
		let attempted = 0;
		let succeeded = 0;
		const unverifiedPostIds: number[] = [];

		try {
			writeInFlight = true;
			tools.disabled = true;
			bulkColumn.disabled = true;
			if ( bulkValueControl !== null ) {
				bulkValueControl.disabled = true;
			}
			syncBulkApply();
			previewStatus.textContent = `Applying one Fields-owned value to ${ selectedIds.length } selected row(s) through the certified owner Ability…`;

			for ( const postId of selectedIds ) {
				if (
					session.definitionId !== expectedViewId ||
					session.revision !== expectedViewRevision ||
					session.status !== 'published' ||
					! session.viewEnabled ||
					session.authoredDirty
				) {
					break;
				}

				attempted += 1;
				try {
					const data = await postRoute(
						writeBootstrap.ajaxUrl,
						writeBootstrap.ajaxAction,
						writeBootstrap.routes.writeFieldValue,
						{
							view_id: expectedViewId,
							expected_view_revision: expectedViewRevision,
							column_key: target.column.key,
							post_id: postId,
							expected_group_revision:
								target.metadata.groupRevision,
							value: changes.get( postId ) ?? parsedValue.value,
						}
					);
					if (
						session.definitionId !== expectedViewId ||
						session.revision !== expectedViewRevision ||
						session.authoredDirty ||
						! parseFieldWriteResult(
							data,
							expectedViewId,
							expectedViewRevision,
							target.column.key,
							target.source.reference,
							postId,
							target.postType,
							target.metadata
						)
					) {
						throw new Error(
							'Malformed or stale Fields mutation response.'
						);
					}
					succeeded += 1;
				} catch {
					unverifiedPostIds.push( postId );
				}
			}
		} finally {
			writeInFlight = false;
			tools.disabled = false;
			const notAttemptedIds = selectedIds.slice( attempted );
			if ( attempted > 0 ) {
				const unverifiedDetail =
					unverifiedPostIds.length > 0
						? ` Unverified post IDs: ${ unverifiedPostIds.join(
								', '
						  ) }. Refresh before retrying because the owner may have applied the attempted write.`
						: '';
				const notAttemptedDetail =
					notAttemptedIds.length > 0
						? ` Not attempted post IDs: ${ notAttemptedIds.join(
								', '
						  ) }.`
						: '';
				resetPreview();
				previewStatus.textContent =
					`Bulk Fields edit finished: ${ succeeded } verified, ${ unverifiedPostIds.length } unverified, ${ notAttemptedIds.length } not attempted.` +
					unverifiedDetail +
					notAttemptedDetail +
					' Preview was invalidated; choose Preview rows to read authoritative owner state again.';
			} else {
				bulkColumn.disabled = false;
				if ( bulkValueControl !== null ) {
					bulkValueControl.disabled = false;
				}
				syncBulkApply();
			}
		}
	} );

	const execute = async ( requestedOffset: number ): Promise< void > => {
		if ( inFlight || writeInFlight ) {
			return;
		}
		if (
			session.definitionId === null ||
			session.revision === null ||
			session.status !== 'published' ||
			! session.viewEnabled ||
			session.authoredDirty
		) {
			previewStatus.textContent = session.authoredDirty
				? 'Save the current authored changes before previewing the canonical View.'
				: 'Preview requires a published, enabled saved Column Set. No Query request was sent.';
			return;
		}

		const size = Number.parseInt( pageSize.value, 10 );
		if ( ! [ 10, 20, 50, 100 ].includes( size ) ) {
			previewStatus.textContent = 'Preview page size is invalid.';
			return;
		}
		const boundedOffset = Math.max( 0, Math.min( 10000, requestedOffset ) );
		const request: JsonObject = {
			view_id: session.definitionId,
			page_size: size,
			offset: boundedOffset,
			...serverControls(),
		};
		const term = search.value.trim();
		if ( term !== '' ) {
			request.search = term;
		}

		try {
			inFlight = true;
			preview.disabled = true;
			previous.disabled = true;
			next.disabled = true;
			previewStatus.textContent = 'Loading bounded row preview…';
			const data = await postRoute(
				readBootstrap.ajaxUrl,
				readBootstrap.ajaxAction,
				readBootstrap.routes.read,
				request
			);
			const result = parsePreviewResult(
				data,
				session.definitionId,
				session.revision,
				size
			);
			if ( result === null || session.authoredDirty ) {
				throw new Error( 'Malformed or stale preview response.' );
			}
			render( result );
			offset = boundedOffset;
			lastReturned = result.returned;
			previous.disabled = offset === 0;
			next.disabled =
				lastReturned < size || offset >= 10000 || offset + size > 10000;
			if (
				previewStatus.textContent?.startsWith(
					'Preview loaded read-only.'
				) !== true
			) {
				previewStatus.textContent = `${ result.returned } row${
					result.returned === 1 ? '' : 's'
				} previewed from revision ${
					result.viewRevision
				}. Row data was not mutated.`;
			}
		} catch {
			previewStatus.textContent =
				'Row preview is unavailable or stale. No unvalidated response replaced the current preview.';
		} finally {
			inFlight = false;
			preview.disabled = false;
		}
	};

	preview.addEventListener( 'click', () => {
		void execute( 0 );
	} );
	search.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Enter' ) {
			event.preventDefault();
			void execute( 0 );
		}
	} );
	previous.addEventListener( 'click', () => {
		const size = Number.parseInt( pageSize.value, 10 );
		void execute( Math.max( 0, offset - size ) );
	} );
	next.addEventListener( 'click', () => {
		const size = Number.parseInt( pageSize.value, 10 );
		if ( lastReturned === size && offset < 10000 ) {
			void execute( Math.min( 10000, offset + size ) );
		}
	} );
}

function boot(): void {
	const root = document.getElementById( 'wpessential-columns-root' );
	const script = document.getElementById( 'wpessential-columns-bootstrap' );
	if (
		! ( root instanceof HTMLElement ) ||
		! ( script instanceof HTMLScriptElement )
	) {
		return;
	}

	try {
		const raw: unknown = JSON.parse( script.textContent ?? '{}' );
		const bootstrap = parseAdminColumnsBootstrap( raw );
		if ( bootstrap === null ) {
			failBootstrap( root );
			return;
		}
		mountAdminColumnsScaffold( root, bootstrap );
		const session: EditorSession = {
			editVersion: 0,
			savedVersion: 0,
			replacing: false,
			definitionId: null,
			revision: null,
			viewKey: null,
			status: 'draft',
			viewEnabled: true,
			authoredDirty: true,
			assignment: undefined,
			layout: undefined,
			visibility: undefined,
			columnIdentities: new Map(),
		};
		mountViewSettings( root, session );

		const markAuthoredDirty = (): void => {
			session.editVersion++;
			if ( ! session.authoredDirty ) {
				session.authoredDirty = true;
				root.dispatchEvent(
					new CustomEvent( 'wpessential:columns-session-changed' )
				);
			}
		};
		root.addEventListener( 'input', ( event ) => {
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				( target.id === 'wpessential-columns-view-name' ||
					target.closest( '.wpessential-columns__column' ) !== null ||
					target.closest( '.wpessential-columns__view-settings' ) !== null )
			) {
				markAuthoredDirty();
			}
		} );
		root.addEventListener( 'change', ( event ) => {
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				( target.id === 'wpessential-columns-target' ||
					target.closest( '.wpessential-columns__column' ) !== null ||
					target.closest( '.wpessential-columns__view-settings' ) !== null )
			) {
				markAuthoredDirty();
			}
		} );
		root.addEventListener( 'click', ( event ) => {
			const target = event.target;
			if ( ! ( target instanceof HTMLButtonElement ) ) {
				return;
			}
			if (
				target.closest( '.wpessential-columns__actions' ) !== null ||
				( target.textContent === 'Add Column' &&
					target.previousElementSibling?.classList.contains(
						'wpessential-columns__list'
					) === true )
			) {
				markAuthoredDirty();
			}
		} );

		const saveBootstrap = parseSaveBootstrap( raw );
		if ( saveBootstrap !== null ) {
			wireSave( root, bootstrap, saveBootstrap, parseBrowseBootstrap( raw ), parseLifecycleBootstrap( raw ), session );
		}
		const browseBootstrap = parseBrowseBootstrap( raw );
		if ( browseBootstrap !== null ) {
			wireBrowse( root, bootstrap, browseBootstrap, session, parseStatusBootstrap( raw ), parseLifecycleBootstrap( raw ) );
		}
		const statusBootstrap = parseStatusBootstrap( raw );
		if ( statusBootstrap !== null ) {
			wireLifecycle( root, statusBootstrap, session );
		}
		const readBootstrap = parseReadBootstrap( raw );
		if ( readBootstrap !== null ) {
			wirePreview(
				root,
				bootstrap,
				readBootstrap,
				parseWriteBootstrap( raw ),
				parseFieldsSourceMetadata( raw, bootstrap ),
				session
			);
		}
		window.dispatchEvent(
			new CustomEvent( 'wpessential:admin-ready', {
				detail: { surface: 'columns', payload: bootstrap },
			} )
		);
	} catch {
		failBootstrap( root );
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', boot, { once: true } );
} else {
	boot();
}

/** Format display text only. Never mutate stored values, exports or inline edits. */
export function formatPreviewValue( raw: string, layout?: JsonObject, now = Date.now() ): string {
	if ( ! layout || ! raw.trim() ) return raw;
	const style = layout.display_style;
	if ( style === 'relative_time' && /^\d{4}-\d{2}-\d{2}T/.test( raw ) ) {
		const time = Date.parse( raw );
		if ( Number.isFinite( time ) ) {
			const minutes = ( time - now ) / 60000;
			const unit = Math.abs( minutes ) < 60 ? 'minute' : Math.abs( minutes ) < 1440 ? 'hour' : 'day';
			return new Intl.RelativeTimeFormat( undefined, { numeric: 'auto' } ).format( Math.round( minutes / ( unit === 'minute' ? 1 : unit === 'hour' ? 60 : 1440 ) ), unit );
		}
	}
	const n = Number( raw );
	if ( /^-?\d+(?:\.\d+)?$/.test( raw ) && Number.isFinite( n ) ) {
		if ( style === 'percentage' ) return new Intl.NumberFormat( undefined, { style: 'percent', maximumFractionDigits: 2 } ).format( n );
		if ( style === 'currency' ) return new Intl.NumberFormat( undefined, { style: 'currency', currency: 'USD' } ).format( n );
		if ( style === 'progress' && n >= 0 && n <= 100 ) return '▰'.repeat( Math.round( n / 10 ) ) + '▱'.repeat( 10 - Math.round( n / 10 ) ) + ' ' + n + '%';
		if ( style === 'rating' && n >= 0 && n <= 5 && Number.isInteger( n ) ) return '★'.repeat( n ) + '☆'.repeat( 5 - n );
	}
	if ( typeof layout.separator === 'string' && layout.separator && raw.startsWith( '[' ) ) {
		try {
			const list: unknown = JSON.parse( raw );
			if ( Array.isArray( list ) && list.every( item => typeof item === 'string' || typeof item === 'number' ) ) return list.join( layout.separator );
		} catch { return raw; }
	}
	return raw;
}
