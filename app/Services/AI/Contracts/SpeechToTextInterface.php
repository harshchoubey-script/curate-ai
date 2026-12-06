<?php

namespace App\Services\AI\Contracts;

use App\Services\AI\DTO\TranscriptionResult;

interface SpeechToTextInterface
{
    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult;
}
