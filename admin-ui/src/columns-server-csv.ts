export const csvRoute = 'admin-columns.export.csv';

export async function exportMatches(
	id: string, revision: number, keys: string[], query: Record<string, unknown>,
	request: ( payload: Record<string, unknown> ) => Promise<unknown>,
	current: () => boolean, progress: ( row: number ) => void
): Promise<void> {
	const parts: string[] = [];
	let header = '';
	let continuation: string | undefined;
	for ( let start = 0; ; start += 100 ) {
		progress( start + 1 );
		const response = await request( {
			view_id: id, expected_view_revision: revision, controls: query,
			scope_request: { scope: 'current_page', selected_row_ids: [], selected_columns: keys, respect_filters: true, respect_sort: true },
			runtime: { page_size: 100, offset: 0, sequence: true, continuation }
		} );
		if ( ! current() || typeof response !== 'object' || ! response || ! ( 'contract_version' in response ) || ! ( 'csv' in response ) || ! ( 'bytes' in response ) ||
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
		if ( ! ( 'continuation' in response ) || typeof response.continuation !== 'string' || ! response.continuation.startsWith( String( start + 100 ) + ':' ) ) throw new Error( 'Invalid continuation' );
		continuation = response.continuation;
	}
	const link = document.createElement( 'a' );
	link.href = URL.createObjectURL( new Blob( parts, { type: 'text/csv;charset=utf-8' } ) );
	link.download = 'admin-columns-export.csv';
	link.click();
	window.setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );
}
