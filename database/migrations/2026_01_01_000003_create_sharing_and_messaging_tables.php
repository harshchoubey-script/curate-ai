<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('share_campaigns', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('primary_look_id')->constrained('looks')->cascadeOnDelete();
            $table->string('title', 160);
            $table->string('sharing_mode', 32); // private_group, individual_feedback, custom_sharing
            $table->string('invite_token_hash', 64)->unique();
            $table->boolean('require_approval')->default(true);
            $table->boolean('is_revoked')->default(false)->index();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });

        Schema::create('share_campaign_looks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('share_campaign_id')->constrained('share_campaigns')->cascadeOnDelete();
            $table->foreignId('look_id')->constrained('looks')->cascadeOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);

            $table->unique(['share_campaign_id', 'look_id']);
        });

        Schema::create('share_rooms', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('share_campaign_id')->constrained('share_campaigns')->cascadeOnDelete();
            $table->string('room_type', 24); // group, direct_1to1
            $table->string('name', 120);
            $table->foreignId('created_by_user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->index(['share_campaign_id', 'room_type']);
        });

        Schema::create('share_participants', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('share_campaign_id')->constrained('share_campaigns')->cascadeOnDelete();
            $table->foreignId('share_room_id')->nullable()->constrained('share_rooms')->nullOnDelete();
            $table->string('self_declared_name', 100);
            $table->boolean('is_identity_verified')->default(false);
            $table->string('customer_nickname', 100)->nullable();
            $table->string('customer_relationship', 100)->nullable();
            $table->string('approval_status', 24)->default('pending')->index(); // pending, approved, rejected, revoked
            $table->string('session_token_hash', 64)->nullable()->unique();
            $table->string('invitation_token_hash', 64)->nullable()->unique();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();

            $table->index(['share_campaign_id', 'approval_status']);
            $table->index(['share_room_id', 'approval_status']);
        });

        Schema::create('room_messages', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('share_campaign_id')->constrained('share_campaigns')->cascadeOnDelete();
            $table->foreignId('share_room_id')->constrained('share_rooms')->cascadeOnDelete();
            $table->string('sender_type', 16); // customer, guest, system
            $table->foreignId('sender_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('sender_participant_id')->nullable()->constrained('share_participants')->nullOnDelete();
            $table->foreignId('look_id')->nullable()->constrained('looks')->nullOnDelete();
            $table->string('message_type', 16)->default('text'); // text, voice, image, vote
            $table->text('body')->nullable();
            $table->string('attachment_disk', 32)->nullable();
            $table->string('attachment_path')->nullable();
            $table->unsignedSmallInteger('audio_duration_seconds')->nullable();
            $table->text('transcript')->nullable();
            $table->text('translated_text')->nullable();
            $table->string('transcription_status', 24)->default('none'); // none, pending, completed, failed
            $table->string('vote_value', 24)->nullable(); // love, like, maybe, no
            $table->json('reactions_json')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['share_room_id', 'created_at']);
            $table->index(['share_campaign_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_messages');
        Schema::dropIfExists('share_participants');
        Schema::dropIfExists('share_rooms');
        Schema::dropIfExists('share_campaign_looks');
        Schema::dropIfExists('share_campaigns');
    }
};
