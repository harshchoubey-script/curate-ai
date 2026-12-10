<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\DTO\SummaryResult;

class MockOpinionSummarizer implements OpinionSummarizerInterface
{
    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult
    {
        $votes = ['love' => 0, 'like' => 0, 'maybe' => 0, 'no' => 0];
        $votersByVote = ['love' => [], 'like' => [], 'maybe' => [], 'no' => []];
        $voterDetails = [];
        $comparisonTallies = [];
        $totalComparisonVotes = 0;
        $sentiment = ['positive' => 0, 'mixed_or_suggestions' => 0, 'negative' => 0];
        $positives = [];
        $disagreements = [];
        $participants = [];

        foreach ($messagesPayload as $item) {
            $sender = trim((string) ($item['sender_name'] ?? 'Guest')) ?: 'Guest';
            $participants[$sender] = true;

            if (! empty($item['vote_value']) && isset($votes[$item['vote_value']])) {
                $voteKey = (string) $item['vote_value'];
                $votes[$voteKey]++;
                if (! in_array($sender, $votersByVote[$voteKey], true)) {
                    $votersByVote[$voteKey][] = $sender;
                }
                $voterDetails[] = [
                    'voter' => $sender,
                    'vote' => $voteKey,
                    'look_title' => $item['look_title'] ?? null,
                    'room_name' => $item['room_name'] ?? null,
                ];
            }

            if (($item['message_type'] ?? null) === 'comparison_vote' && ! empty($item['comparison_option'])) {
                $optLabel = (string) $item['comparison_option'];
                $optName = trim((string) ($item['comparison_item_name'] ?? ''));
                $tallyKey = $optName !== '' ? "{$optLabel} ({$optName})" : $optLabel;
                if (! isset($comparisonTallies[$tallyKey])) {
                    $comparisonTallies[$tallyKey] = [];
                }
                if (! in_array($sender, $comparisonTallies[$tallyKey], true)) {
                    $comparisonTallies[$tallyKey][] = $sender;
                }
                $totalComparisonVotes++;
                $positives[] = "{$sender} voted {$tallyKey}";

                continue;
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
        $totalExplicitVotes = array_sum($votes) + $totalComparisonVotes;
        $positiveTotal = $sentiment['positive'] + $votes['love'] + $votes['like'] + $totalComparisonVotes;

        $voteAttributionParts = [];
        $voteLabelsEn = ['love' => 'Love', 'like' => 'Like', 'maybe' => 'Maybe', 'no' => 'Skip'];
        $voteLabelsHi = ['love' => 'पसंद (Love)', 'like' => 'अच्छा (Like)', 'maybe' => 'शायद (Maybe)', 'no' => 'नापसंद (Pass)'];
        foreach ($votes as $key => $count) {
            if ($count > 0) {
                $names = implode(', ', $votersByVote[$key]);
                $label = $locale === 'hi' ? $voteLabelsHi[$key] : $voteLabelsEn[$key];
                $voteAttributionParts[] = "{$label}: {$count} ({$names})";
            }
        }

        $pollAttributionParts = [];
        foreach ($comparisonTallies as $optionTitle => $optionVoters) {
            $pollAttributionParts[] = $optionTitle.' — '.count($optionVoters).' ('.implode(', ', $optionVoters).')';
        }

        if ($locale === 'hi') {
            $summaryText = $participantCount === 0
                ? 'इस दायरे में अभी तक कोई प्रतिक्रिया या वोट नहीं मिला है।'
                : "{$participantCount} लोगों की प्रतिक्रियाएँ शामिल हैं ({$positiveTotal} सकारात्मक संकेत, {$totalExplicitVotes} स्पष्ट वोट)।"
                    .(count($voteAttributionParts) > 0 ? ' वोट विवरण: '.implode(' · ', $voteAttributionParts).'।' : '')
                    .(count($pollAttributionParts) > 0 ? ' तुलना पोल: '.implode(' | ', $pollAttributionParts).'।' : '')
                    .' '
                    .(count($disagreements) > 0
                        ? 'कुछ अलग सुझाव भी मिले हैं — अंतिम निर्णय से पहले इनकी तुलना करें।'
                        : 'अधिकांश राय इस लुक के पक्ष में हैं।');
            $nextStep = count($disagreements) > 0
                ? 'खरीदने से पहले सुझाए गए विकल्प या शेड की तुलना करें।'
                : 'सबसे अधिक वोट वाले विकल्प को चुनकर फाइनल निर्णय लें।';
        } else {
            $summaryText = $participantCount === 0
                ? 'No feedback messages or votes are available in this selected scope yet.'
                : "{$participantCount} participant(s) weighed in across this scope ({$sentiment['positive']} positive comments, {$sentiment['mixed_or_suggestions']} suggestions/mixed notes, and {$totalExplicitVotes} explicit vote(s))."
                    .(count($voteAttributionParts) > 0 ? ' Explicit votes — '.implode(' · ', $voteAttributionParts).'.' : '')
                    .(count($pollAttributionParts) > 0 ? ' Poll choices — '.implode(' | ', $pollAttributionParts).'.' : '')
                    .' '
                    .(count($disagreements) > 0
                        ? 'Not everyone agrees on every detail — dissenting suggestions are preserved below.'
                        : 'Overall feedback leans positive for the leading choice.');
            $nextStep = count($disagreements) > 0
                ? 'Compare this look side-by-side against the suggested alternative before finalizing.'
                : 'Proceed with the top-voted look and confirm your purchase decision.';
        }

        return new SummaryResult(
            summaryText: $summaryText,
            structuredPayload: [
                'scope' => $scopeType,
                'participant_count' => $participantCount,
                'explicit_votes' => $votes,
                'voters_by_vote' => $votersByVote,
                'voter_details' => $voterDetails,
                'inferred_sentiment' => $sentiment,
                'positives' => array_slice($positives, 0, 6),
                'concerns_and_disagreements' => array_slice($disagreements, 0, 5),
                'suggested_next_step' => $nextStep,
            ],
            provider: 'mock',
        );
    }
}
