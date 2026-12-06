<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shop_customer_visits', function (Blueprint $table): void {
            $table->timestamp('otp_last_sent_at')->nullable()->after('otp_expires_at');
            $table->string('session_selfie_path', 255)->nullable()->after('status');
            $table->timestamp('session_selfie_expires_at')->nullable()->after('session_selfie_path');
            $table->string('trial_room', 60)->nullable()->after('session_selfie_expires_at');
            $table->string('trial_room_status', 24)->default('none')->after('trial_room');
        });

        Schema::table('shop_circle_messages', function (Blueprint $table): void {
            $table->string('audio_path', 255)->nullable()->after('body');
            $table->unsignedInteger('duration_seconds')->nullable()->after('audio_path');
            $table->text('transcript')->nullable()->after('duration_seconds');
            $table->text('translated_text')->nullable()->after('transcript');
            $table->string('audio_locale', 16)->nullable()->after('translated_text');
            $table->json('comparison_items_json')->nullable()->after('reactions_json');
            $table->json('comparison_votes_json')->nullable()->after('comparison_items_json');
        });
    }

    public function down(): void
    {
        Schema::table('shop_circle_messages', function (Blueprint $table): void {
            $table->dropColumn([
                'audio_path',
                'duration_seconds',
                'transcript',
                'translated_text',
                'audio_locale',
                'comparison_items_json',
                'comparison_votes_json',
            ]);
        });

        Schema::table('shop_customer_visits', function (Blueprint $table): void {
            $table->dropColumn([
                'otp_last_sent_at',
                'session_selfie_path',
                'session_selfie_expires_at',
                'trial_room',
                'trial_room_status',
            ]);
        });
    }
};
