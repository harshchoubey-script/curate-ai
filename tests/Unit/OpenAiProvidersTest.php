<?php

namespace Tests\Unit;

use App\Services\AI\Providers\OpenAiOpinionSummarizer;
use App\Services\AI\Providers\OpenAiSttProvider;
use App\Services\AI\Providers\OpenAiTryOnProvider;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class OpenAiProvidersTest extends TestCase
{
    public function test_openai_tryon_provider_decodes_base64_image(): void
    {
        $personFile = tempnam(sys_get_temp_dir(), 'p_');
        $garmentFile = tempnam(sys_get_temp_dir(), 'g_');
        file_put_contents($personFile, 'person');
        file_put_contents($garmentFile, 'garment');

        Http::fake([
            'https://api.openai.com/v1/images/edits' => Http::response([
                'data' => [
                    ['b64_json' => base64_encode('openai-png-bytes')],
                ],
            ], 200),
        ]);

        $provider = new OpenAiTryOnProvider('sk-test', 'gpt-image-2.5-sunburst');
        $res = $provider->generateLook($personFile, $garmentFile, ['category' => 'saree', 'title' => 'Red Silk']);

        @unlink($personFile);
        @unlink($garmentFile);

        $this->assertEquals('openai', $res->provider);
        $this->assertEquals('openai-png-bytes', $res->imageBytes);
    }

    public function test_openai_stt_and_summarizer_parse_structured_responses(): void
    {
        $audioFile = tempnam(sys_get_temp_dir(), 'a_');
        file_put_contents($audioFile, 'audio');

        Http::fake([
            'https://api.openai.com/v1/audio/transcriptions' => Http::response([
                'text' => 'Yeh saree ka border bahut sundar hai',
            ], 200),
            'https://api.openai.com/v1/chat/completions' => Http::sequence()
                ->push([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'detected_language' => 'hinglish',
                                'english_translation' => 'This saree border is very beautiful',
                            ]),
                        ],
                    ]],
                ])
                ->push([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'summary_text' => '1 positive opinion recorded.',
                                'explicit_votes' => ['love' => 1, 'like' => 0, 'maybe' => 0, 'no' => 0],
                                'inferred_sentiment' => ['positive' => 1, 'mixed_or_suggestions' => 0, 'negative' => 0],
                                'positives' => ['Mummy: beautiful border'],
                                'concerns_and_disagreements' => [],
                                'suggested_next_step' => 'Compare in MyTray.',
                            ]),
                        ],
                    ]],
                ]),
        ]);

        $stt = new OpenAiSttProvider('sk-test');
        $trans = $stt->transcribe($audioFile);
        @unlink($audioFile);

        $this->assertEquals('openai', $trans->provider);
        $this->assertEquals('hinglish', $trans->detectedLanguage);
        $this->assertEquals('This saree border is very beautiful', $trans->translatedText);

        $summarizer = new OpenAiOpinionSummarizer('sk-test');
        $summary = $summarizer->summarize([['sender_name' => 'Mummy', 'body' => 'Beautiful border', 'vote_value' => 'love']], 'all_opinions', 'en');

        $this->assertEquals('openai', $summary->provider);
        $this->assertEquals(1, $summary->structuredPayload['explicit_votes']['love']);
    }
}
