type Options = Record< string, unknown >;
type Run = ( operation: () => Promise<void> ) => Promise<void>;
interface PanelOptions {
	current: () => { id: string; revision: number } | null;
	read: () => Options;
	snapshot: () => string;
	settings?: Array<HTMLElement | null>;
	history: ( before: number ) => Promise<unknown>;
	restore: ( payload: Options ) => void;
	transfer: {
		preview: ( payload: Options ) => Promise<Options>;
		create: ( payload: Options ) => Promise<unknown>;
		created: ( id: string ) => void;
		copy: ( payload: Options ) => Options;
	};
	commands?: Array<{ label: string; run: () => Promise<void>; available: () => boolean; confirm?: string }>;
}

interface CoreBuilder {
	mountEditor?: ( form: HTMLFormElement, options: PanelOptions & {
		prefix: string; title: string; controls: Array<HTMLElement | null>;
	} ) => void;
	version: number;
	bindListing( table: HTMLTableElement, definition: Options ): void;
	bindBuilderWorkspace( form: HTMLFormElement, config: Options ): void;
	editorSession( root: HTMLElement, snapshot: () => string ): {
		capture(): void;
		close(): void;
		allowDiscard(): Promise<boolean>;
	};
	editorRunner( root: HTMLElement, notice: ( message: string ) => void ): Run;
	bindEditorWorkflow<T>( form: HTMLFormElement, workflow: {
		run: Run;
		prepare: () => T;
		validate: ( input: T ) => boolean | Promise<boolean>;
		save: ( input: T ) => Promise<void>;
		blocked?: () => void;
		clear?: () => void;
		validateButton?: HTMLElement | null;
	} ): void;
}

export function coreBuilder(): CoreBuilder | undefined {
	if ( typeof window === 'undefined' ) return undefined;
	const api = ( window as unknown as { wpessentialUi?: { builderV1?: CoreBuilder } } ).wpessentialUi?.builderV1;
	return api?.version === 1 ? api : undefined;
}

export function bindListing( ui: { enhanceTable( table: HTMLTableElement, options: Options ): void }, table: HTMLTableElement, options: Options ): void {
	const api = coreBuilder();
	if ( api ) api.bindListing( table, { schema: options.listingSchema, options } );
	else ui.enhanceTable( table, options );
}

// Move the original controls so module listeners and third-party field instances survive.
export function mountWorkspace( api: CoreBuilder, form: HTMLFormElement, prefix: string, title: string, controls: Array<HTMLElement | null>, options: PanelOptions ): void {
	if ( api.mountEditor ) {
		api.mountEditor( form, { prefix, title, controls, ...options } );
		return;
	}
	mountNativeWorkspace( api, form, prefix, title, controls );
}

// Native POST and local-only editors keep their own submission contract.
export function mountNativeWorkspace( api: CoreBuilder, form: HTMLFormElement, prefix: string, title: string, controls: Array<HTMLElement | null> ): void {
	// Compatibility for the original builderV1 shipped before mountEditor.
	if ( form.hasAttribute( 'data-wpe-builder-workspace' ) ) return;
	const actions = document.createElement( 'div' );
	actions.className = 'wpe-ui-builder__actions';
	for ( const control of controls ) {
		if ( control && form.contains( control ) ) actions.append( control );
	}
	const levels = document.createElement( 'div' );
	levels.className = 'wpe-ui-levels';
	levels.hidden = true;
	const heading = document.createElement( 'h3' );
	heading.className = 'wpe-ui-builder__section';
	heading.textContent = title;
	const grid = document.createElement( 'div' );
	grid.className = 'wpe-ui-field-grid';
	const body = document.createElement( 'div' );
	body.style.gridColumn = '1 / -1';
	body.style.minWidth = '0';
	body.append( ...Array.from( form.childNodes ) );
	grid.append( body );
	form.append( levels, heading, grid, actions );
	api.bindBuilderWorkspace( form, { prefix, basics: title } );
}

export function mountNativeList( table: HTMLTableElement, id: string, itemsLabel: string, keys: string[] ): void {
	const api = coreBuilder();
	const headers = Array.from( table.tHead?.rows[0]?.cells ?? [] );
	if ( ! api || headers.length !== keys.length || table.tBodies[0]?.rows[0]?.cells.length !== keys.length ) return;
	table.id ||= 'wpessential-' + id + '-table';
	const columns = keys.map( ( key, index ) => ( {
		key, label: headers[index]?.textContent?.trim() || 'Actions', visible: true, required: index === 0 || key === 'actions',
		...( key === 'actions' ? {} : { sort: [ 'revision', 'connections' ].includes( key ) ? 'number' : 'text' } ),
	} ) );
	const filters = columns.filter( column => [ 'cardinality', 'status' ].includes( column.key ) )
		.map( column => ( { key: column.key, label: column.label, type: 'select', visible: true } ) );
	const schema = { schemaVersion: 1, id, type: 'listing', itemsLabel, perPage: 20, columns, filters };
	for ( const row of Array.from( table.tBodies[0]?.rows ?? [] ) ) row.dataset.wpeNativeRow = '';
	api.bindListing( table, { schema, options: { listingSchema: schema, rowSelector: 'tr[data-wpe-native-row]' } } );
}
