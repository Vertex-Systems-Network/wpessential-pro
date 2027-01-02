<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use DateTimeImmutable;
use DateTimeZone;
use Throwable;
use WP_Post;
use WPEssential\Platform\Abilities\AbilityRegistry;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Contracts\DefinitionRepositoryInterface;
use WPEssential\Platform\Definitions\DefinitionStatus;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;

/**
 * Edit-screen meta box for published Field Groups placed on a post type.
 *
 * Reads and writes go through the wpessential/fields/read-value and write-value Abilities, so
 * post authorization, value normalization and the group revision check stay in one place.
 */
final class FieldPostMetaBox {

	private const NONCE  = 'wpessential_fields_meta_box';
	private const ERRORS = 'wpessential_fields_meta_box_errors_';

	/** Field types the V1 editor can show; other types stay read-only in their own owner UI. */
	private const INPUTS = [
		'text'     => 'text',
		'currency' => 'components',
		'unit' => 'components',
		'gradient' => 'components',
		'border' => 'components',
		'dimensions' => 'components',
		'spacing' => 'components',
		'box_shadow' => 'components',
		'typography' => 'components',
		'background' => 'components',
		'link' => 'components',
		'advanced_date' => 'components',
		'icon' => 'text',
		'page_link' => 'number',
		'palette' => 'textarea',
		'key_value' => 'textarea',
		'wysiwyg' => 'textarea',
		'block_editor' => 'textarea',
		'markdown' => 'textarea',
		'code_editor' => 'textarea',
		'text_list' => 'textarea',
		'oembed' => 'url',
		'media' => 'number',
		'video' => 'number',
		'post_object' => 'number',
		'posts' => 'textarea',
		'gallery' => 'textarea',
		'file_advanced' => 'textarea',
		'taxonomy' => 'number',
		'user' => 'number',
		'nav_menu' => 'text',
		'sidebar' => 'text',
		'select_advanced' => 'select',
		'combobox' => 'select',
		'autocomplete' => 'select',
		'textarea' => 'textarea',
		'number'   => 'number',
		'checkbox' => 'checkbox',
		'date'     => 'date',
		'time'     => 'time',
		'datetime' => 'datetime-local',
		'email'      => 'email',
		'phone'      => 'tel',
		'switcher'   => 'checkbox',
		'url'        => 'url',
		'color'      => 'color',
		'range'      => 'number',
		'angle'      => 'number',
		'true_false' => 'checkbox',
		// shortcut: image/file take an attachment ID, upgrade to the media modal picker later.
		'image'      => 'number',
		'file'       => 'number',
		'select'     => 'select',
		'radio'      => 'radio',
		'button_group' => 'radio',
		'checkbox_list' => 'checkbox',
		'group'      => 'group',
		'flexible_content' => 'repeater',
		'clone' => 'group',
		'image_select' => 'select',
		'hidden' => 'hidden',
		'password' => 'select',
		'relationship' => 'relation',
		'repeater'   => 'repeater',
	];

	public function __construct(
		private readonly DefinitionRepositoryInterface $definitions,
		private readonly FieldGroupPostTypeTargetCompiler $targets,
		private readonly AbilityRegistry $abilities,
		private readonly WordPressExecutionContextFactory $contexts,
	) {}

	public function register(): void {
		add_action( 'add_meta_boxes', [ $this, 'addBoxes' ], 10, 2 );
		add_action( 'save_post', [ $this, 'save' ], 10, 2 );
		add_action( 'admin_notices', [ $this, 'notices' ] );
	}

	public function addBoxes( string $postType, mixed $post = null ): void {
		$context = $post instanceof WP_Post
			? FieldLocationMatcher::postContext( (int) $post->ID, $postType, (string) $post->post_status )
			: [ 'post_type' => [ $postType ] ] + FieldLocationMatcher::currentUser();
		foreach ( $this->groupsFor( $postType ) as $group ) {
			if ( ! FieldLocationMatcher::matches( (array) ( $group->payload['locations'] ?? [] ), $context ) ) {
				continue;
			}
			add_meta_box(
				'wpessential-fields-' . sanitize_key( $group->slug ),
				(string) ( $group->payload['title'] ?? $group->slug ),
				fn ( WP_Post $post ) => $this->render( $group, $post ),
				$postType,
				'normal',
				'default',
			);
		}
	}

	private function render( object $group, WP_Post $post ): void {
		wp_nonce_field( self::NONCE, self::NONCE );
		printf( '<input type="hidden" name="wpe_fields_revision[%s]" value="%d">', esc_attr( $group->id ), (int) $group->revision );
		echo '<table class="form-table" data-wpe-sections="All sections" role="presentation"><tbody>';
		self::renderRows(
			(array) ( $group->payload['fields'] ?? [] ),
			'wpe_fields[' . $group->id . ']',
			fn ( string $uuid ): mixed => $this->read( $group->id, $uuid, $post->ID ),
		);
		echo '</tbody></table>';
		self::printConditionsScript();
	}

	/**
	 * Table rows for every field the edit screens can show; shared by posts, terms and users.
	 *
	 * @param list<array<string,mixed>> $fields
	 * @param callable(string):mixed $valueOf Stored value by field UUID.
	 */
	public static function renderRows( array $fields, string $namePrefix, callable $valueOf ): void {
		foreach ( $fields as $field ) {
			$type = (string) ( $field['type'] ?? '' );
			$uuid = (string) ( $field['uuid'] ?? '' );
			if ( $type === 'tab' ) {
				echo '<tr data-wpe-section="' . esc_attr( (string) $field['label'] ) . '"><th colspan="2"><h3>' . esc_html( (string) $field['label'] ) . '</h3></th></tr>';
				continue;
			}
			if ( in_array( $type, [ 'heading', 'separator', 'accordion', 'message' ], true ) ) {
				$title = esc_html( (string) ( $field['label'] ?? '' ) );
				$copy = esc_html( (string) ( $field['instructions'] ?? '' ) );
				echo '<tr><td colspan="2">';
				if ( $type === 'separator' ) {
					echo '<hr>';
				} elseif ( $type === 'accordion' ) {
					echo '<details><summary>' . $title . '</summary><p>' . $copy . '</p></details>';
				} elseif ( $type === 'message' ) {
					echo '<p><strong>' . $title . '</strong> ' . $copy . '</p>';
				} else {
					echo '<h3>' . $title . '</h3><p>' . $copy . '</p>';
				}
				echo '</td></tr>';
				continue;
			}
			if ( ! isset( self::INPUTS[ $type ] ) || $uuid === '' ) {
				continue;
			}
			$id    = 'wpe-field-' . $uuid;
			$name  = $namePrefix . '[' . $uuid . ']';
			if ( $type === 'hidden' ) {
				echo '<tr style="display:none"><td colspan="2"><input type="hidden" name="' . esc_attr( $name ) . '" value="' . esc_attr( $field['settings']['fixed_value'] ?? '' ) . '"></td></tr>';
				continue;
			}
			$value = $type === 'relationship' ? null : $valueOf( $uuid );
			$conditions = FieldConditionalLogic::groups( (array) ( $field['settings'] ?? [] ) );
			$hideOnMatch = ( $field['settings']['conditional_action'] ?? 'show' ) === 'hide';
			echo '<tr data-wpe-key="' . esc_attr( (string) ( $field['key'] ?? '' ) ) . '"' . ( $conditions !== [] ? ( $hideOnMatch ? ' data-wpe-invert="1"' : '' ) . ' data-wpe-conditions="' . esc_attr( (string) wp_json_encode( $conditions ) ) . '"' : '' ) . '><th scope="row"><label for="' . esc_attr( $id ) . '">' . esc_html( (string) ( $field['label'] ?? $field['key'] ?? '' ) ) . '</label>' . self::keyBadge( (string) ( $field['key'] ?? '' ) ) . '</th><td>';
			if ( $type === 'password' ) {
				$refs = FieldValueNormalizer::secretReferences();
				if ( ! $refs || ( $value && ! isset( $refs[ $value ] ) ) ) {
					echo esc_html__( 'Reference unavailable. The saved selection is preserved.', 'wpessential' );
				} else {
					$field['settings']['choices'] = $refs;
					self::renderChoices( 'select', $field, $id, $name, $value );
				}
			} elseif ( $type === 'relationship' ) {
				if ( current_user_can( 'manage_options' ) && str_starts_with( $namePrefix, 'wpe_fields[' ) ) {
					echo '<select id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '[operation]"><option value="">Keep connections</option><option value="connect">Connect</option><option value="disconnect">Disconnect</option></select> <input type="number" min="1" aria-label="Target ID" name="' . esc_attr( $name ) . '[target]" placeholder="Target ID">';
				} else {
					echo esc_html__( 'Manage connections in Relations.', 'wpessential' );
				}
			} elseif ( $type === 'image_select' ) {
				$list = ( $field['settings']['multiple'] ?? false ) === true;
				$selected = array_map( 'strval', (array) $value );
				$control = esc_attr( $name . ( $list ? '[]' : '' ) );
				echo '<input type="hidden" name="' . $control . '" value="">';
				foreach ( self::choices( $field ) as $key => $caption ) {
					if ( ! ctype_digit( (string) $key ) || ! wp_attachment_is_image( (int) $key ) || ! current_user_can( 'read_post', (int) $key ) ) {
						continue;
					}
					echo '<label><input type="' . ( $list ? 'checkbox' : 'radio' ) . '" name="' . $control . '" value="' . esc_attr( (string) $key ) . '"' . checked( in_array( (string) $key, $selected, true ), true, false ) . '>' . wp_get_attachment_image( (int) $key, 'thumbnail' ) . esc_html( $caption ) . '</label>';
				}
			} elseif ( $type === 'wysiwyg' && function_exists( 'wp_editor' ) ) {
				wp_editor( is_string( $value ) ? $value : '', 'wpe' . str_replace( '-', '', $uuid ), [ 'textarea_name' => $name, 'textarea_rows' => 6, 'media_buttons' => false ] );
			} elseif ( $type === 'key_value' ) {
				$lines = [];
				foreach ( (array) $value as $pair ) {
					if ( is_array( $pair ) ) {
						$lines[] = (string) ( $pair['key'] ?? '' ) . '=' . (string) ( $pair['value'] ?? '' );
					}
				}
				echo '<textarea class="large-text" rows="5" placeholder="key=value" name="' . esc_attr( $name ) . '" id="' . esc_attr( $id ) . '">' . esc_textarea( implode( "\n", $lines ) ) . '</textarea>';
			} elseif ( isset( FieldValueNormalizer::COMPONENTS[ $type ] ) ) {
				foreach ( FieldValueNormalizer::COMPONENTS[ $type ] as $part => $kind ) {
					$shown = is_array( $value ) && is_scalar( $value[ $part ] ?? null ) ? (string) $value[ $part ] : '';
					$input = match ( $kind ) {
						'positive', 'number', 'weight' => 'number',
						'date', 'url' => $kind,
						default => 'text',
					};
					$hint = match ( $kind ) {
						'color' => '#336699', 'currency' => 'USD', 'style' => 'solid', 'unit' => 'px', 'weight' => '400', 'target' => '_self', default => '',
					};
					echo '<label>' . esc_html( ucfirst( $part ) ) . ' <input type="' . esc_attr( $input ) . '"' . ( $input === 'number' ? ' step="any"' : '' ) . ' name="' . esc_attr( $name . '[' . $part . ']' ) . '" placeholder="' . esc_attr( $hint ) . '" value="' . esc_attr( $shown ) . '"></label> ';
				}
			} elseif ( in_array( $type, [ 'text_list', 'palette', 'posts', 'gallery', 'file_advanced', 'taxonomy', 'user' ], true ) && ( ! in_array( $type, [ 'taxonomy', 'user' ], true ) || ( $field['settings']['multiple'] ?? false ) === true ) ) {
				$hint = in_array( $type, [ 'text_list', 'palette' ], true ) ? __( 'One value per line', 'wpessential' ) : __( 'One WordPress object ID per line', 'wpessential' );
				echo '<textarea rows="4" class="large-text" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '" placeholder="' . esc_attr( $hint ) . '">' . esc_textarea( implode( "\n", array_map( 'strval', (array) $value ) ) ) . '</textarea>';
			} elseif ( in_array( $type, [ 'textarea', 'markdown', 'code_editor', 'wysiwyg', 'block_editor' ], true ) ) {
				echo '<textarea class="large-text" rows="' . esc_attr( (string) max( 1, min( 100, (int) ( $field['settings']['rows'] ?? 4 ) ) ) ) . '" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '">' . esc_textarea( is_scalar( $value ) ? (string) $value : '' ) . '</textarea>';
			} elseif ( in_array( $type, [ 'group', 'repeater', 'flexible_content', 'clone' ], true ) ) {
				self::renderContainer( $type, $field, $id, $name, $value );
			} elseif ( in_array( $type, [ 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'checkbox_list', 'button_group' ], true ) ) {
				self::renderChoices( $type, $field, $id, $name, $value );
			} elseif ( self::INPUTS[ $type ] === 'checkbox' ) {
				echo '<input type="hidden" name="' . esc_attr( $name ) . '" value="0"><input type="checkbox" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '" value="1"' . checked( (bool) $value, true, false ) . '>';
			} else {
				$limits = '';
				if ( in_array( $type, [ 'number', 'range', 'angle', 'date' ], true ) ) {
					$settings = $field['settings'] ?? [];
					$lower = $settings[ $type === 'date' ? 'min_date' : 'min' ] ?? null;
					$upper = $settings[ $type === 'date' ? 'max_date' : 'max' ] ?? null;
					if ( is_scalar( $lower ) ) {
						$limits .= ' min="' . esc_attr( (string) $lower ) . '"';
					}
					if ( is_scalar( $upper ) ) {
						$limits .= ' max="' . esc_attr( (string) $upper ) . '"';
					}
				}
				$inputType = self::INPUTS[ $type ];
				if ( $type === 'text' && in_array( $field['settings']['input_type'] ?? '', [ 'tel', 'search' ], true ) ) {
					$inputType = $field['settings']['input_type'];
				}
				if ( $type === 'datetime' ) {
					foreach ( [ 'min', 'max' ] as $bound ) {
						$utc = $field['settings'][ $bound . '_datetime' ] ?? null;
						if ( is_string( $utc ) && $utc !== '' ) {
							$limits .= ' ' . $bound . '="' . esc_attr( self::localDateTime( $utc . ':00Z' ) ) . '"';
						}
					}
				}
				$shown = $type === 'datetime' ? self::localDateTime( $value ) : ( is_scalar( $value ) ? (string) $value : '' );
				echo '<input class="regular-text" type="' . esc_attr( $inputType ) . '" id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '" value="' . esc_attr( $shown ) . '"' . $limits . ( in_array( $type, [ 'number', 'range', 'angle' ], true ) ? ' step="' . esc_attr( (string) ( $field['settings']['step'] ?? 'any' ) ) . '"' : ( in_array( $type, [ 'image', 'file' ], true ) ? ' min="1" step="1"' : '' ) ) . '>';
			}
			if ( in_array( $type, [ 'text', 'textarea' ], true ) && isset( $field['settings']['counter_mode'] ) ) {
				$counter = $field['settings'];
				$label = $counter['counter_label'] ?? ( $counter['counter_mode'] === 'words' ? __( 'Words', 'wpessential' ) : __( 'Characters', 'wpessential' ) );
				echo '<output for="' . esc_attr( $id ) . '" data-wpe-count="' . esc_attr( $counter['counter_mode'] ) . '" data-limit="' . esc_attr( (string) ( $counter['counter_limit'] ?? '' ) ) . '" data-label="' . esc_attr( $label ) . '" data-trim="' . ( ( $counter['trim'] ?? ( $type === 'text' ) ) ? '1' : '0' ) . '"></output>';
			}
			if ( ! empty( $field['instructions'] ) && is_string( $field['instructions'] ) ) {
				echo '<p class="description">' . esc_html( $field['instructions'] ) . '</p>';
			}
			echo '</td></tr>';
		}
	}

	/** The meta key a field stores under, with a copy button; hidden or shown per user from the screen. */
	public static function keyBadge( string $key ): string {
		if ( $key === '' ) {
			return '';
		}

		return '<span class="wpe-field-key" style="display:block;margin-top:4px;font-weight:normal"><code>' . esc_html( $key ) . '</code> '
			. '<button type="button" class="button-link wpe-field-key-copy" data-key="' . esc_attr( $key ) . '" title="' . esc_attr__( 'Copy key', 'wpessential' ) . '">'
			. '<span class="dashicons dashicons-admin-page" aria-hidden="true"></span><span class="screen-reader-text">' . esc_html__( 'Copy key', 'wpessential' ) . '</span></button></span>';
	}

	private static bool $scriptPrinted = false;

	/** Shows or hides rows as values change; hidden rows are disabled so they are not submitted. */
	public static function printConditionsScript(): void {
		if ( self::$scriptPrinted ) {
			return;
		}
		self::$scriptPrinted = true;
		wp_print_inline_script_tag( <<<'JS'
(function(){
  function refresh(out){
    const input=document.getElementById(out.getAttribute('for'));
    if(!input)return;
    const text=out.dataset.trim==='1'?input.value.trim():input.value;
    const size=out.dataset.wpeCount==='words'?(text.match(/\S+/gu)||[]).length:Array.from(text).length;
    out.textContent=out.dataset.label+' '+size+(out.dataset.limit?' / '+out.dataset.limit:'');
  }
  const update=()=>document.querySelectorAll('output[data-wpe-count]').forEach(refresh);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',update);
  else update();
  document.addEventListener('input',function(event){
    const cell=event.target.closest('td');
    if(cell)cell.querySelectorAll('output[data-wpe-count]').forEach(refresh);
  });
})();
document.addEventListener('click',function(event){
  const button=event.target.closest('button[data-wpe-row-action]');
  if(!button)return;
  const box=button.closest('[data-wpe-row-prefix]');
  if(!box)return;
  const rows=()=>Array.from(box.querySelectorAll(':scope > fieldset'));
  const action=button.dataset.wpeRowAction;
  const row=button.closest('fieldset.wpessential-fields-container-row');
  const all=rows();
  const index=all.indexOf(row);
  const add=box.querySelector('[data-wpe-row-action="add"]');
  if(action==='up'&&index>0)box.insertBefore(row,all[index-1]);
  if(action==='down'&&index>=0&&index+1<all.length)box.insertBefore(all[index+1],row);
  if(action==='add'||action==='duplicate'){
    const max=Number(box.dataset.wpeMaxRows);
    if(max>=0&&all.length>=max)return;
    const source=action==='add'?all[0]:row;
    const copy=source.cloneNode(true);
    const original=source.querySelectorAll('input,textarea,select');
    copy.querySelectorAll('input,textarea,select').forEach((input,i)=>{
      if(input.type==='hidden')return;
      if(input.type==='checkbox'||input.type==='radio')input.checked=action==='duplicate'&&original[i].checked;
      else if(input.tagName==='SELECT')Array.from(input.options).forEach((opt,j)=>{opt.selected=action==='duplicate'?original[i].options[j].selected:opt.value==='';});
      else input.value=action==='duplicate'?original[i].value:'';
    });
    box.insertBefore(copy,action==='add'?add:row.nextElementSibling);
  }
  if(action==='remove'&&index>=0){
    if(all.length>1)row.remove();
    else row.querySelectorAll('input:not([type=hidden]),textarea,select').forEach(input=>{
      if(input.type==='checkbox'||input.type==='radio')input.checked=false;
      else input.value='';
    });
  }
  rows().forEach((current,n)=>{
    current.querySelector('legend').textContent=box.dataset.wpeRowLabel+' '+(n+1);
    current.querySelectorAll('[name]').forEach(el=>{
      const suffix=el.name.slice(box.dataset.wpeRowPrefix.length);
      el.name=box.dataset.wpeRowPrefix+'['+n+']'+suffix.slice(suffix.indexOf(']')+1);
    });
    current.querySelectorAll('[id],label[for]').forEach(el=>{
      const attr=el.hasAttribute('id')?'id':'for';
      const suffix=el.getAttribute(attr).slice(box.id.length+1);
      el.setAttribute(attr,box.id+'-'+n+suffix.slice(suffix.indexOf('-')));
    });
  });
  box.dispatchEvent(new Event('change',{bubbles:true}));
});
JS
		);
		// phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedScript -- tiny inline behavior for this box only.
		echo "<script>(function(){function val(row){var out=[];row.querySelectorAll('input,select,textarea').forEach(function(el){if(el.type==='hidden'&&row.querySelector('input[type=checkbox][name=\"'+el.name+'\"]'))return;if((el.type==='checkbox'||el.type==='radio')&&!el.checked)return;if(el.multiple){Array.from(el.selectedOptions).forEach(function(o){out.push(o.value)});return}out.push(el.value)});return out}function ok(rule,list){var empty=list.filter(function(v){return v!==''&&v!=='0'}).length===0;switch(rule.operator){case '==':return list.indexOf(rule.value)>-1;case '!=':return list.indexOf(rule.value)===-1;case 'empty':return empty;case 'not_empty':return !empty;case 'contains':return rule.value!==''&&list.some(function(v){return v.indexOf(rule.value)>-1});case 'not_contains':return !(rule.value!==''&&list.some(function(v){return v.indexOf(rule.value)>-1}));case 'starts_with':return rule.value!==''&&list.some(function(v){return v.indexOf(rule.value)===0});case 'ends_with':return rule.value!==''&&list.some(function(v){return v.length>=rule.value.length&&v.slice(-rule.value.length)===rule.value});case '>':return list.some(function(v){return v!==''&&!isNaN(v)&&+v>+rule.value});case '>=':return list.some(function(v){return v!==''&&!isNaN(v)&&+v>=+rule.value});case '<':return list.some(function(v){return v!==''&&!isNaN(v)&&+v<+rule.value});case '<=':return list.some(function(v){return v!==''&&!isNaN(v)&&+v<=+rule.value});case 'in':var a=rule.value.split(',').map(function(x){return x.trim()});return list.some(function(v){return a.indexOf(v)>-1});case 'not_in':var b=rule.value.split(',').map(function(x){return x.trim()});return !list.some(function(v){return b.indexOf(v)>-1});}return false}function run(box){var rows={};box.querySelectorAll('tr[data-wpe-key]').forEach(function(r){rows[r.dataset.wpeKey]=r});box.querySelectorAll('tr[data-wpe-conditions]').forEach(function(r){var groups=JSON.parse(r.dataset.wpeConditions);var show=groups.some(function(g){return g.every(function(rule){var src=rows[rule.field];return ok(rule,src&&src.style.display!=='none'?val(src):[])})});if(r.dataset.wpeInvert==='1')show=!show;r.style.display=show?'':'none';r.querySelectorAll('input,select,textarea').forEach(function(el){el.disabled=!show})})}document.querySelectorAll('.form-table').forEach(function(box){if(!box.querySelector('tr[data-wpe-conditions]'))return;run(box);box.addEventListener('change',function(){run(box)});box.addEventListener('input',function(){run(box)})})})();(function(){var L={hide:'" . esc_js( __( 'Hide field keys', 'wpessential' ) ) . "',show:'" . esc_js( __( 'Show field keys', 'wpessential' ) ) . "',copied:'" . esc_js( __( 'Copied', 'wpessential' ) ) . "'};function hidden(){try{return localStorage.getItem('wpeFieldKeys')==='hidden'}catch(e){return false}}function apply(){var h=hidden();document.querySelectorAll('.wpe-field-key').forEach(function(k){k.style.display=h?'none':'block'});document.querySelectorAll('.wpe-field-keys-toggle').forEach(function(b){b.textContent=h?L.show:L.hide;b.setAttribute('aria-pressed',h?'false':'true')})}document.querySelectorAll('.form-table').forEach(function(t){if(!t.querySelector('.wpe-field-key'))return;var b=document.createElement('button');b.type='button';b.className='button-link wpe-field-keys-toggle';b.addEventListener('click',function(){try{localStorage.setItem('wpeFieldKeys',hidden()?'shown':'hidden')}catch(e){}apply()});var p=document.createElement('p');p.style.textAlign='right';p.style.margin='0';p.appendChild(b);t.parentNode.insertBefore(p,t)});document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.wpe-field-key-copy');if(!b)return;var k=b.getAttribute('data-key');var done=function(){var s=b.querySelector('.screen-reader-text');b.title=L.copied;if(s){s.textContent=L.copied}};if(navigator.clipboard){navigator.clipboard.writeText(k).then(done)}else{var i=document.createElement('textarea');i.value=k;document.body.appendChild(i);i.select();document.execCommand('copy');i.remove();done()}});apply()})();</script>";
	}

	/**
	 * Render group and repeater inputs. Keep a blank row for no-script editing when capacity permits.
	 *
	 * @param array<string,mixed> $field
	 */
	private static function renderContainer( string $type, array $field, string $id, string $name, mixed $value ): void {
		$subfields = array_values( array_filter( (array) ( $field['subfields'] ?? [] ), static fn ( mixed $sub ): bool => is_array( $sub ) && isset( self::INPUTS[ (string) ( $sub['type'] ?? '' ) ] ) && ! isset( FieldValueNormalizer::COMPONENTS[ $sub['type'] ] ) && ! in_array( $sub['type'], [ 'group', 'repeater' ], true ) ) );
		$flexible = $type === 'flexible_content';
		$type = $flexible ? 'repeater' : ( $type === 'clone' ? 'group' : $type );
		$rows      = $type === 'group' ? [ is_array( $value ) ? $value : [] ] : array_values( array_filter( is_array( $value ) ? $value : [], 'is_array' ) );
		$settings = $field['settings'] ?? [];
		$max = $settings['max_rows'] ?? -1;
		$label = $settings['row_label'] ?? __( 'Row', 'wpessential' );
		$collapsed = $type === 'group' && ( $settings['start_collapsed'] ?? false );
		if ( $collapsed ) {
			echo '<details><summary>' . esc_html( (string) ( $field['label'] ?? $field['key'] ) ) . '</summary>';
		}
		if ( $type === 'repeater' && ( $max < 0 || count( $rows ) < $max ) ) {
			$rows[] = [];
		}
		echo '<div id="' . esc_attr( $id ) . '" class="wpessential-fields-container" data-wpe-row-prefix="' . esc_attr( $name ) . '" data-wpe-max-rows="' . esc_attr( (string) $max ) . '" data-wpe-row-label="' . esc_attr( $label ) . '">';
		foreach ( $rows as $index => $row ) {
			$rowName = $type === 'group' ? $name : $name . '[' . $index . ']';
			echo '<fieldset class="wpessential-fields-container-row" style="border:1px solid #c3c4c7;padding:8px 12px;margin:0 0 8px">';
			if ( $type === 'repeater' ) {
				$legend = $label . ' ' . ( $index + 1 );
				echo '<legend>' . esc_html( $legend ) . '</legend>';
			}
			if ( $flexible ) {
				echo '<label>Layout <select name="' . esc_attr( $rowName ) . '[_wpe_layout]"><option value="">Choose layout</option>';
				foreach ( FieldValueNormalizer::layouts( $field ) as $layout ) {
					echo '<option value="' . esc_attr( $layout ) . '"' . selected( $layout, $row['_wpe_layout'] ?? '', false ) . '>' . esc_html( $layout ) . '</option>';
				}
				echo '</select></label>';
			}
			if ( ( $settings['row_layout'] ?? '' ) === 'grid' ) {
				echo '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px">';
			}
			foreach ( $subfields as $sub ) {
				$subType = (string) $sub['type'];
				$subKey  = (string) ( $sub['key'] ?? '' );
				$subId   = $id . '-' . $index . '-' . $subKey;
				$subName = $rowName . '[' . $subKey . ']';
				$current = $row[ $subKey ] ?? null;
				echo '<p><label for="' . esc_attr( $subId ) . '">' . esc_html( (string) ( $sub['label'] ?? $subKey ) ) . '</label><br>';
				if ( self::INPUTS[ $subType ] === 'textarea' ) {
					echo '<textarea class="large-text" rows="3" id="' . esc_attr( $subId ) . '" name="' . esc_attr( $subName ) . '">' . esc_textarea( is_scalar( $current ) ? (string) $current : '' ) . '</textarea>';
				} elseif ( self::INPUTS[ $subType ] === 'checkbox' ) {
					echo '<input type="hidden" name="' . esc_attr( $subName ) . '" value="0"><input type="checkbox" id="' . esc_attr( $subId ) . '" name="' . esc_attr( $subName ) . '" value="1"' . checked( (bool) $current, true, false ) . '>';
				} elseif ( in_array( $subType, [ 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'checkbox_list', 'button_group' ], true ) ) {
					self::renderChoices( $subType, $sub, $subId, $subName, $current );
				} else {
					$shown = $subType === 'datetime' ? self::localDateTime( $current ) : ( is_scalar( $current ) ? (string) $current : '' );
					echo '<input class="regular-text" type="' . esc_attr( self::INPUTS[ $subType ] ) . '" id="' . esc_attr( $subId ) . '" name="' . esc_attr( $subName ) . '" value="' . esc_attr( $shown ) . '">';
				}
				echo '</p>';
			}
			if ( ( $settings['row_layout'] ?? '' ) === 'grid' ) {
				echo '</div>';
			}
			if ( $type === 'repeater' ) {
				$actions = [];
				if ( ! empty( $settings['allow_reorder'] ) ) {
					$actions['up'] = __( 'Move up', 'wpessential' );
					$actions['down'] = __( 'Move down', 'wpessential' );
				}
				if ( ! empty( $settings['allow_duplicate'] ) ) {
					$actions['duplicate'] = __( 'Duplicate row', 'wpessential' );
				}
				$actions['remove'] = __( 'Remove row', 'wpessential' );
				foreach ( $actions as $action => $text ) {
					echo '<button type="button" class="button" data-wpe-row-action="' . esc_attr( $action ) . '">' . esc_html( $text ) . '</button> ';
				}
			}
			echo '</fieldset>';
		}
		if ( $type === 'repeater' && $rows !== [] ) {
			echo '<button type="button" class="button" data-wpe-row-action="add">' . esc_html( $settings['button_label'] ?? __( 'Add row', 'wpessential' ) ) . '</button>';
		}
		echo '</div>';
		if ( $collapsed ) {
			echo '</details>';
		}
	}

	/** @param array<string,mixed> $field */
	private static function renderChoices( string $type, array $field, string $id, string $name, mixed $value ): void {
		$choices  = self::choices( $field );
		$multiple = in_array( $type, [ 'select', 'select_advanced', 'combobox', 'autocomplete' ], true ) && ( $field['settings']['multiple'] ?? false ) === true;
		$selected = array_map( 'strval', is_array( $value ) ? $value : ( $value === null ? [] : [ $value ] ) );
		if ( in_array( $type, [ 'checkbox_list', 'button_group' ], true ) ) {
			$list = $type === 'checkbox_list';
			$input = $list ? 'checkbox' : 'radio';
			$control = esc_attr( $name . ( $list ? '[]' : '' ) );
			echo '<fieldset id="' . esc_attr( $id ) . '"><input type="hidden" name="' . $control . '" value="">';
			foreach ( $choices as $key => $label ) {
				echo '<label' . ( $list ? '' : ' class="button"' ) . '><input type="' . esc_attr( $input ) . '" name="' . $control . '" value="' . esc_attr( (string) $key ) . '"' . checked( in_array( (string) $key, $selected, true ), true, false ) . '> ' . esc_html( $label ) . '</label>' . ( $list ? '<br>' : ' ' );
			}
			echo '</fieldset>';
			return;
		}
		if ( $type === 'radio' ) {
			echo '<fieldset id="' . esc_attr( $id ) . '">';
			foreach ( $choices as $key => $label ) {
				echo '<label><input type="radio" name="' . esc_attr( $name ) . '" value="' . esc_attr( (string) $key ) . '"' . checked( in_array( (string) $key, $selected, true ), true, false ) . '> ' . esc_html( $label ) . '</label><br>';
			}
			echo '</fieldset>';
			return;
		}
		if ( in_array( $type, [ 'select_advanced', 'combobox', 'autocomplete' ], true ) ) {
			echo '<input type="search" aria-label="' . esc_attr__( 'Search choices', 'wpessential' ) . '" oninput="for(const o of this.nextElementSibling.options){o.hidden=!o.selected&&!o.text.toLowerCase().includes(this.value.toLowerCase())}">';
		}
		echo '<select id="' . esc_attr( $id ) . '" name="' . esc_attr( $name . ( $multiple ? '[]' : '' ) ) . '"' . ( $multiple ? ' multiple' : '' ) . '>';
		if ( ! $multiple ) {
			echo '<option value="">' . esc_html__( '— Select —', 'wpessential' ) . '</option>';
		}
		foreach ( $choices as $key => $label ) {
			echo '<option value="' . esc_attr( (string) $key ) . '"' . selected( in_array( (string) $key, $selected, true ), true, false ) . '>' . esc_html( $label ) . '</option>';
		}
		echo '</select>';
	}

	/**
	 * Choice value => label; a list of choices uses each value as its own label.
	 *
	 * @param array<string,mixed> $field
	 * @return array<int|string,string>
	 */
	public static function choices( array $field ): array {
		$choices = isset( $field['settings']['choice_provider'] ) ? FieldValueNormalizer::resolveChoices( $field ) : ( $field['settings']['choices'] ?? [] );
		if ( ! is_array( $choices ) ) {
			return [];
		}
		$out = [];
		foreach ( $choices as $key => $label ) {
			$value         = array_is_list( $choices ) ? $label : $key;
			$out[ is_scalar( $value ) ? (string) $value : '' ] = is_scalar( $label ) ? (string) $label : (string) $value;
		}
		unset( $out[''] );

		return $out;
	}

	public function save( int $postId, mixed $post = null ): void {
		if ( ! isset( $_POST[ self::NONCE ], $_POST['wpe_fields'] ) || ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $postId ) ) {
			return;
		}
		if ( ! wp_verify_nonce( sanitize_text_field( wp_unslash( (string) $_POST[ self::NONCE ] ) ), self::NONCE ) ) {
			return;
		}
		$submitted = wp_unslash( $_POST['wpe_fields'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- each value is normalized by the write-value Ability.
		$revisions = isset( $_POST['wpe_fields_revision'] ) ? (array) wp_unslash( $_POST['wpe_fields_revision'] ) : [];
		if ( ! is_array( $submitted ) ) {
			return;
		}

		$errors = [];
		foreach ( $submitted as $groupId => $fields ) {
			if ( ! is_string( $groupId ) || ! is_array( $fields ) ) {
				continue;
			}
			$group = $this->definitions->get( $groupId );
			if ( $group === null ) {
				continue;
			}
			$byUuid = array_column( (array) ( $group->payload['fields'] ?? [] ), null, 'uuid' );
			$values = [];
			foreach ( $fields as $uuid => $raw ) {
				$type = (string) ( $byUuid[ $uuid ]['type'] ?? '' );
				if ( is_string( $uuid ) && isset( self::INPUTS[ $type ] ) ) {
					$values[ (string) ( $byUuid[ $uuid ]['key'] ?? '' ) ] = self::value( $type, $raw, $byUuid[ $uuid ] );
				}
			}
			foreach ( $fields as $uuid => $raw ) {
				$type = (string) ( $byUuid[ $uuid ]['type'] ?? '' );
				if ( ! is_string( $uuid ) || ! isset( self::INPUTS[ $type ] ) ) {
					continue;
				}
				// A field hidden by its conditions keeps its stored value, as in ACF.
				if ( ! FieldConditionalLogic::fieldVisible( (array) ( $byUuid[ $uuid ]['settings'] ?? [] ), $values ) ) {
					continue;
				}
				try {
					if ( $type === 'relationship' ) {
						$operation = $raw['operation'] ?? '';
						if ( $operation === '' ) {
							continue;
						}
						$target = filter_var( $raw['target'] ?? null, FILTER_VALIDATE_INT, [ 'options' => [ 'min_range' => 1 ] ] );
						if ( ! $post instanceof WP_Post || ! current_user_can( 'edit_post', $postId )
							|| ! FieldLocationMatcher::matches( (array) ( $group->payload['locations'] ?? [] ), FieldLocationMatcher::postContext( $postId, $post->post_type, $post->post_status ) )
							|| ! $target || ! in_array( $operation, [ 'connect', 'disconnect' ], true ) || ! current_user_can( 'manage_options' )
							|| $group->status !== DefinitionStatus::Published || (int) ( $revisions[ $groupId ] ?? 0 ) !== $group->revision
							|| ! in_array( $groupId, array_column( $this->groupsFor( $post->post_type ), 'id' ), true ) ) {
							throw new \RuntimeException( 'Connection requires a current published group and a positive target ID.' );
						}
						$relationId = $byUuid[ $uuid ]['settings']['relation_id'] ?? '';
						$relation = $this->definitions->get( $relationId );
						if ( ( $relation?->payload['from']['object_type'] ?? '' ) !== 'post' ) {
							throw new \RuntimeException( 'Choose a post-source relation.' );
						}
						$this->abilities->execute( 'wpessential/relations/' . $operation, [
							'relation_definition_id' => $relationId, 'from_object_id' => $postId, 'to_object_id' => $target,
						], $this->context() );
						continue;
					}
					$this->abilities->execute(
						'wpessential/fields/write-value',
						[
							'group_id'                => $groupId,
							'field_uuid'              => $uuid,
							'post_id'                 => $postId,
							'expected_group_revision' => (int) ( $revisions[ $groupId ] ?? $group->revision ),
							'value'                   => self::value( $type, $raw, $byUuid[ $uuid ] ),
						],
						$this->context(),
					);
				} catch ( Throwable $error ) {
					$errors[] = $error->getMessage();
				}
			}
		}
		if ( $errors !== [] ) {
			// One error must not lose the other fields; show what failed on the next screen.
			set_transient( self::ERRORS . get_current_user_id(), array_slice( $errors, 0, 10 ), 60 );
		}
	}

	public function notices(): void {
		$errors = get_transient( self::ERRORS . get_current_user_id() );
		if ( ! is_array( $errors ) || $errors === [] ) {
			return;
		}
		delete_transient( self::ERRORS . get_current_user_id() );
		echo '<div class="notice notice-error"><p>' . esc_html__( 'Some custom fields were not saved:', 'wpessential' ) . '</p><ul>';
		foreach ( $errors as $error ) {
			echo '<li>' . esc_html( (string) $error ) . '</li>';
		}
		echo '</ul></div>';
	}

	/** @return list<object> Published groups whose location rules place them on the post type. */
	private function groupsFor( string $postType ): array {
		$groups = [];
		foreach ( $this->definitions->byType( FieldGroupDefinitionNormalizer::DEFINITION_TYPE ) as $group ) {
			if ( $group->status !== DefinitionStatus::Published || $group->ownerSurfaceId !== FieldGroupDefinitionNormalizer::OWNER_SURFACE_ID ) {
				continue;
			}
			try {
				if ( in_array( $postType, $this->targets->compile( $group->payload ), true ) ) {
					$groups[] = $group;
				}
			} catch ( Throwable ) {
				continue; // A group without a placement shows nowhere, as at runtime registration.
			}
		}

		return $groups;
	}

	private function read( string $groupId, string $uuid, int $postId ): mixed {
		if ( $postId < 1 ) {
			return null;
		}
		try {
			$result = $this->abilities->execute( 'wpessential/fields/read-value', [ 'group_id' => $groupId, 'field_uuid' => $uuid, 'post_id' => $postId ], $this->context() );
		} catch ( Throwable ) {
			return null;
		}

		return is_array( $result ) ? ( $result['value'] ?? null ) : null;
	}

	/** Form strings in the shape the write-value Ability expects; empty means "no value". */
	/** @param array<string,mixed> $field */
	public static function value( string $type, mixed $raw, array $field = [] ): mixed {
		if ( $type === 'hidden' ) {
			return $field['settings']['fixed_value'] ?? '';
		}
		if ( $type === 'image_select' ) {
			return self::choiceValue( $field, $raw );
		}
		if ( isset( FieldValueNormalizer::COMPONENTS[ $type ] ) ) {
			return is_array( $raw ) && array_filter( $raw, static fn ( mixed $item ): bool => $item !== '' ) === [] ? null : $raw;
		}
		if ( $type === 'key_value' && is_string( $raw ) ) {
			$pairs = [];
			foreach ( preg_split( '/\R/', $raw ) ?: [] as $line ) {
				if ( trim( $line ) !== '' ) {
					$parts = explode( '=', $line, 2 );
					$pairs[] = [ 'key' => trim( $parts[0] ), 'value' => $parts[1] ?? null ];
				}
			}
			return $pairs;
		}
		if ( in_array( $type, [ 'text_list', 'palette', 'posts', 'gallery', 'file_advanced' ], true ) || ( in_array( $type, [ 'taxonomy', 'user' ], true ) && ( $field['settings']['multiple'] ?? false ) === true ) ) {
			$lines = is_array( $raw ) ? $raw : preg_split( '/\R/', (string) $raw );
			return array_values( array_filter( array_map( 'trim', array_filter( (array) $lines, 'is_scalar' ) ), static fn ( string $line ): bool => $line !== '' ) );
		}
		if ( in_array( $type, [ 'group', 'repeater', 'flexible_content', 'clone' ], true ) ) {
			return self::containerValue( $type, $raw, $field );
		}
		if ( in_array( $type, [ 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'checkbox_list', 'button_group' ], true ) ) {
			if ( $type === 'checkbox_list' ) {
				$field['settings']['multiple'] = true;
			}
			return self::choiceValue( $field, $raw );
		}
		$raw = is_scalar( $raw ) ? trim( (string) $raw ) : '';
		if ( $type === 'checkbox' || $type === 'true_false' || $type === 'switcher' ) {
			return $raw === '1';
		}
		if ( $raw === '' ) {
			return null;
		}
		if ( in_array( $type, [ 'number', 'range', 'angle', 'image', 'file', 'page_link', 'post_object', 'user', 'taxonomy', 'video', 'media' ], true ) ) {
			return is_numeric( $raw ) ? 0 + $raw : $raw;
		}
		if ( $type === 'datetime' ) {
			// datetime-local has no offset: read it in the site's timezone.
			$zone = function_exists( 'wp_timezone' ) ? wp_timezone() : new DateTimeZone( 'UTC' );
			try {
				return ( new DateTimeImmutable( $raw, $zone ) )->format( DATE_RFC3339 );
			} catch ( Throwable ) {
				return $raw;
			}
		}

		return $raw;
	}

	/**
	 * Group: one map of subfield values. Repeater: rows that have at least one value, so the
	 * blank "new row" and cleared rows are dropped. Empty subfields are left out of the row.
	 *
	 * @param array<string,mixed> $field
	 */
	private static function containerValue( string $type, mixed $raw, array $field ): mixed {
		$subfields = [];
		foreach ( (array) ( $field['subfields'] ?? [] ) as $sub ) {
			if ( is_array( $sub ) && is_string( $sub['key'] ?? null ) ) {
				$subfields[ $sub['key'] ] = $sub;
			}
		}
		$row = static function ( mixed $posted ) use ( $subfields ): array {
			$out = [];
			foreach ( is_array( $posted ) ? $posted : [] as $key => $one ) {
				$sub = $subfields[ $key ] ?? null;
				if ( $sub === null ) {
					continue;
				}
				$value = self::value( (string) ( $sub['type'] ?? 'text' ), $one, $sub );
				// An unticked box (false) alone does not make a row worth keeping.
				if ( $value !== null && $value !== [] ) {
					$out[ $key ] = $value;
				}
			}

			return $out;
		};
		if ( $type === 'group' || $type === 'clone' ) {
			$group = $row( $raw );

			return $group === [] ? null : $group;
		}
		$rows = [];
		foreach ( is_array( $raw ) ? $raw : [] as $posted ) {
			$one = $row( $posted );
			if ( $type === 'flexible_content' && is_string( $posted['_wpe_layout'] ?? null ) && $posted['_wpe_layout'] !== '' ) {
				$one['_wpe_layout'] = $posted['_wpe_layout'];
			}
			if ( array_filter( $one, static fn ( mixed $v ): bool => $v !== false ) !== [] ) {
				$rows[] = $one;
			}
		}

		return $rows === [] ? null : $rows;
	}

	/**
	 * Posted strings mapped back to the declared choice values, so integer keys keep their type.
	 *
	 * @param array<string,mixed> $field
	 */
	private static function choiceValue( array $field, mixed $raw ): mixed {
		$declared = isset( $field['settings']['choice_provider'] ) ? FieldValueNormalizer::resolveChoices( $field ) : ( $field['settings']['choices'] ?? [] );
		$declared = is_array( $declared ) ? ( array_is_list( $declared ) ? $declared : array_keys( $declared ) ) : [];
		$map      = [];
		foreach ( $declared as $choice ) {
			if ( is_scalar( $choice ) ) {
				$map[ (string) $choice ] = $choice;
			}
		}
		$pick = static fn ( mixed $one ): mixed => is_scalar( $one ) ? ( $map[ (string) $one ] ?? (string) $one ) : null;
		if ( ( $field['settings']['multiple'] ?? false ) === true ) {
			return array_values( array_filter( array_map( $pick, is_array( $raw ) ? $raw : [] ), static fn ( mixed $v ): bool => $v !== null && $v !== '' ) );
		}
		$one = $pick( is_scalar( $raw ) ? trim( (string) $raw ) : '' );

		return $one === '' ? null : $one;
	}

	/** Stored UTC instant shown as the site's local time for a datetime-local input. */
	public static function localDateTime( mixed $value ): string {
		if ( ! is_string( $value ) || $value === '' ) {
			return '';
		}
		try {
			$zone = function_exists( 'wp_timezone' ) ? wp_timezone() : new DateTimeZone( 'UTC' );
			return ( new DateTimeImmutable( $value ) )->setTimezone( $zone )->format( 'Y-m-d\TH:i' );
		} catch ( Throwable ) {
			return '';
		}
	}

	private function context(): ExecutionContext {
		$current = $this->contexts->current();

		return new ExecutionContext(
			principal: $current->principal,
			siteId: $current->siteId,
			channel: ExecutionChannel::Ui,
			networkId: $current->networkId,
			correlationId: $current->correlationId,
		);
	}
}
