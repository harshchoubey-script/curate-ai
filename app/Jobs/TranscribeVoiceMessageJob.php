<?php

namespace App\Jobs;

use App\Events\RoomMessageUpdated;
use App\Models\RoomMessage;
use App\Services\AI\AiProviderFactory;
use App\Services\Privacy\MediaStorageService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class TranscribeVoiceMessageJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 60;

    public function __construct(
        public readonly int $messageId,
    ) {}

    public function handle(AiProviderFactory $aiFactory, MediaStorageService $media): void
    {
        $message = RoomMessage::with(['look', 'room', 'campaign'])->find($this->messageId);
        if (! $message || ! $message->attachment_path) {
            return;
        }

        $disk = $message->attachment_disk ?: 'local';
        $tempAudioPath = null;

        try {
            $tempAudioPath = $media->materializeDecryptedTempFile($message->attachment_path, $disk);
            $result = $aiFactory->speechToText()->transcribe($tempAudioPath, [
                'look_title' => $message->look?->title ?? $message->campaign?->primaryLook?->title,
            ]);

            $message->update([
                'transcript' => $result->transcript,
                'translated_text' => $result->translatedText,
                'transcription_status' => 'completed',
            ]);
        } catch (Throwable) {
            $message->update(['transcription_status' => 'failed']);
        } finally {
            $media->secureDeleteTempFile($tempAudioPath);
            event(new RoomMessageUpdated($message->fresh()));
        }
    }
}
