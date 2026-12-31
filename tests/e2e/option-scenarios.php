<?php
declare(strict_types=1);

// PHPUnit writes its evidence before this script runs.
// Never count failed, skipped, or assertion-free cases as coverage.
$document = new DOMDocument();
if (!$document->load($argv[1], LIBXML_NONET)) {
    throw new RuntimeException('Cannot read PHPUnit evidence.');
}
$passed = [];
foreach ($document->getElementsByTagName('testcase') as $case) {
    $class = $case->getAttribute('class') ?: $case->getAttribute('classname');
    $name = $case->getAttribute('name');
    if ($class === '' || $name === '' || (int) $case->getAttribute('assertions') < 1) {
        continue;
    }
    foreach (['failure', 'error', 'skipped', 'warning'] as $bad) {
        if ($case->getElementsByTagName($bad)->length > 0) {
            continue 2;
        }
    }
    $passed[$class . '::' . $name] = (int) $case->getAttribute('assertions');
}
echo json_encode($passed, JSON_THROW_ON_ERROR);
