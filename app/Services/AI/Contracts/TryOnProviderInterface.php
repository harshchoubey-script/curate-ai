<?php

namespace App\Services\AI\Contracts;

use App\Services\AI\DTO\TryOnResult;

interface TryOnProviderInterface
{
    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult;
}
