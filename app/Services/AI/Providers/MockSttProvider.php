<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\DTO\TranscriptionResult;

class MockSttProvider implements SpeechToTextInterface
{
    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult
    {
        $lookTitle = $options['look_title'] ?? 'this look';

        return new TranscriptionResult(
            transcript: "Yeh {$lookTitle} ka colour aur zari work wedding ke liye kaafi classy lag raha hai.",
            translatedText: "The colour and zari work on {$lookTitle} looks very classy for the wedding.",
            detectedLanguage: 'hinglish',
            provider: 'mock',
        );
    }
}
