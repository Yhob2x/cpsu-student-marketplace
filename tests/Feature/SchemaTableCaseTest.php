<?php

namespace Tests\Feature;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use ReflectionClass;
use RuntimeException;
use Tests\TestCase;

/**
 * Linux MySQL compares table names case-sensitively, while Windows dev hosts do not.
 * Every model must find its table under exactly the name it queries.
 */
class SchemaTableCaseTest extends TestCase
{
    public function test_every_model_table_exists_with_exact_case(): void
    {
        if (DB::getDatabaseName() !== 'cpsu_marketplace_laravel_test' || (int) config('database.connections.mysql.port') !== 33077) {
            throw new RuntimeException('Refusing to run: tests must target the disposable database.');
        }

        if ((int) DB::selectOne('SELECT @@lower_case_table_names AS v')->v === 1) {
            $this->markTestSkipped('This server stores every table name in lowercase, so case cannot be checked.');
        }

        $tables = array_map(fn ($row) => $row->n, DB::select(
            'SELECT TABLE_NAME AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'
        ));

        $missing = [];
        foreach (glob(app_path('Models/*.php')) as $file) {
            $class = 'App\\Models\\'.basename($file, '.php');
            $reflection = new ReflectionClass($class);
            if ($reflection->isAbstract() || ! $reflection->isSubclassOf(Model::class)) {
                continue;
            }
            $table = (new $class)->getTable();
            if (! in_array($table, $tables, true)) {
                $missing[] = "{$class} -> {$table}";
            }
        }

        $this->assertSame([], $missing, 'Tables missing under their exact model name');
    }
}
