<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\DTO\SummaryResult;

class MockOpinionSummarizer implements OpinionSummarizerInterface
{
    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult
    {
        $votes = ['love' => 0, 'like' => 0, 'maybe' => 0, 'no' => 0];
        $sentiment = ['positive' => 0, 'mixed_or_suggestions' => 0, 'negative' => 0];
        $positives = [];
        $disagreements = [];
        $participants = [];

        foreach ($messagesPayload as $item) {
            $sender = (string) ($item['sender_name'] ?? 'Guest');
            $participants[$sender] = true;

            if (! empty($item['vote_value']) && isset($votes[$item['vote_value']])) {
                $votes[$item['vote_value']]++;
            }

            $text = trim((string) ($item['translated_text'] ?: $item['transcript'] ?: $item['body'] ?: ''));
            if ($text === '') {
                continue;
            }

            $lower = strtolower($text);
            $hasConcern = str_contains($lower, 'darker')
                || str_contains($lower, 'alternative')
                || str_contains($lower, 'another')
                || str_contains($lower, 'prefer ')
                || str_contains($lower, 'too ')
                || str_contains($lower, 'not sure')
                || str_contains($lower, 'expensive')
                || str_contains($lower, 'but ');

            $hasPositive = str_contains($lower, 'beautiful')
                || str_contains($lower, 'lovely')
                || str_contains($lower, 'suitable')
                || str_contains($lower, 'prefer this')
                || str_contains($lower, 'classy')
                || str_contains($lower, 'love')
                || str_contains($lower, 'great')
                || str_contains($lower, 'like');

            if ($hasConcern && ! $hasPositive) {
                $sentiment['mixed_or_suggestions']++;
                $disagreements[] = "{$sender}: {$text}";
            } elseif ($hasPositive) {
                $sentiment['positive']++;
                $positives[] = "{$sender}: {$text}";
                if ($hasConcern) {
                    $disagreements[] = "{$sender} also noted: {$text}";
                }
            } else {
                $sentiment['mixed_or_suggestions']++;
            }
        }

        $participantCount = count($participants);
        $totalExplicitVotes = array_sum($votes);
        $positiveTotal = $sentiment['positive'] + $votes['love'] + $votes['like'];

        if ($locale === 'hi') {
            $summaryText = $participantCount === 0
                ? 'इस दायरे में अभी तक कोई प्रतिक्रिया नहीं मिली है।'
                : "{$participantCount} लोगों की प्रतिक्रियाएँ शामिल हैं ({$positiveTotal} सकारात्मक संकेत, {$totalExplicitVotes} स्पष्ट वोट)। "
                    .(count($disagreements) > 0
                        ? 'कुछ अलग सुझाव भी मिले हैं — अंतिम निर्णय से पहले इनकी तुलना करें।'
                        : 'अधिकांश राय इस लुक के पक्ष में हैं।');
            $nextStep = count($disagreements) > 0
                ? 'खरीदने से पहले सुझाए गए विकल्प या शेड की MyTray में तुलना करें।'
                : 'अन्य शॉर्टलिस्ट किए गए विकल्पों से तुलना करके फाइनल चयन करें।';
        } else {
            $summaryText = $participantCount === 0
                ? 'No feedback messages are available in this selected scope yet.'
                : "{$participantCount} participant(s) weighed in across this scope ({$sentiment['positive']} positive comments, {$sentiment['mixed_or_suggestions']} suggestions/mixed notes, and {$totalExplicitVotes} explicit vote(s)). "
                    .(count($disagreements) > 0
                        ? 'Not everyone agrees on every detail — dissenting suggestions are preserved below.'
                        : 'Overall feedback leans positive for this look.');
            $nextStep = count($disagreements) > 0
                ? 'Compare this look side-by-side in MyTray against the suggested alternative before finalizing.'
                : 'Proceed to compare pricing and notes in MyTray before making the final choice.';
        }

        return new SummaryResult(
            summaryText: $summaryText,
            structuredPayload: [
                'scope' => $scopeType,
                'participant_count' => $participantCount,
                'explicit_votes' => $votes,
                'inferred_sentiment' => $sentiment,
                'positives' => array_slice($positives, 0, 5),
                'concerns_and_disagreements' => array_slice($disagreements, 0, 5),
                'suggested_next_step' => $nextStep,
            ],
            provider: 'mock',
        );
    }
}
