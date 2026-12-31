import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dir = process.argv[2];
import {rows, projections} from './option-inventory.mjs';
// Read the actual Free registry inside the paired WordPress process. The
// source projections live outside the distributable and are read on the host.
const cli = String.raw`
$root = WP_PLUGIN_DIR . "/wpessential";
require_once $root . "/frameworks/Platform/Admin/Core/OptionContractReader.php";
$reader = new \WPEssential\Platform\Admin\Core\OptionContractReader($root);

$definitions = new \WPEssential\Modules\Fields\FieldDefinitionNormalizer();
$values = new \WPEssential\Modules\Fields\FieldValueNormalizer();
$build = static fn($type,$settings) => $definitions->normalize(["type"=>$type,"key"=>"audit_value","label"=>"Audit","settings"=>$settings]);
$reject = static function ($attempt) {
    try { $attempt(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException("Invalid field input was accepted.");
};
foreach (["number","range","angle"] as $type) {
    $field = $build($type,["min"=>-1,"max"=>5,"step"=>0.2]);
    foreach ([-1,0.2,5] as $good) $values->normalize($field,$good);
    foreach ([-2,0.1,6] as $bad) $reject(fn() => $values->normalize($field,$bad));
    $reject(fn() => $build($type,["step"=>0]));
}
$reject(fn()=>$build("angle",["min"=>3,"max"=>2]));
$reject(fn()=>$values->normalize($build("angle",[]),"1e500"));
$phone=$build('phone',['phone_validate'=>true,'phone_extension'=>true]);
$values->normalize($phone,'+92 300 1234567 ext 123');
$reject(fn()=>$values->normalize($phone,'hello'));
$reject(fn()=>$values->normalize($build('phone',['phone_validate'=>true]),'12345 x23'));
$dates = $build("date",["min_date"=>"2024-02-29","max_date"=>"2024-03-02"]);
foreach (["2024-02-29","2024-03-02"] as $good) $values->normalize($dates,$good);
foreach (["2024-02-28","2024-03-03"] as $bad) $reject(fn() => $values->normalize($dates,$bad));
$reject(fn() => $build("date",["min_date"=>"2026-02-29"]));
$reject(fn() => $build("date",["min_date"=>"2026-03-01","max_date"=>"2026-01-01"]));
$reject(fn() => $build("textarea",["rows"=>101]));
$area = $build("textarea",["rows"=>8]);
foreach ([[$field,'step="0.2"'],[$dates,'min="2024-02-29"'],[$area,'rows="8"']] as [$definition,$needle]) {
    $definition["uuid"]="audit-field";
    ob_start();
    \WPEssential\Modules\Fields\FieldPostMetaBox::renderRows([$definition],"audit",static fn()=>null);
    $html=ob_get_clean();
    if (!str_contains($html,$needle)) throw new RuntimeException("Missing rendered constraint ".$needle);
}
$email = $build("email",[]);
$url = $build("url",["allowed_schemes"=>["https"]]);
$values->normalize($email,"audit@example.com");
$reject(fn() => $values->normalize($email,"missing-domain"));
$values->normalize($url,"https://example.com/");
$reject(fn() => $values->normalize($url,"http://example.com/"));
$reject(fn() => $values->normalize($url,"invalid"));
$digits = $build("text",["input_type"=>"tel","text_pattern"=>"digits"]);
$values->normalize($digits,"00123");
$reject(fn() => $values->normalize($digits,"a123"));
$reject(fn() => $build("text",["text_pattern"=>"unsupported"]));
$calendar = $build("date",["allowed_days"=>[1,3,5],"excluded_dates"=>["2026-05-01"]]);
$values->normalize($calendar,"2026-05-04");
$reject(fn() => $values->normalize($calendar,"2026-05-01"));
$reject(fn() => $values->normalize($calendar,"2026-05-02"));
$reject(fn() => $build("date",["allowed_days"=>[8]]));
$reject(fn() => $build("date",["excluded_dates"=>["2026-02-29"]]));
$window = $build("datetime",["min_datetime"=>"2026-01-01T11:00","max_datetime"=>"2026-01-01T12:00"]);
$values->normalize($window,"2026-01-01T16:00:00+05:00");
$values->normalize($window,"2026-01-01T12:00:59Z");
$reject(fn() => $values->normalize($window,"2026-01-01T10:59:59Z"));
$reject(fn() => $values->normalize($window,"2026-01-01T12:01:00Z"));
$reject(fn() => $build("datetime",["min_datetime"=>"2026-02-29T00:00"]));
$reject(fn() => $build("image",["mime_types"=>["application/pdf"]]));
$reject(fn() => $build("file",["min_bytes"=>10,"max_bytes"=>9]));
$attachment = wp_insert_attachment(["post_title"=>"WPE constraint test", "post_status"=>"inherit","post_mime_type"=>"image/png"],false,0,true);
if (is_wp_error($attachment) || !$attachment) throw new RuntimeException("Attachment fixture creation failed");
try {
    wp_update_attachment_metadata($attachment,["width"=>400,"height"=>320,"filesize"=>4096]);
    $media = $build("image",["mime_types"=>["image/png"],"min_width"=>400,"max_width"=>400,"min_height"=>320,"max_height"=>320,"min_bytes"=>4096,"max_bytes"=>4096]);
    $values->normalize($media,$attachment);
    foreach ([["max_width"=>399],["min_height"=>321],["max_bytes"=>4095],["min_bytes"=>4097],["mime_types"=>["image/jpeg"]]] as $rule) {
        $invalid = $build("image",$rule);
        $reject(fn() => $values->normalize($invalid,$attachment));
    }
    $reject(fn() => $values->normalize($build("file",["mime_types"=>["application/pdf"]]),$attachment));
} finally {
    wp_delete_attachment($attachment,true);
}

$cptRepo = new \WPEssential\Platform\Definitions\InMemoryDefinitionRepository();
$providers = new \WPEssential\Platform\WordPress\Registrations\PostTypeRuntimeProviderRegistry();
$providers->registerSupportArgumentSchema('editor','audit.editor','Audit editor',[
  'limit'=>['label'=>'Limit','type'=>'integer','min'=>1,'max'=>1000]
]);
$projector = new \WPEssential\Modules\CustomPostTypes\CustomPostTypeDefinitionProjector($providers);
$validator = new \WPEssential\Modules\CustomPostTypes\CustomPostTypeValidationService($cptRepo,$projector);
$writer = new \WPEssential\Modules\CustomPostTypes\CustomPostTypeAbilityHandler($cptRepo,$projector,$validator,\WPEssential\Modules\CustomPostTypes\CustomPostTypeAbilityHandler::SAVE);
$preview = new \WPEssential\Modules\CustomPostTypes\CustomPostTypeCptUiImportHandler($validator,$writer);
$commit = new \WPEssential\Modules\CustomPostTypes\CustomPostTypeCptUiImportHandler($validator,$writer,true);
$ctx = new \WPEssential\Platform\Auth\ExecutionContext(new \WPEssential\Platform\Auth\Principal(42),1,\WPEssential\Platform\Auth\ExecutionChannel::Ui);
$source=wp_json_encode(['audit_entry'=>['name'=>'audit_entry','label'=>'Entries','singular_label'=>'Entry','public'=>'true','rewrite'=>'true','rewrite_slug'=>'library/entries','supports'=>['title','editor']]]);
$check=$preview->handle(['source'=>$source],$ctx);
if (!$check['valid'] || $cptRepo->byType('post_type')) throw new RuntimeException('CPT UI preview was invalid or wrote data');
$saved=$commit->handle(['source'=>$source,'confirmed'=>true,'source_hash'=>$check['source_hash']],$ctx);
$draft=$cptRepo->get($saved['definition']['id']);
if ($draft->status->value!=='draft' || $draft->payload['rewrite']['slug']!=='library/entries') throw new RuntimeException('Draft import failed');
$project = static fn($data)=>$projector->project(new \WPEssential\Platform\Definitions\Definition(
 id:$draft->id,slug:$draft->slug,type:$draft->type,schemaVersion:1,ownerSurfaceId:1,
 status:\WPEssential\Platform\Definitions\DefinitionStatus::Published,payload:$data
));
$payload=['post_type_key'=>'audit_entry','name'=>'Entries','singular_name'=>'Entry','supports'=>['title','editor'],
 'support_arguments'=>['editor'=>['provider_id'=>'audit.editor','values'=>['limit'=>120]]],
 'template'=>['core/paragraph'],'template_lock'=>'insert','rewrite'=>['slug'=>'library/entries'],'meta_box_provider'=>'wordpress.disabled'];
$registration=$project($payload);
$args=$providers->apply($registration->payload);
if ($args['supports']['editor']['limit']!==120 || $args['template_lock']!=='insert' || $args['register_meta_box_cb']!==false || $args['labels']['edit_item']!=='Edit Entry') throw new RuntimeException('Projected CPT arguments disagree');
$payload['rewrite']=false;
$payload['automatic_labels']=false;
$plain=$project($payload)->payload;
if ($plain['rewrite']!==false || isset($plain['labels']['edit_item'])) throw new RuntimeException('CPT default reset failed');
$payload['meta_box_provider']='unknown.editor';
$reject(fn()=>$project($payload));
echo "CPT_PROJECTION_PASS\n";

$policies=new \WPEssential\Modules\Relations\RelationRuntimePolicySupport();
$unsupported=$policies->issues(['deletion_policy'=>['from_object'=>'restrict','to_object'=>'detach'],'rest_policy'=>['expose'=>false,'namespace'=>'custom/v1'],'multisite_scope'=>'network']);
foreach (['rest_policy','deletion_policy','multisite_scope'] as $key) {
    if (!in_array($key,array_column($unsupported,'field'),true)) throw new RuntimeException('Unexpected runtime permission: '.$key);
}
if ($policies->issues(['multisite_scope'=>'site'])) throw new RuntimeException('Site reset blocked');

$words=$build('textarea',['counter_mode'=>'words','counter_enforce'=>true,'counter_limit'=>2]);
$values->normalize($words,"واحد  دو");
$reject(fn()=>$values->normalize($words,"one two three"));
$chars=$build('text',['counter_mode'=>'characters','counter_enforce'=>true,'counter_limit'=>2]);
$values->normalize($chars,"A🙂");
$reject(fn()=>$values->normalize($chars,"A🙂B"));
$reject(fn()=>$build('text',['counter_mode'=>'words','counter_enforce'=>true]));
echo "FIELD_LIMITS_PASS\n";

$rules = [[['field'=>'city','operator'=>'==','value'=>'Lahore']],[['field'=>'size','operator'=>'>','value'=>'3']]];
foreach (['show','hide'] as $action) foreach (['all','any'] as $match) foreach ([false,true] as $enabled) {
    $settings=$build('text',['conditional_logic'=>$rules,'conditional_enabled'=>$enabled,'conditional_action'=>$action,'conditional_match'=>$match])['settings'];
    foreach ([false,true] as $a) foreach ([false,true] as $b) {
        $matched=$match==='all'?($a&&$b):($a||$b);
        $actual=\WPEssential\Modules\Fields\FieldConditionalLogic::fieldVisible($settings,['city'=>$a?'Lahore':'Karachi','size'=>$b?'4':'2']);
        if ($actual!==(!$enabled||($action==='hide'?!$matched:$matched))) throw new RuntimeException('Visibility mismatch');
    }
}
foreach (['conditional_enabled'=>'true','conditional_action'=>'remove','conditional_match'=>'some'] as $key=>$bad) $reject(fn()=>$build('text',[$key=>$bad]));
$verify = static function ($ok, $message) { if (!$ok) throw new RuntimeException($message); };
$viewId=wp_generate_uuid4();
$users=get_users(['number'=>1,'fields'=>'ID']);
$user=(int)($users[0]??0);
$verify($user>0,'Missing WordPress user');
$columns=[['key'=>'id'],['key'=>'title'],['key'=>'status']];
$prefs=['chosen_view_id'=>$viewId,'hidden_columns'=>['status'],
    'temporary_sort'=>[['column_key'=>'title','direction'=>'desc']],
    'temporary_filters'=>[['column_key'=>'title','operator'=>'contains','value'=>'release']],
    'saved_filter_state'=>['key'=>'my_filter','filters'=>[['column_key'=>'status','operator'=>'eq','value'=>'publish']],'sort'=>[]]];
$store=new \WPEssential\Modules\AdminColumns\AdminColumnsPersonalPreferenceStore(new \WPEssential\Modules\AdminColumns\AdminColumnsPersonalPreferenceResolver());
try {
    $saved=$store->save($user,$viewId,3,$columns,$prefs);
    wp_cache_delete($user,'user_meta');
    $loaded=$store->load($user,$viewId,3,$columns);
    $verify($loaded===$saved && $loaded['applied'],'Preference readback');
    foreach ($prefs as $key=>$expected) $verify($loaded['state'][$key]===$expected,'Preference mismatch '.$key);
    $verify($store->load($user,$viewId,4,$columns)['reason']==='view_revision_changed','Stale preference');
    $reject(fn()=>$store->save($user,$viewId,3,$columns,['hidden_columns'=>['unknown']]));
} finally { $store->reset($user,$viewId); }
$verify($store->load($user,$viewId,3,$columns)['reason']==='not_found','Preference reset');
$normal=new \WPEssential\Modules\AdminColumns\AdminColumnsViewDefinitionNormalizer();
$codec=new \WPEssential\Modules\AdminColumns\AdminColumnsViewPortabilityCodec($normal);
$repo=new \WPEssential\Platform\Definitions\InMemoryDefinitionRepository();
$views=new \WPEssential\Modules\AdminColumns\AdminColumnsViewDefinitionService($repo,$normal);
$importer=new \WPEssential\Modules\AdminColumns\AdminColumnsViewImportService($codec,$views);
$payload=['view_key'=>'portable_posts','name'=>'Portable posts','enabled'=>true,
    'target'=>['type'=>'post_type','key'=>'post'],
    'columns'=>[['uuid'=>wp_generate_uuid4(),'key'=>'id','label'=>'ID','source'=>['owner'=>'native','reference'=>'post.id'],'format'=>'number','primary'=>true]]];
$document=$codec->encode($viewId,7,$payload);

$result=$importer->commitCreate($document,['target_keys'=>['post'=>'article']]);
$restored=$views->get($viewId);
$verify($result['source_revision']===7 && $restored->revision===1 && $restored->computedChecksum()===$restored->checksum,'Imported view identity');
$verify($restored->payload['target']===['type'=>'post_type','key'=>'article'] && $restored->payload['columns'][0]['source']['reference']==='post.id','Imported target or source');
$encoder=new \WPEssential\Modules\AdminColumns\AdminColumnsCsvExportEncoder();
$verify($encoder->encode([['key'=>'title','label'=>'Title']],[['title'=>"\t=1"],['title'=>'اردو,é']])==="\"Title\"\r\n\"'\t=1\"\r\n\"اردو,é\"\r\n",'CSV output');
$scope=new \WPEssential\Modules\AdminColumns\AdminColumnsCsvExportScopePolicy();
foreach ([true,false] as $filter) foreach ([true,false] as $sort) {
    $request=['scope'=>'selected_rows','selected_row_ids'=>[19,7,31],'selected_columns'=>['title','id'],'respect_filters'=>$filter,'respect_sort'=>$sort];
    $out=$scope->normalize($request,['id','title','status'],['current_page','selected_rows']);
    foreach ($request as $key=>$value) $verify($out[$key]===$value,'Export scope '.$key);
}
echo "COLUMN_SCENARIOS_PASS\n";
$postId=wp_insert_post(['post_title'=>'Option runtime storage fixture','post_status'=>'draft','post_type'=>'post'],true);
$verify(!is_wp_error($postId) && $postId>0,'Missing storage fixture');
$meta=new \WPEssential\Modules\Fields\PostMetaValueStore();
try {
    $cases=[
        ['key'=>'audit_single','type'=>'text','input'=>'  لاہور  ','expected'=>'لاہور','rows'=>['لاہور']],
        ['key'=>'audit_serialized','type'=>'text','cloneable'=>true,'input'=>[' One ','Two'],'expected'=>['One','Two'],'rows'=>[['One','Two']]],
        ['key'=>'audit_multi','type'=>'text','cloneable'=>true,'clone_as_multiple'=>true,'input'=>['A','A','B'],'expected'=>['A','A','B'],'rows'=>['A','A','B']],
        ['key'=>'audit_email','type'=>'email','input'=>'hello@example.org','expected'=>'hello@example.org','rows'=>['hello@example.org']],
    ];
    foreach ($cases as $case) {
        $field=$definitions->normalize(array_diff_key($case,['input'=>true,'expected'=>true,'rows'=>true])+['uuid'=>wp_generate_uuid4(),'label'=>'Audit field']);
        $meta->write($field,'post',$postId,$case['input']);
        wp_cache_delete($postId,'post_meta');
        $verify($meta->read($field,'post',$postId)===$case['expected'],'Field value readback '.$case['key']);
        $verify(get_post_meta($postId,$case['key'],false)===$case['rows'],'Native meta shape '.$case['key']);
        if ($case['key']==='audit_email') {
            $reject(fn()=>$meta->write($field,'post',$postId,'not-an-email'));
            $verify($meta->read($field,'post',$postId)===$case['expected'],'Invalid email damaged data');
        }
        $meta->write($field,'post',$postId,null);
        wp_cache_delete($postId,'post_meta');
        $verify(!metadata_exists('post',$postId,$case['key']),'Field reset '.$case['key']);
    }
} finally { wp_delete_post($postId,true); }
$owner=wp_insert_user(['user_login'=>'wpe_owner_'.wp_generate_password(8,false,false),'user_pass'=>wp_generate_password(),'role'=>'author']);
$visitor=wp_insert_user(['user_login'=>'wpe_guest_'.wp_generate_password(8,false,false),'user_pass'=>wp_generate_password(),'role'=>'subscriber']);
$authPost=0;
$oldUser=get_current_user_id();
try {
    $verify(!is_wp_error($owner) && !is_wp_error($visitor),'Auth fixtures');
    $authPost=wp_insert_post(['post_title'=>'Option runtime authorization fixture','post_type'=>'post','post_status'=>'draft','post_author'=>$owner],true);
    $verify(!is_wp_error($authPost) && $authPost>0,'Auth post');
    $field=$definitions->normalize(['uuid'=>wp_generate_uuid4(),'key'=>'audit_rest_auth','label'=>'Audit','type'=>'text']);
    $compiler=new \WPEssential\Modules\Fields\PostMetaRegistrationCompiler();
    $registration=$compiler->compile($field,'post',showInRest:true);
    $auth=$registration['args']['auth_callback'];
    wp_set_current_user($owner);
    $verify($auth(false,'audit_rest_auth',$authPost,$owner,'edit_post_meta',[])===true,'Owner denied');
    $verify($auth(false,'audit_rest_auth',$authPost,$visitor,'edit_post_meta',[])===false,'Subscriber inherited current user access');
    wp_set_current_user($visitor);
    $verify($auth(false,'audit_rest_auth',$authPost,$owner,'edit_post_meta',[])===true,'Explicit owner principal lost access');
    $verify($auth(false,'audit_rest_auth',$authPost,0,'edit_post_meta',[])===false,'Anonymous accepted');
} finally {
    wp_set_current_user($oldUser);
    if (is_int($authPost) && $authPost>0) wp_delete_post($authPost,true);
    require_once ABSPATH.'wp-admin/includes/user.php';
    foreach ([$owner,$visitor] as $id) if (is_int($id) && $id>0) wp_delete_user($id);
}
echo "FIELD_STORAGE_SCENARIOS_PASS\n";
$index = [];
foreach (["cpt","fields","columns","relations"] as $name) {
    $contract = $reader->read($name);
    if (!$contract || $reader->read($name) !== $contract) throw new RuntimeException("Registry unavailable: ".$name);
    foreach ($contract["groups"] as $group) {
        foreach ($group["options"] as $option) {
            $index[$name][$option["id"]] = [$option["tier"],$option["control"]];
        }
    }
}
echo "WPE_REGISTRY_START".base64_encode(wp_json_encode($index))."WPE_REGISTRY_END";
`;
const response = execFileSync('npx',['--yes','@wordpress/env@12.1.0','run','cli','wp','eval',`eval(base64_decode("${Buffer.from(cli).toString('base64')}"));`],{encoding:'utf8',maxBuffer:4194304});
assert.ok(response.includes('FIELD_LIMITS_PASS') && response.includes('CPT_PROJECTION_PASS'));
console.log('FIELD_LIMITS_PASS');
const capture = response.match(/WPE_REGISTRY_START([A-Za-z0-9+/=]+)WPE_REGISTRY_END/);
assert.ok(capture,'No WordPress option registry response');
const registry = JSON.parse(Buffer.from(capture[1],'base64').toString());
const registryTotals = { registered:0, nonAtomic:0 };
for (const row of rows) {
  const surface = row.id.split('.')[0];
  const item = projections.get(row.id);
  assert.ok(item,'Projection missing: '+row.id);
  row.kind = item.disposition;
  row.runtime = item.atomic_ids.map(id => {
    const descriptor = registry[surface][id];
    assert.ok(descriptor && descriptor[0] && descriptor[1], 'Missing registered control: '+id);
    return {id,tier:descriptor[0],control:descriptor[1]};
  });
  if (!row.runtime.length) {
    assert.ok(!registry[surface][row.id], 'Unexpected direct control: '+row.id);
    registryTotals.nonAtomic++;
  } else registryTotals.registered++;
}
assert.deepEqual(registryTotals,{registered:613,nonAtomic:37});
console.log('WORDPRESS_REGISTRY',JSON.stringify(registryTotals));
assert.ok(response.includes('COLUMN_SCENARIOS_PASS') && response.includes('FIELD_STORAGE_SCENARIOS_PASS'));
const controls = {};
for (const file of readdirSync(dir).filter(name => name.endsWith('.json') && name!=='results.json')) {
  controls[file.slice(0,-5)] = JSON.parse(readFileSync(join(dir,file),'utf8'));
}
const alias = {
  'cpt.rest.controller':'rest_controller', 'cpt.rest.autosave_controller':'rest_autosave_controller',
  'cpt.rest.revisions_controller':'rest_revisions_controller', 'cpt.rest.late_route_registration':'late_route_registration',
  'cpt.editor.template_lock':'template_lock','cpt.urls.rewrite_slug':'rewrite_slug','cpt.urls.rewrite_enabled':'rewrite_enabled',
};
import { reconcile } from './option-review.mjs';
for (const row of rows) {
  const module = row.id.split('.')[0];
  const hint = alias[row.id] ?? (/^[a-z_]+$/.test(row.notes) ? row.notes : null);
  const matches = [];
  if (['columns.preference.chosen_view','columns.preference.column_visibility','columns.filter.user_state','columns.filter.presets'].includes(row.id)) {
    matches.push(['WordPress user metadata','saved, uncached, reloaded, revision checked and reset']);
  }
  if (['columns.portability.export_definition','columns.portability.import_definition','columns.portability.map_target','columns.view.target_type','columns.source.native_property'].includes(row.id)) {
    matches.push(['Isolated draft repository','export, remap, create and readback of native post ID view']);
  }
  if (row.id==='columns.export.formula_injection') row.execution='CSV cell neutralized and multilingual text retained';
  if (['columns.export.current_filters','columns.export.current_sort'].includes(row.id)) row.execution='All four export scope flag combinations normalized. Query execution not asserted.';
  for (const [surface,keys] of Object.entries(controls)) {
    if (surface !== module && !(module==='fields' && surface.startsWith('fields-'))) continue;
    for (const key of keys) {
      if (key===row.id || (hint && (key===hint || key==='wpessential-fields-0-'+hint || key==='wpessential-cpt-opt-'+hint))) matches.push([surface,key]);
    }
  }
  for (const surface of ['profile-verified','cpt-verified','cpt-import','advanced-verified','verified-url','verified-precision','verified-angle','verified-range','verified-textarea','verified-image','verified-file','verified-datetime','verified-date','verified-text','verified-repeater','verified-group']) {
    assert.ok(controls[surface]?.length, 'Missing editor assertion '+surface);
    if (controls[surface].includes(row.id)) matches.push([surface,'explicit reopened value']);
  }
  if (controls['field-instructions']?.includes(row.id)) matches.push(['fields', 'reopened description']);
  if (row.id==='relations.marketaudit.rest_read_policy') {
    assert.equal(controls['published-rest']?.[1],'deny');
    matches.push(['relations','published and reopened with REST exposure disabled']);
    row.execution='Published REST visibility checked by the relation handler tests';
  } else if(controls['relation-policies']?.includes(row.id)) {
    matches.push(['relations','draft only, reopened before reset']);
    row.execution='Non-default policy rejected at publish by runtime guard';
  }
  if(controls['style-revisions']?.includes(row.id)) matches.push(['columns','saved preview style on a new revision and reloaded']);
  if (controls['columns-verified']?.includes(row.id)) matches.push(['columns',row.id]);
  if (controls['provider-roundtrip']?.includes(row.id)) matches.push(['imported settings','saved and reopened']);
  const preview = (controls['cpt-verified']?.includes('cpt.supports.feature_args') && ['cpt.soft.url_preview','cpt.soft.effective_args_preview'].includes(row.id)) || controls['provider-previews']?.some(p=>row.id==='fields.compat_'+p+'_import');
  if (controls['provider-roundtrip']?.length===5 && ['validation_min_length','validation_max_length','validation_min','validation_max','choices_static'].includes(row.id.replace('fields.behavior.',''))) matches.push(['imported settings','advanced provider assertions']);
  row.browser = controls['browser-results']?.[row.id];
  if (row.browser) assert.deepEqual(row.browser.checks,row.runtime,'UI and runtime disagree on '+row.id);
  if (['fields.behavior.validation_email','fields.behavior.validation_url'].includes(row.id)) {
    row.execution = 'WordPress accepted a valid input and rejected invalid input';
  }
  if (['fields.compat.dry_run','fields.compat.mapping_preview'].includes(row.id) && controls['profile-verified']?.length) {
    row.execution = 'Preview checked before append and cancellation left the draft unchanged';
  }
  const cptChecks = {
    'cpt.compat.import_cpt_ui':'Confirmed draft reloaded through WordPress and verified separately in an isolated repository',
    'cpt.soft.labels_autogenerate':'Automatic label generated and reset in the Free projector',
    'cpt.soft.effective_args_preview':'Editor preview JSON matched the saved rewrite, block lock and editor support',
    'cpt.soft.url_preview':'Plain and custom URLs checked in browser before and after reopening',
    'cpt.supports.feature_args':'Registered schema projected in PHP. See the paired browser evidence for Editor Notes.'
  };
  if(cptChecks[row.id]) row.execution=cptChecks[row.id];
  row.scenarios = [];
  const direct = {
    'fields.behavior.rest_auth': 'WordPress meta auth callback accepts explicit owner, rejects subscriber and anonymous regardless of current user',
    'fields.behavior.storage_single': 'WordPress scalar metadata: write, uncached read, native shape, reset',
    'fields.behavior.storage_serialized': 'WordPress clone aggregate: write, uncached read, single array row, reset',
    'fields.behavior.value_raw': 'WordPress native metadata read checked independently of normalized result',
    'fields.behavior.validation_email': 'WordPress valid email saved, invalid write rejected, original unchanged, reset',
    'columns.export.formula_injection': 'CSV formula markers neutralized and Unicode retained'
  };
  if (direct[row.id]) row.scenarios.push({kind:'wordpress-execution',detail:direct[row.id]});
  row.evidence = matches;
  row.persistence = matches.length ? 'saved-and-reloaded' : preview ? 'preview-only' : 'unverified';

}
assert.deepEqual(controls['field-instructions'], ['fields.field.instructions']);
assert.equal(controls['style-revisions']?.length,5);
assert.equal(controls['relation-policies']?.length,4);
assert.ok(controls['columns-verified'].includes('columns.text.truncate'));
const restoredControlKeys = Object.fromEntries(Object.entries(controls).filter(([key]) =>
  ['cpt','columns','relations'].includes(key) || /^fields-/.test(key)));
const {totals, review} = reconcile(rows);
console.log('OPTION_REVIEW',JSON.stringify(review));
writeFileSync(join(dir,'results.json'),JSON.stringify({registryTotals,totals,review,restoredControlKeys,rows},null,2));
assert.equal(Object.keys(controls['browser-results']??{}).length,650);
console.log('OPTION_EVIDENCE',JSON.stringify(totals));
console.log('MATCHED_IDS',rows.filter(x=>x.persistence!=='unverified').map(x=>x.id).join(','));
for (const key of ['relations','columns','columns-verified','cpt','provider-previews','provider-roundtrip','fields-text']) assert.ok(controls[key]?.length, 'Missing runtime capture '+key);
assert.equal(Object.keys(controls).filter(key=>key.startsWith('fields-')).length,23);
