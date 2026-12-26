type Options = Record< string, unknown >;
type Run = ( operation: () => Promise<void> ) => Promise<void>;
interface CoreBuilder {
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
export function mountWorkspace( api: CoreBuilder, form: HTMLFormElement, prefix: string, title: string, controls: Array<HTMLElement | null> ): void {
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
