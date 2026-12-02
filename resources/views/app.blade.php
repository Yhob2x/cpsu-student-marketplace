<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="description" content="Browse handmade goods, pre-loved items and student services from the CPSU community." />
  <meta name="theme-color" content="#0B6B3A" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="CPSU Market" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
  <title>CPSU Student Marketplace &amp; Services</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  @viteReactRefresh
  @vite('resources/js/app.tsx')
  @unless (Vite::isRunningHot())
    @php
      $initialRoute = match (true) {
          request()->is('explore') => 'resources/js/pages/explore.tsx',
          request()->is('listings/*') => 'resources/js/pages/listings/show.tsx',
          request()->is('store/*', 'stores/*') => 'resources/js/pages/stores/show.tsx',
          default => null,
      };
    @endphp
    @if ($initialRoute)
      <link rel="modulepreload" href="{{ Vite::asset($initialRoute) }}" />
    @endif
  @endunless
</head>
<body><div id="root"></div></body>
</html>
