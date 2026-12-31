<?php

declare(strict_types=1);

if (!defined('ABSPATH')) {
    define('ABSPATH', dirname(__DIR__, 2) . '/');
}

$dsn = getenv('WPE_TEST_MYSQL_DSN') ?: '';
if ($dsn === '') {
    fwrite(STDOUT, "WPEssential Relations edge persistence integration SKIP (no DSN)\n");
    exit(0);
}

$root = dirname(__DIR__, 2);

require_once __DIR__ . '/free-root.php';
spl_autoload_register(static function (string $class) use ($root): void {
    $prefix = 'WPEssential\\';
    if (!str_starts_with($class, $prefix)) return;
    $relative = substr($class, strlen($prefix));
    $path = $root . '/frameworks/' . str_replace('\\', '/', $relative) . '.php';
    if (is_file($path)) require $path;
});

use WPEssential\Modules\Relations\Migrations\AllowNonUniqueRelationEdgeTuplesMigration;
use WPEssential\Modules\Relations\Migrations\CreateRelationEdgeTablesMigration;
use WPEssential\Modules\Relations\RelationDefinitionAbilityHandler;
use WPEssential\Modules\Relations\RelationDefinitionMutationRepository;
use WPEssential\Modules\Relations\RelationDefinitionNormalizer;
use WPEssential\Modules\Relations\RelationDefinitionValidationService;
use WPEssential\Modules\Relations\RelationEdge;
use WPEssential\Modules\Relations\RelationEdgeScope;
use WPEssential\Modules\Relations\RelationEdgeTableNames;
use WPEssential\Modules\Relations\WpdbRelationEdgeGateway;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Auth\Principal;
use WPEssential\Platform\Database\DatabaseAdapterInterface;
use WPEssential\Platform\Definitions\Definition;
use WPEssential\Platform\Definitions\DefinitionStatus;
use WPEssential\Platform\Definitions\InMemoryDefinitionRepository;

function relationEdgeExpect(bool $condition, string $message): void
{
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

final class RelationEdgePdoDatabaseAdapter implements DatabaseAdapterInterface
{
    private string $error = '';

    public function __construct(private readonly PDO $pdo) {}
    public function networkTablePrefix(): string { return 'wpetest_'; }
    public function charsetCollate(): string { return 'DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'; }
    public function prepare(string $query, mixed ...$args): string
    {
        $index = 0;
        $result = preg_replace_callback('/%[ds]/', function (array $match) use (&$index, $args): string {
            if (!array_key_exists($index, $args)) throw new RuntimeException('Missing SQL prepare argument.');
            $value = $args[$index++];
            return $match[0] === '%d' ? (string) (int) $value : $this->pdo->quote((string) $value);
        }, $query);
        if (!is_string($result) || $index !== count($args)) throw new RuntimeException('SQL prepare argument mismatch.');
        return $result;
    }
    public function getRow(string $query): ?array
    {
        $statement = $this->pdo->query($query);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
    public function getResults(string $query): array
    {
        $statement = $this->pdo->query($query);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }
    public function getVar(string $query): mixed
    {
        $statement = $this->pdo->query($query);
        $value = $statement->fetchColumn();
        return $value === false ? null : $value;
    }
    public function query(string $query): int|bool
    {
        try {
            $this->error = '';
            return $this->pdo->exec($query);
        } catch (Throwable $error) {
            $this->error = $error->getMessage();
            throw $error;
        }
    }
    public function insert(string $table, array $data, array $formats = []): bool
    {
        if (preg_match('/^[A-Za-z0-9_]+$/', $table) !== 1) throw new RuntimeException('Unsafe test table name.');
        foreach (array_keys($data) as $column) {
            if (preg_match('/^[A-Za-z0-9_]+$/', (string) $column) !== 1) throw new RuntimeException('Unsafe test column name.');
        }
        $columns = array_keys($data);
        $sql = sprintf(
            'INSERT INTO `%s` (`%s`) VALUES (%s)',
            $table,
            implode('`,`', $columns),
            implode(',', array_fill(0, count($columns), '?')),
        );
        try {
            $this->error = '';
            return $this->pdo->prepare($sql)->execute(array_values($data));
        } catch (Throwable $error) {
            $this->error = $error->getMessage();
            throw $error;
        }
    }
    public function lastError(): string { return $this->error; }
    public function beginTransaction(): void { if (!$this->pdo->beginTransaction()) throw new RuntimeException('Unable to begin transaction.'); }
    public function commit(): void { if (!$this->pdo->commit()) throw new RuntimeException('Unable to commit transaction.'); }
    public function rollBack(): void { if ($this->pdo->inTransaction() && !$this->pdo->rollBack()) throw new RuntimeException('Unable to roll back transaction.'); }
}

$pdo = new PDO(
    $dsn,
    getenv('WPE_TEST_MYSQL_USER') ?: 'root',
    getenv('WPE_TEST_MYSQL_PASSWORD') ?: 'root',
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
);
$database = new RelationEdgePdoDatabaseAdapter($pdo);
$tables = new RelationEdgeTableNames($database);
$pdo->exec("DROP TABLE IF EXISTS `{$tables->state}`");
$pdo->exec("DROP TABLE IF EXISTS `{$tables->edges}`");
(new CreateRelationEdgeTablesMigration($database))->apply();
(new AllowNonUniqueRelationEdgeTuplesMigration($database))->apply();

$relationId = '11111111-1111-4111-8111-111111111111';
$edgeId = '22222222-2222-4222-8222-222222222222';
$duplicateId = '33333333-3333-4333-8333-333333333333';
$rollbackId = '44444444-4444-4444-8444-444444444444';
$now = '2026-09-02 00:00:00.123456';
$scope = RelationEdgeScope::site(7, 701);
$gateway = new WpdbRelationEdgeGateway($database, $scope, static fn (): string => $now);

relationEdgeExpect($gateway->beginRelationMutation($relationId) === 0, 'first mutation revision must start at zero');
$gateway->insertEdge(new RelationEdge($edgeId, $relationId, 31, 41, $now, $now));
relationEdgeExpect($gateway->completeRelationMutation($relationId, 0) === 1, 'first committed mutation must advance revision to one');
relationEdgeExpect($gateway->revision($relationId) === 1, 'committed revision must persist');
relationEdgeExpect($gateway->findById($edgeId)?->toObjectId === 41, 'edge id lookup must round-trip persisted row');
relationEdgeExpect(count($gateway->bySource($relationId, 31)) === 1, 'source lookup must return persisted edge');
relationEdgeExpect(count($gateway->byTarget($relationId, 41)) === 1, 'target lookup must return persisted edge');

$otherSite = new WpdbRelationEdgeGateway($database, RelationEdgeScope::site(7, 702), static fn (): string => $now);
$network = new WpdbRelationEdgeGateway($database, RelationEdgeScope::network(7), static fn (): string => $now);
relationEdgeExpect($otherSite->findById($edgeId) === null, 'edge rows must be site isolated');
relationEdgeExpect($network->findById($edgeId) === null, 'network scope must not see site edges');
relationEdgeExpect($otherSite->revision($relationId) === 0, 'site mutation revisions must be isolated');
relationEdgeExpect($network->revision($relationId) === 0, 'network mutation revisions must be isolated from site revisions');

relationEdgeExpect($otherSite->beginRelationMutation($relationId) === 0, 'other site must start an independent revision');
$otherSite->insertEdge(new RelationEdge($edgeId, $relationId, 51, 61, $now, $now));
relationEdgeExpect($otherSite->completeRelationMutation($relationId, 0) === 1, 'other site revision must advance independently');
relationEdgeExpect($otherSite->findById($edgeId)?->toObjectId === 61, 'same edge id must resolve inside the second site scope');
relationEdgeExpect($gateway->findById($edgeId)?->toObjectId === 41, 'second site write must not overwrite first site edge');

relationEdgeExpect($network->beginRelationMutation($relationId) === 0, 'network scope must start an independent revision');
$network->insertEdge(new RelationEdge($edgeId, $relationId, 71, 81, $now, $now));
relationEdgeExpect($network->completeRelationMutation($relationId, 0) === 1, 'network revision must advance independently');
relationEdgeExpect($network->findById($edgeId)?->toObjectId === 81, 'same edge id must resolve inside network scope');
relationEdgeExpect($otherSite->findById($edgeId)?->toObjectId === 61, 'network write must not overwrite site-scoped edge');
relationEdgeExpect($gateway->revision($relationId) === 1, 'site 701 revision must remain independent after other scope writes');
relationEdgeExpect($otherSite->revision($relationId) === 1, 'site 702 revision must remain independent after network write');
relationEdgeExpect($network->revision($relationId) === 1, 'network revision must remain independently readable');

relationEdgeExpect($gateway->beginRelationMutation($relationId) === 1, 'duplicate tuple mutation must lock current revision');
$gateway->insertEdge(new RelationEdge($duplicateId, $relationId, 31, 41, $now, $now));
relationEdgeExpect($gateway->completeRelationMutation($relationId, 1) === 2, 'duplicate tuple commit must advance revision');
$edgeCount = (int) $pdo->query("SELECT COUNT(*) FROM `{$tables->edges}` WHERE network_id = 7 AND site_id = 701")->fetchColumn();
relationEdgeExpect($edgeCount === 2, 'relaxed storage must persist two distinct edges for one tuple');
relationEdgeExpect($gateway->findById($duplicateId)?->toObjectId === 41, 'duplicate tuple edge must retain independent edge identity');

$definitionRepository = new InMemoryDefinitionRepository();
$normalizer = new RelationDefinitionNormalizer();
$validation = new RelationDefinitionValidationService($normalizer);
$relationPayload = $normalizer->normalize([
    'relation_key' => 'book_authors',
    'title' => 'Book Authors',
    'cardinality' => 'many_to_many',
    'direction' => [
        'reciprocal' => false,
        'bidirectional_traversal' => true,
    ],
    'from' => [
        'object_type' => 'post',
        'object_subtype' => 'book',
        'label' => 'Books',
    ],
    'to' => [
        'object_type' => 'user',
        'label' => 'Authors',
    ],
    'bounds' => [
        'from_min' => 0,
        'from_max' => null,
        'to_min' => 0,
        'to_max' => null,
    ],
    'unique_edge' => false,
], false);
$definitionRepository->save(new Definition(
    id: $relationId,
    slug: 'relation-book-authors',
    type: RelationDefinitionNormalizer::DEFINITION_TYPE,
    schemaVersion: 1,
    ownerSurfaceId: RelationDefinitionNormalizer::OWNER_SURFACE_ID,
    status: DefinitionStatus::Draft,
    payload: $relationPayload,
    revision: 1,
));
$guardedDefinitions = new RelationDefinitionMutationRepository(
    $definitionRepository,
    $gateway,
    $database,
    $scope,
);
$saveDefinition = new RelationDefinitionAbilityHandler(
    $guardedDefinitions,
    $normalizer,
    $validation,
    RelationDefinitionAbilityHandler::SAVE,
);
$upgradePayload = $relationPayload;
$upgradePayload['unique_edge'] = true;
$transitionRejected = false;
try {
    $saveDefinition->handle([
        'id' => $relationId,
        'expected_revision' => 1,
        'payload' => $upgradePayload,
    ], new ExecutionContext(new Principal(1), 701));
} catch (InvalidArgumentException $error) {
    $transitionRejected = str_contains($error->getMessage(), 'persisted duplicate source/target tuples');
}
relationEdgeExpect($transitionRejected, 'false-to-true unique_edge transition must fail closed while duplicate tuples persist');
$persistedDefinition = $definitionRepository->get($relationId);
relationEdgeExpect($persistedDefinition?->revision === 1, 'rejected uniqueness transition must not advance definition revision');
relationEdgeExpect(($persistedDefinition?->payload['unique_edge'] ?? null) === false, 'rejected uniqueness transition must preserve unique_edge=false');
relationEdgeExpect($gateway->revision($relationId) === 2, 'rejected uniqueness transition must roll back without advancing edge revision');

relationEdgeExpect($gateway->beginRelationMutation($relationId) === 2, 'rollback test must lock revision two');
$gateway->insertEdge(new RelationEdge($rollbackId, $relationId, 32, 42, $now, $now));
$gateway->rollbackRelationMutation();
$edgeCount = (int) $pdo->query("SELECT COUNT(*) FROM `{$tables->edges}` WHERE network_id = 7 AND site_id = 701")->fetchColumn();
relationEdgeExpect($gateway->countsForRelations([$relationId, $relationId, $rollbackId]) === [$relationId => 2, $rollbackId => 0], 'batched counts must deduplicate IDs, zero missing relations and exclude other scopes');
relationEdgeExpect($gateway->countBySource($relationId, 32) === 0 && $gateway->countByTarget($relationId, 42) === 0, 'rolled-back endpoints must not contribute to either count');
relationEdgeExpect($gateway->bySource($relationId, 32) === [] && $gateway->byTarget($relationId, 42) === [], 'rolled-back edges must be absent in both traversal directions');
relationEdgeExpect($edgeCount === 2, 'explicit rollback must discard only the uncommitted edge');
relationEdgeExpect($gateway->revision($relationId) === 2, 'explicit rollback must preserve mutation revision');

relationEdgeExpect($gateway->beginRelationMutation($relationId) === 2, 'delete mutation must lock revision two');
relationEdgeExpect($gateway->deleteEdge($relationId, $edgeId), 'edge-id delete must remove one selected duplicate tuple edge');
relationEdgeExpect($gateway->completeRelationMutation($relationId, 2) === 3, 'delete commit must advance revision to three');
foreach ([$gateway, $otherSite, $network] as $scopedGateway) {
    relationEdgeExpect($scopedGateway->countsForRelations([$relationId]) === [$relationId => 1], 'each scope must have one remaining edge');
}
relationEdgeExpect(array_column($gateway->bySource($relationId, 31), 'edgeId') === [$duplicateId], 'source traversal must retain the surviving duplicate only');
relationEdgeExpect(array_column($gateway->byTarget($relationId, 41), 'edgeId') === [$duplicateId], 'target traversal must retain the same surviving duplicate');
relationEdgeExpect($gateway->findById($edgeId) === null, 'selected edge must no longer resolve');
relationEdgeExpect($gateway->findById($duplicateId)?->toObjectId === 41, 'sibling duplicate tuple edge must remain intact');
relationEdgeExpect($otherSite->findById($edgeId)?->toObjectId === 61, 'site 701 delete must not remove same edge id from site 702');
relationEdgeExpect($network->findById($edgeId)?->toObjectId === 81, 'site 701 delete must not remove same edge id from network scope');

$upgraded = $saveDefinition->handle([
    'id' => $relationId,
    'expected_revision' => 1,
    'payload' => $upgradePayload,
], new ExecutionContext(new Principal(1), 701))['definition'];
relationEdgeExpect(($upgraded['payload']['unique_edge'] ?? null) === true, 'unique_edge transition must succeed after duplicate tuples are reconciled');
relationEdgeExpect(($upgraded['revision'] ?? null) === 2, 'successful uniqueness transition must advance definition revision');
relationEdgeExpect($gateway->revision($relationId) === 4, 'successful uniqueness transition must advance edge mutation revision under the same lock');

$second = new PDO(
    $dsn,
    getenv('WPE_TEST_MYSQL_USER') ?: 'root',
    getenv('WPE_TEST_MYSQL_PASSWORD') ?: 'root',
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
);
$second->exec('SET SESSION innodb_lock_wait_timeout = 1');
$otherWriter = new WpdbRelationEdgeGateway(new RelationEdgePdoDatabaseAdapter($second), $scope, static fn (): string => $now);
relationEdgeExpect($gateway->beginRelationMutation($relationId) === 4, 'first writer must own revision four');
try {
    relationEdgeExpect($gateway->deleteEdge($relationId, $duplicateId), 'stage a deletion before checking isolation');
    relationEdgeExpect($otherWriter->countBySource($relationId, 31) === 1, 'uncommitted deletion must remain invisible to other readers');
    $blocked = false;
    try {
        $otherWriter->beginRelationMutation($relationId);
    } catch (PDOException $failure) {
        if (($failure->errorInfo[1] ?? null) !== 1205) throw $failure;
        $blocked = true;
    }
    relationEdgeExpect($blocked && !$second->inTransaction(), 'competing writer must time out and release its transaction');
} finally {
    $gateway->rollbackRelationMutation();
}
relationEdgeExpect($otherWriter->beginRelationMutation($relationId) === 4, 'writer must recover after lock release');
relationEdgeExpect($otherWriter->deleteEdge($relationId, $duplicateId), 'stage a stale write');
try {
    $otherWriter->completeRelationMutation($relationId, 3);
    throw new LogicException('stale revision was accepted');
} catch (RuntimeException $failure) {
    relationEdgeExpect(str_contains($failure->getMessage(), 'locked revision'), 'stale commit failed for unexpected reason');
}
relationEdgeExpect(!$second->inTransaction() && $gateway->revision($relationId) === 4, 'stale commit must roll back');
relationEdgeExpect($gateway->countByTarget($relationId, 41) === 1 && $gateway->countBySource($relationId, 31) === 1, 'both directions must retain the original edge');
echo "RELATION_WRITER_ISOLATION_PASS\n";

$pdo->exec("DROP TABLE IF EXISTS `{$tables->state}`");
$pdo->exec("DROP TABLE IF EXISTS `{$tables->edges}`");
fwrite(STDOUT, "WPEssential Relations edge persistence integration PASS\n");
