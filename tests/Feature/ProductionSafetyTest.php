<?php

namespace Tests\Feature;

use App\Http\Middleware\WebSecurityHeaders;
use App\Providers\AppServiceProvider;
use Database\Seeders\DatabaseSeeder;
use RuntimeException;
use Tests\TestCase;

class ProductionSafetyTest extends TestCase
{
    public function test_web_responses_cannot_be_framed_by_other_sites(): void
    {
        $response = $this->get('/health')->assertOk();

        foreach (WebSecurityHeaders::HEADERS as $name => $value) {
            $this->assertSame($value, $response->headers->get($name), $name);
        }
        $this->assertStringContainsString("frame-ancestors 'self'", (string) $response->headers->get('Content-Security-Policy'));
    }

    public function test_nginx_snippet_matches_the_laravel_headers(): void
    {
        $snippet = file_get_contents(base_path('infrastructure/nginx/security-headers.conf'));

        foreach (WebSecurityHeaders::HEADERS as $name => $value) {
            $this->assertStringContainsString("add_header {$name} \"{$value}\" always;", $snippet, $name);
        }
    }

    public function test_demo_accounts_are_not_seeded_on_staging(): void
    {
        $this->app->detectEnvironment(fn () => 'staging');

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Refusing to seed demo data outside local and testing environments.');

        $this->app->call([new DatabaseSeeder, 'run']);
    }

    public function test_production_refuses_to_boot_with_debug_enabled(): void
    {
        $this->app->detectEnvironment(fn () => 'production');
        config(['marketplace.cookie_secure' => true, 'marketplace.jwt_secret' => str_repeat('x', 40), 'app.debug' => true]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('set APP_DEBUG=false');

        (new AppServiceProvider($this->app))->boot();
    }
}
