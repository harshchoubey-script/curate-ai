<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title inertia>{{ config('app.name', 'Curate AI') }}</title>
        @isset($productCard)
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="{{ $productCard['shop'] }}" />
            <meta property="og:title" content="{{ $productCard['title'] }}" />
            <meta property="og:description" content="{{ $productCard['description'] }}" />
            <meta property="og:image" content="{{ $productCard['image'] }}" />
            <meta property="og:url" content="{{ $productCard['url'] }}" />
        @endisset
        <link rel="preconnect" href="https://fonts.bunny.net" />
        <link href="https://fonts.bunny.net/css?family=instrument-sans:400,500,600,700|playfair-display:600,700&display=swap" rel="stylesheet" />
        @routes
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx'])
        @inertiaHead
    </head>
    <body class="bg-[#FAF7F2] text-[#141115] antialiased selection:bg-[#8B1E3F]/15 selection:text-[#8B1E3F]">
        @inertia
    </body>
</html>
