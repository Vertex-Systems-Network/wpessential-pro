import './relations.scss';
import { coreBuilder, mountNativeList, mountNativeWorkspace } from './core-builder';

function bootRelations(): void {
	const api = coreBuilder();
	if ( ! api ) return;
	const form = document.querySelector<HTMLFormElement>( '[aria-labelledby="wpessential-relations-editor-title"] > form' );
	const controls = form?.querySelector<HTMLElement>( 'p.submit' );
	if ( form && controls ) {
		mountNativeWorkspace( api, form, 'relations', 'Relation settings', [ controls ] );
	}
	const list = document.querySelector<HTMLTableElement>( '[aria-labelledby="wpessential-relations-list-title"] > table' );
	if ( list ) mountNativeList( list, 'relations', 'relations', [
		'title', 'key', 'cardinality', 'status', 'revision', 'connections', 'health', 'actions',
	] );
}

if ( document.readyState === 'loading' ) document.addEventListener( 'DOMContentLoaded', bootRelations, { once: true } );
else bootRelations();
